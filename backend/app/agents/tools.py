"""The tools the agents call. Every function is deterministic and works on real inputs.

Agents call them through `ToolBox.call`, which records the arguments, a short result summary and the
real duration so the Agent Center can show genuine tool activity.
"""
from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any, Callable

import numpy as np

from ..features import CATEGORICAL, FEATURE_META, FEATURES, NUMERIC, option_label
from ..ml import core
from ..ml.service import model_service

KB_PATH = Path(__file__).resolve().parents[1] / "knowledge" / "medical_kb.json"

# --------------------------------------------------------------------------- validation
def validate_parameters(params: dict) -> dict:
    """Hard errors (missing, wrong type, impossible or uncoded values) and soft warnings."""
    errors, warnings = [], []
    for f in FEATURES:
        meta, v = FEATURE_META[f], params.get(f)
        if v is None or (isinstance(v, str) and not v.strip()):
            errors.append({"field": f, "label": meta["label"], "code": "missing",
                           "message": f"{meta['label']} is missing. Enter the value from your records, or ask your clinician."})
            continue
        try:
            x = float(v)
        except (TypeError, ValueError):
            errors.append({"field": f, "label": meta["label"], "code": "not_a_number",
                           "message": f"{meta['label']} must be a number."})
            continue
        if x != x or x in (float("inf"), float("-inf")):
            errors.append({"field": f, "label": meta["label"], "code": "not_a_number",
                           "message": f"{meta['label']} must be a real number."})
            continue
        if meta["kind"] == "choice":
            if int(x) != x or int(x) not in meta["options"]:
                allowed = ", ".join(f"{k} = {n}" for k, n in meta["options"].items())
                errors.append({"field": f, "label": meta["label"], "code": "invalid_choice",
                               "message": f"{meta['label']} must be one of: {allowed}."})
        else:
            if meta.get("integer") and int(x) != x:
                errors.append({"field": f, "label": meta["label"], "code": "not_integer",
                               "message": f"{meta['label']} must be a whole number."})
            elif not (meta["min"] <= x <= meta["max"]):
                errors.append({"field": f, "label": meta["label"], "code": "out_of_range",
                               "message": f"{meta['label']} should be between {meta['min']} and {meta['max']} {meta['unit']}."})
    if not errors:
        ref = model_service.reference["numeric"]
        for f in NUMERIC:
            r, x = ref[f], float(params[f])
            if x < r["min"] or x > r["max"]:
                warnings.append({"field": f, "label": FEATURE_META[f]["label"], "code": "outside_dataset_range",
                                 "message": (f"{FEATURE_META[f]['label']} ({x:g}) is outside the range the models learned from "
                                             f"({r['min']:g} to {r['max']:g}). Predictions at the edge of the data are less reliable.")})
    return {"valid": not errors, "errors": errors, "warnings": warnings,
            "checked": len(FEATURES), "missing": [e["field"] for e in errors if e["code"] == "missing"]}


# --------------------------------------------------------------------------- analysis
def reference_category(params: dict) -> list[dict]:
    """Published reference bands for the values that have them. Descriptive, not diagnostic."""
    out = []
    bp, chol, fbs = float(params["trestbps"]), float(params["chol"]), int(params["fbs"])
    if bp < 120:
        c = ("Below 120", "normal")
    elif bp < 130:
        c = ("120 to 129", "elevated")
    elif bp < 140:
        c = ("130 to 139", "stage 1 range")
    elif bp <= 180:
        c = ("140 to 180", "stage 2 range")
    else:
        c = ("Above 180", "severely high")
    out.append({"field": "trestbps", "text": f"Systolic pressure of {bp:g} mm Hg falls in the {c[1]} band ({c[0]}) used by the American Heart Association. One reading does not make a diagnosis.",
                "flag": c[1] not in ("normal",)})
    if chol < 200:
        out.append({"field": "chol", "text": f"Total cholesterol of {chol:g} mg/dl is below 200, the level MedlinePlus lists as healthy for adults.", "flag": False})
    else:
        out.append({"field": "chol", "text": f"Total cholesterol of {chol:g} mg/dl is at or above 200 mg/dl, the level MedlinePlus lists as healthy for adults.", "flag": True})
    out.append({"field": "fbs", "text": ("Fasting blood sugar was reported as above 120 mg/dl, which is above the normal range (99 or below) and is worth discussing with a clinician."
                                          if fbs == 1 else "Fasting blood sugar was reported as 120 mg/dl or lower."), "flag": fbs == 1})
    age, hr = float(params["age"]), float(params["thalach"])
    pred = 220 - age
    pct = hr / pred * 100
    out.append({"field": "thalach", "text": f"A maximum heart rate of {hr:g} bpm is {pct:.0f}% of the common age estimate (220 minus age = {pred:g}). This estimate is only a rough average.",
                "flag": pct < 75})
    return out


