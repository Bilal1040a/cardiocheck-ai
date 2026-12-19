"""Train, save, load and use the five models. Everything shown in the Model Laboratory is computed here
from real fitted models: nothing is hardcoded."""
from __future__ import annotations

import json
import threading
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.metrics import (accuracy_score, confusion_matrix, f1_score, precision_score,
                             recall_score, roc_auc_score, roc_curve)
from sklearn.model_selection import cross_validate

from ..config import settings
from ..features import CATEGORICAL, FEATURES, NUMERIC
from . import core

MODELS_FILE = "models.joblib"
EVAL_FILE = "evaluation.json"
REF_FILE = "reference.json"


def metrics_at(y_true, proba, threshold: float) -> dict:
    """All threshold dependent metrics for one model."""
    y_true = np.asarray(y_true)
    proba = np.asarray(proba)
    pred = (proba >= threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, pred, labels=[0, 1]).ravel()
    return {
        "threshold": round(float(threshold), 4),
        "accuracy": float(accuracy_score(y_true, pred)),
        "precision": float(precision_score(y_true, pred, zero_division=0)),
        "recall": float(recall_score(y_true, pred, zero_division=0)),
        "specificity": float(tn / (tn + fp)) if (tn + fp) else 0.0,
        "f1": float(f1_score(y_true, pred, zero_division=0)),
        "roc_auc": float(roc_auc_score(y_true, proba)),
        "confusion": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
    }


def _build_reference(df: pd.DataFrame, X_train: pd.DataFrame) -> dict:
    """Descriptive statistics used by the analysis and explainability agents."""
    y = (df["num"] > 0).astype(int)
    ref: dict = {"n": int(len(df)), "disease_rate": float(y.mean()), "numeric": {}, "categorical": {},
                 "baseline": {}}
    for col in NUMERIC:
        s = df[col].dropna()
        ref["numeric"][col] = {
            "min": float(s.min()), "max": float(s.max()), "mean": float(s.mean()), "std": float(s.std()),
            "median": float(s.median()), "p5": float(s.quantile(.05)), "p25": float(s.quantile(.25)),
            "p75": float(s.quantile(.75)), "p95": float(s.quantile(.95)),
            "missing": int(df[col].isna().sum()),
        }
        ref["baseline"][col] = float(X_train[col].median())
    for col in CATEGORICAL:
        groups = {}
        for value, sub in df.groupby(col):
            groups[str(int(value))] = {"n": int(len(sub)), "disease_rate": float((sub["num"] > 0).mean())}
        ref["categorical"][col] = groups
        ref["baseline"][col] = float(X_train[col].mode().iloc[0])
    # Global importance for context (model-specific, from the fitted estimators)
    return ref


class ModelService:
    """Lazy singleton wrapper around the fitted models and their saved evaluation."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.models: dict | None = None
        self.evaluation: dict | None = None
        self.reference: dict | None = None

    # ---------- life cycle ----------
    def ensure_loaded(self) -> None:
        if self.models is not None:
            return
        with self._lock:
            if self.models is not None:
                return
            art = settings.artifacts_dir
            ok = all((art / f).exists() for f in (MODELS_FILE, EVAL_FILE, REF_FILE))
            if ok:
                try:
                    bundle = joblib.load(art / MODELS_FILE)
                    if bundle.get("sklearn_version") != sklearn.__version__:
                        ok = False
                    else:
                        self.models = bundle["models"]
                        self.evaluation = json.loads((art / EVAL_FILE).read_text())
                        self.reference = json.loads((art / REF_FILE).read_text())
                except Exception:
                    ok = False
            if not ok:
                self._train_locked()

    def retrain(self) -> dict:
        with self._lock:
            self._train_locked()
        return self.evaluation or {}

    def _train_locked(self) -> None:
        df = core.load_data(settings.data_path)
        X_train, X_test, y_train, y_test = core.split_data(df)

        models, per_model = {}, {}
        scoring = {"accuracy": "accuracy", "precision": "precision", "recall": "recall",
                   "f1": "f1", "roc_auc": "roc_auc"}
        for name, pipe in core.make_models().items():
            # Cross-validation uses an unfitted pipeline and the training rows only.
            cv = cross_validate(pipe, X_train, y_train, cv=core.make_cv(), scoring=scoring)
            fitted = core.make_models()[name].fit(X_train, y_train)
            models[name] = fitted
            proba = fitted.predict_proba(X_test)[:, 1]
            fpr, tpr, _ = roc_curve(y_test, proba)
            per_model[name] = {
                "test": metrics_at(y_test, proba, 0.5),
                "cv": {f"{m}_{s}": float(getattr(np, s)(cv[f"test_{m}"])) for m in scoring for s in ("mean", "std")},
                "roc": {"fpr": [round(float(v), 4) for v in fpr], "tpr": [round(float(v), 4) for v in tpr]},
                "test_probabilities": [round(float(p), 5) for p in proba],
            }

        reference = _build_reference(df, X_train)
        class_counts = (df["num"] > 0).astype(int).value_counts().to_dict()
        evaluation = {
            "trained_at": datetime.now(timezone.utc).isoformat(),
            "sklearn_version": sklearn.__version__,
            "seed": core.SEED,
            "dataset": {
                "name": "UCI Cleveland Heart Disease",
                "n": int(len(df)), "n_train": int(len(X_train)), "n_test": int(len(X_test)),
                "n_features": len(FEATURES), "rows_with_missing_values": int(df[FEATURES].isna().any(axis=1).sum()),
                "no_disease": int(class_counts.get(0, 0)), "disease": int(class_counts.get(1, 0)),
                "split": "80/20 stratified", "cv": "5-fold stratified, training rows only",
            },
            "y_test": [int(v) for v in y_test],
            "models": per_model,
        }
        art = settings.artifacts_dir
        joblib.dump({"sklearn_version": sklearn.__version__, "models": models}, art / MODELS_FILE)
        (art / EVAL_FILE).write_text(json.dumps(evaluation))
        (art / REF_FILE).write_text(json.dumps(reference))
        self.models, self.evaluation, self.reference = models, evaluation, reference

    # ---------- prediction ----------
    @staticmethod
    def to_frame(params: dict) -> pd.DataFrame:
        return pd.DataFrame([{f: float(params[f]) for f in FEATURES}], columns=FEATURES)

    def predict_all(self, params: dict, threshold: float = 0.5) -> list[dict]:
        self.ensure_loaded()
        frame = self.to_frame(params)
        out = []
        for name in core.MODEL_NAMES:
            p = float(self.models[name].predict_proba(frame)[0, 1])
            out.append({"model_name": name, "estimated_probability": p,
                        "predicted_class": int(p >= threshold)})
        return out

    def proba(self, model_name: str, frame: pd.DataFrame) -> np.ndarray:
        self.ensure_loaded()
        return self.models[model_name].predict_proba(frame)[:, 1]

    # ---------- laboratory ----------
    def lab(self, threshold: float = 0.5) -> dict:
        self.ensure_loaded()
        ev = self.evaluation
        y = ev["y_test"]
        models = {}
        for name, m in ev["models"].items():
            models[name] = {
                "at_threshold": metrics_at(y, m["test_probabilities"], threshold),
                "default_threshold": m["test"],
                "cv": m["cv"], "roc": m["roc"], "test_probabilities": m["test_probabilities"],
            }
        return {"trained_at": ev["trained_at"], "dataset": ev["dataset"], "seed": ev["seed"],
                "y_test": y, "threshold": threshold, "models": models}


model_service = ModelService()