def dataset_position(params: dict) -> list[dict]:
    """Where each numeric value sits relative to the training data, and how common each category is."""
    ref = model_service.reference
    items = []
    for f in NUMERIC:
        r, x = ref["numeric"][f], float(params[f])
        if x <= r["p5"]:
            pos, unusual = "in the lowest 5% of the dataset", True
        elif x >= r["p95"]:
            pos, unusual = "in the highest 5% of the dataset", True
        elif x < r["p25"]:
            pos, unusual = "below the middle half of the dataset", False
        elif x > r["p75"]:
            pos, unusual = "above the middle half of the dataset", False
        else:
            pos, unusual = "within the middle half of the dataset", False
        items.append({"field": f, "label": FEATURE_META[f]["label"], "value": x, "unusual": unusual,
                      "text": f"{FEATURE_META[f]['label']} ({option_label(f, x)}) is {pos} (median {r['median']:g})."})
    for f in CATEGORICAL:
        v = str(int(float(params[f])))
        g = ref["categorical"][f].get(v)
        if g:
            items.append({"field": f, "label": FEATURE_META[f]["label"], "value": int(v), "unusual": False,
                          "disease_rate": g["disease_rate"], "n": g["n"],
                          "text": (f"{FEATURE_META[f]['label']}: {option_label(f, v)}. In this dataset {g['n']} patients share this value, "
                                   f"and {g['disease_rate'] * 100:.0f}% of them had heart disease (descriptive only, not a cause).")})
    return items


def pattern_checks(params: dict) -> list[dict]:
    """Combinations worth noticing. Each is a plain observation, never a diagnosis."""
    p, out = params, []
    if int(p["exang"]) == 1 and int(p["cp"]) == 4:
        out.append({"id": "exang_no_cp", "text": "Exercise-induced angina is 'Yes' while chest pain type is 'No chest pain'. These two answers do not usually go together, so please double check them."})
    if float(p["oldpeak"]) >= 2 and int(p["slope"]) == 3:
        out.append({"id": "st_down", "text": "A large ST depression together with a downsloping ST segment is a combination clinicians pay attention to on exercise tests."})
    if float(p["ca"]) >= 2:
        out.append({"id": "vessels", "text": "Two or more major vessels were coloured on the scan. In the dataset this value is strongly linked with a positive label."})
    if int(p["thal"]) == 7:
        out.append({"id": "thal_rev", "text": "A reversible defect on the thallium test means reduced blood flow that appears only under stress."})
    if float(p["thalach"]) > 220 - float(p["age"]) + 10:
        out.append({"id": "hr_high", "text": "Maximum heart rate is well above the common age-based estimate, so the measurement may be worth confirming."})
    return out


# --------------------------------------------------------------------------- prediction
def run_models(params: dict, threshold: float) -> list[dict]:
    return model_service.predict_all(params, threshold)


def summarize_predictions(preds: list[dict], threshold: float) -> dict:
    n = len(preds)
    pos = sum(p["predicted_class"] for p in preds)
    neg = n - pos
    probs = [p["estimated_probability"] for p in preds]
    agree = max(pos, neg) / n
    spread = max(probs) - min(probs)
    if pos == n:
        category = "all_positive"
        label = f"All {n} models estimate a pattern similar to patients with heart disease in the dataset."
    elif neg == n:
        category = "all_negative"
        label = f"All {n} models estimate a pattern similar to patients without heart disease in the dataset."
    else:
        category = "mixed"
        label = f"The models disagree: {pos} of {n} lean towards the disease pattern and {neg} lean away from it."
    return {"models_total": n, "models_positive": pos, "models_negative": neg,
            "agreement": agree, "category": category, "label": label,
            "mean_probability": float(np.mean(probs)), "spread": float(spread),
            "threshold": threshold,
            "significant_disagreement": bool(pos != 0 and neg != 0 and (min(pos, neg) >= 2 or spread > 0.35))}


# --------------------------------------------------------------------------- explainability
def _frame(params: dict):
    return model_service.to_frame(params)


def logistic_contributions(params: dict) -> list[dict]:
    """Exact contribution of each input to the Logistic Regression log-odds, relative to an average patient."""
    model_service.ensure_loaded()
    pipe = model_service.models["Logistic Regression"]
    prep, lr = pipe.named_steps["prep"], pipe.named_steps["model"]
    z = prep.transform(_frame(params))[0]
    names = NUMERIC + CATEGORICAL  # ColumnTransformer output order
    contrib = z * lr.coef_[0]
    items = [{"feature": n, "label": FEATURE_META[n]["label"], "value_label": option_label(n, params[n]),
              "contribution": float(c)} for n, c in zip(names, contrib)]
    items.sort(key=lambda d: -abs(d["contribution"]))
    return items


def occlusion_contributions(params: dict, model_name: str) -> list[dict]:
    """Model-agnostic: replace one input with the typical (training median or mode) value and see
    how far the estimated probability moves. Positive = this input pushed the estimate up."""
    model_service.ensure_loaded()
    base = model_service.reference["baseline"]
    frame = _frame(params)
    p0 = float(model_service.proba(model_name, frame)[0])
    rows = []
    for f in FEATURES:
        alt = frame.copy()
        alt.loc[0, f] = base[f]
        rows.append(alt)
    import pandas as pd
    batch = pd.concat(rows, ignore_index=True)
    p_alt = model_service.proba(model_name, batch)
    items = [{"feature": f, "label": FEATURE_META[f]["label"], "value_label": option_label(f, params[f]),
              "contribution": float(p0 - pa)} for f, pa in zip(FEATURES, p_alt)]
    items.sort(key=lambda d: -abs(d["contribution"]))
    return items


def global_importance() -> dict:
    """What each fitted model relies on overall, from its own parameters."""
    model_service.ensure_loaded()
    out = {}
    names = NUMERIC + CATEGORICAL
    lr = model_service.models["Logistic Regression"].named_steps["model"]
    out["Logistic Regression"] = {n: float(abs(c)) for n, c in zip(names, lr.coef_[0])}
    for m in ("Decision Tree", "Random Forest"):
        est = model_service.models[m].named_steps["model"]
        out[m] = {n: float(v) for n, v in zip(names, est.feature_importances_)}
    return out


def investigate_disagreement(preds: list[dict], occl: dict[str, list[dict]]) -> dict:
    """Find which inputs the models read differently, so a split vote has a plain explanation."""
    pos = [p["model_name"] for p in preds if p["predicted_class"] == 1]
    neg = [p["model_name"] for p in preds if p["predicted_class"] == 0]
    if not pos or not neg:
        return {"models_positive": pos, "models_negative": neg, "drivers": [], "note": "Models are not split."}
    per = {m: {d["feature"]: d["contribution"] for d in items} for m, items in occl.items()}
    drivers = []
    for f in FEATURES:
        vals_pos = [per[m][f] for m in pos if m in per]
        vals_neg = [per[m][f] for m in neg if m in per]
        if vals_pos and vals_neg:
            gap = float(np.mean(vals_pos) - np.mean(vals_neg))
            drivers.append({"feature": f, "label": FEATURE_META[f]["label"], "gap": gap,
                            "positive_group_mean": float(np.mean(vals_pos)),
                            "negative_group_mean": float(np.mean(vals_neg))})
    drivers.sort(key=lambda d: -abs(d["gap"]))
    return {"models_positive": pos, "models_negative": neg, "drivers": drivers[:3]}


# --------------------------------------------------------------------------- research
def load_kb() -> dict | None:
    if not KB_PATH.exists():
        return None
    try:
        return json.loads(KB_PATH.read_text(encoding="utf-8"))
    except Exception:
        return None


def retrieve_education(flag_features: list[str], limit: int = 6) -> dict:
    kb = load_kb()
    if not kb:
        return {"available": False, "entries": []}
    scored = []
    for e in kb["entries"]:
        hits = [f for f in e["features"] if f in flag_features]
        scored.append((len(hits), 0 if e["features"] else 1, e, hits))
    # entries that match flagged features first, then a general overview and the warning-signs entry
    scored.sort(key=lambda t: (-t[0], t[1]))
    chosen = [s for s in scored if s[0] > 0][:limit]
    for s in scored:
        if s[2]["id"] in ("heart_disease_overview", "emergency_signs") and s not in chosen:
            chosen.append(s)
    return {"available": True, "version": kb.get("version"),
            "entries": [{"id": e["id"], "title": e["title"], "summary": e["summary"], "source": e["source"],
                         "related_features": hits, "personalised": bool(hits)} for _, _, e, hits in chosen]}


# --------------------------------------------------------------------------- tool box
class ToolBox:
    """Wraps tool calls so each one is timed and logged as it happens."""

    def __init__(self, on_call: Callable[[str, dict, Any, float], None] | None = None):
        self.calls: list[dict] = []
        self._on_call = on_call

    def call(self, name: str, fn: Callable, summary: Callable[[Any], str], **args):
        t0 = time.perf_counter()
        result = fn(**args) if args else fn()
        ms = (time.perf_counter() - t0) * 1000
        rec = {"tool": name, "args": {k: (v if isinstance(v, (int, float, str, bool, type(None))) else type(v).__name__)
                                      for k, v in args.items()}, "result": summary(result), "ms": round(ms, 1)}
        self.calls.append(rec)
        if self._on_call:
            self._on_call(name, rec, result, ms)
        return result
