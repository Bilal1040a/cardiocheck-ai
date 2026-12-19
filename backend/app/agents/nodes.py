"""The six agents as LangGraph nodes plus the routing functions between them."""
from __future__ import annotations

import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

from ..config import settings
from ..db import SessionLocal
from ..features import DISCLAIMER, FEATURE_META, LIMITATIONS
from ..models import Report
from . import llm, tools
from .events import Recorder
from .state import AGENT_NAME, AgentState


def _fmt_contrib(items: list[dict], sign: int, n: int = 3) -> list[dict]:
    return [d for d in items if d["contribution"] * sign > 0][:n]


def _template_explanation(model: str, contribs: list[dict], unit: str) -> str:
    up, down = _fmt_contrib(contribs, 1), _fmt_contrib(contribs, -1)
    part_up = ", ".join(f"{d['label'].lower()} ({d['value_label']})" for d in up) or "none of the inputs"
    part_down = ", ".join(f"{d['label'].lower()} ({d['value_label']})" for d in down) or "none of the inputs"
    return (f"For the {model} model, the inputs that pushed the estimate towards the disease pattern most were {part_up}. "
            f"The inputs that pushed it away were {part_down}. These are statistical patterns learned from the "
            f"dataset ({unit}), not medical causes.")


class Graph:
    """Builds node functions that share one recorder and one pacing setting."""

    def __init__(self, rec: Recorder):
        self.rec = rec
        self._first = True

    # ---- shared wrapper ----
    def _run(self, key: str, state: AgentState, input_summary: str, body):
        name = AGENT_NAME[key]
        if not self._first and settings.demo_pacing_ms > 0:
            time.sleep(settings.demo_pacing_ms / 1000)
        self._first = False
        self.rec.event(name, "started", f"{name} started: {input_summary}")
        box = tools.ToolBox(on_call=lambda tool, rec, _res, ms: self.rec.event(
            name, "tool", f"Tool {tool}: {rec['result']} ({ms:.0f} ms)", {"tool": tool, "args": rec["args"], "ms": rec["ms"]}))
        t0 = time.perf_counter()
        try:
            update, output_summary, llm_info = body(state, box)
        except Exception as exc:  # an agent bug must never be hidden or turned into a fake result
            ms = (time.perf_counter() - t0) * 1000
            msg = f"{type(exc).__name__}: {exc}"
            self.rec.execution(name, "failed", input_summary, "", ms, box.calls, None, msg)
            self.rec.event(name, "failed", f"{name} failed: {msg}")
            return {"failure": {"agent": name, "message": msg}, "status": "failed"}
        ms = (time.perf_counter() - t0) * 1000
        status = update.pop("_agent_status", "completed")
        self.rec.execution(name, status, input_summary, output_summary, ms, box.calls, llm_info, None)
        self.rec.event(name, "completed" if status == "completed" else status, f"{name} {status}: {output_summary}")
        return update

    # ---- 1 intake ----
    def intake(self, state: AgentState):
        def body(s, box):
            v = box.call("validate_parameters", tools.validate_parameters,
                         lambda r: f"{len(r['errors'])} errors, {len(r['warnings'])} warnings", params=s["parameters"])
            if v["valid"]:
                out = f"All {v['checked']} parameters are present and valid" + (f", {len(v['warnings'])} warning(s)" if v["warnings"] else "")
            else:
                out = f"{len(v['errors'])} value(s) need correction: " + ", ".join(e["field"] for e in v["errors"])
            upd = {"validation": v}
            if not v["valid"]:
                upd["status"] = "needs_correction"
            return upd, out, None
        return self._run("intake", state, "13 health parameters received", body)

    # ---- 2 analysis ----
    def analysis(self, state: AgentState):
        def body(s, box):
            p = s["parameters"]
            bands = box.call("reference_category", tools.reference_category, lambda r: f"{len(r)} reference bands", params=p)
            pos = box.call("dataset_position", tools.dataset_position, lambda r: f"{len(r)} comparisons", params=p)
            pat = box.call("pattern_checks", tools.pattern_checks, lambda r: f"{len(r)} patterns noted", params=p)
            flags = [b["field"] for b in bands if b["flag"]] + [d["field"] for d in pos if d["unusual"]]
            flags += [w["field"] for w in s["validation"]["warnings"]]
            flags = list(dict.fromkeys(flags))
            a = {"reference_bands": bands, "dataset_position": pos, "patterns": pat, "flag_features": flags,
                 "warnings": s["validation"]["warnings"]}
            return {"analysis": a}, f"{len(flags)} value(s) flagged for attention, {len(pat)} pattern(s) noted", None
        return self._run("analysis", state, "validated parameters", body)

    # ---- 3 prediction ----
    def prediction(self, state: AgentState):
        def body(s, box):
            preds = box.call("run_models", tools.run_models, lambda r: ", ".join(
                f"{x['model_name']} {x['estimated_probability'] * 100:.0f}%" for x in r),
                params=s["parameters"], threshold=s["threshold"])
            summ = box.call("summarize_predictions", tools.summarize_predictions,
                            lambda r: f"agreement {r['agreement'] * 100:.0f}%", preds=preds, threshold=s["threshold"])
            return ({"predictions": preds, "summary": summ},
                    f"{summ['models_positive']} of {summ['models_total']} models lean towards the disease pattern; agreement {summ['agreement'] * 100:.0f}%", None)
        out = self._run("prediction", state, "validated parameters, 5 trained models", body)
        if out.get("failure"):
            out["failure"]["stage"] = "prediction"
        return out

    # ---- 4 explainability ----
    def explainability(self, state: AgentState):
        def body(s, box):
            p, preds, summ = s["parameters"], s["predictions"], s["summary"]
            lr = box.call("logistic_contributions", tools.logistic_contributions,
                          lambda r: f"top: {r[0]['label']}", params=p)
            occl = {}
            for m in [x["model_name"] for x in preds]:
                occl[m] = box.call("occlusion_contributions", tools.occlusion_contributions,
                                   (lambda r: f"top: {r[0]['label']}"), params=p, model_name=m)
            imp = box.call("global_importance", tools.global_importance, lambda r: f"{len(r)} models", )
            investigation = None
            if summ["significant_disagreement"]:
                self.rec.event(AGENT_NAME["explainability"], "routing",
                               "Routing: the models disagree significantly, so the Explainability Agent investigates which inputs they read differently.")
                investigation = box.call("investigate_disagreement", tools.investigate_disagreement,
                                         lambda r: f"{len(r['drivers'])} driver(s)", preds=preds, occl=occl)
            mean_occl = {}
            for items in occl.values():
                for d in items:
                    mean_occl.setdefault(d["feature"], []).append(d["contribution"])
            top = sorted(mean_occl, key=lambda f: -abs(sum(mean_occl[f]) / len(mean_occl[f])))[:4]
            template = _template_explanation("Logistic Regression", lr, "see Model Laboratory")
            facts = "Top inputs (Logistic Regression, positive = towards disease pattern): " + "; ".join(
                f"{d['label']} = {d['value_label']} ({d['contribution']:+.2f})" for d in lr[:6])
            if investigation and investigation["drivers"]:
                facts += ". Models disagree mainly on: " + ", ".join(d["label"] for d in investigation["drivers"])
            nar = llm.narrate("Explain in plain language which inputs moved the estimate and why models might disagree.", facts)
            if nar and "text" in nar:
                narrative = {"text": nar["text"], "source": "llm", "provider": nar["provider"], "model": nar["model"]}
            else:
                text = template
                if investigation and investigation["drivers"]:
                    text += " The models disagreed most about " + ", ".join(
                        d["label"].lower() for d in investigation["drivers"]) + "."
                narrative = {"text": text, "source": "template",
                             "note": (nar or {}).get("error") or "No LLM configured: text written from a template."}
            e = {"method": "Exact Logistic Regression contributions and model-agnostic baseline substitution (SHAP is not used).",
                 "logistic": lr, "per_model": occl, "global_importance": imp, "disagreement": investigation,
                 "top_features": top, "narrative": narrative}
            return ({"explanation": e, "narratives": {**s.get("narratives", {}), "explain": narrative}},
                    f"explained 5 models; top input: {lr[0]['label']}" + ("; disagreement investigated" if investigation else ""),
                    {k: nar[k] for k in ("provider", "model", "ms") if nar and k in nar} or ({"error": nar["error"]} if nar else None))
        return self._run("explainability", state, "5 model predictions", body)

    # ---- 5 research ----
    def research(self, state: AgentState):
        def body(s, box):
            if not settings.research_enabled:
                r = {"available": False, "entries": [], "limitation": "Health research is switched off (RESEARCH_ENABLED=false)."}
                return {"research": r, "_agent_status": "skipped"}, r["limitation"], None
            flags = list(dict.fromkeys(s["analysis"]["flag_features"] + s["explanation"]["top_features"]))
            res = box.call("retrieve_education", tools.retrieve_education,
                           lambda r: f"{len(r['entries'])} passages" if r["available"] else "knowledge base unavailable",
                           flag_features=flags)
            if not res["available"]:
                res["limitation"] = "The educational knowledge base could not be loaded, so no references are included."
                return {"research": res, "_agent_status": "failed"}, res["limitation"], None
            res["note"] = ("Passages marked 'related to your results' were picked because one of your inputs was flagged or "
                           "influential. All other passages are general information.")
            return {"research": res}, f"{len(res['entries'])} referenced passages, {sum(e['personalised'] for e in res['entries'])} tied to your results", None
        return self._run("research", state, "flagged inputs and influential features", body)

    # ---- 6 report ----
    def report(self, state: AgentState):
        def body(s, box):
            failure = s.get("failure")
            if failure:
                text = (f"The assessment could not be completed. {failure['agent']} reported: {failure['message']} "
                        "No estimates were produced, and none are shown.")
                nar, llm_info = {"text": text, "source": "system"}, None
            else:
                summ = s["summary"]
                facts = (f"{summ['label']} Agreement between models: {summ['agreement'] * 100:.0f}%. "
                         f"Probability spread across models: {summ['spread'] * 100:.0f} percentage points. "
                         f"Decision threshold {s['threshold']:.2f}. Dataset has 303 patients.")
                res = llm.narrate("Write a calm two-sentence overview of these screening estimates for the patient.", facts)
                if res and "text" in res:
                    nar = {"text": res["text"], "source": "llm", "provider": res["provider"], "model": res["model"]}
                    llm_info = {k: res[k] for k in ("provider", "model", "ms")}
                else:
                    nar = {"text": (f"{summ['label']} The models agree {summ['agreement'] * 100:.0f}% of the time on this patient. "
                                    "This describes a pattern in a small historical dataset; it is not a diagnosis."),
                           "source": "template", "note": (res or {}).get("error") or "No LLM configured: text written from a template."}
                    llm_info = {"error": res["error"]} if res and "error" in res else None
            narratives = {**s.get("narratives", {}), "report": nar}
            payload = {**s, "narratives": narratives, "disclaimer": DISCLAIMER, "limitations": LIMITATIONS}
            from ..services.pdf_report import build_pdf
            path = settings.reports_dir / f"{s['assessment_id']}_run{s['run']}_{uuid.uuid4().hex[:6]}.pdf"
            size = box.call("build_pdf", build_pdf, lambda r: f"{r} bytes written", payload=payload, path=path)
            with SessionLocal() as db:
                rid = str(uuid.uuid4())
                db.add(Report(id=rid, assessment_id=s["assessment_id"], report_url=f"/api/reports/{rid}/download",
                              file_path=str(path), size_bytes=size))
                db.commit()
            return ({"narratives": narratives, "report_file": str(path)},
                    "report assembled, PDF created (" + ("failure report" if failure else "full report") + ")", llm_info)
        out = self._run("report", state, "all agent outputs", body)
        return out


# ---------------- routing ----------------
def route_after_intake(state: AgentState) -> str:
    return "analysis" if state["validation"]["valid"] else "request_correction"


def route_after_prediction(state: AgentState) -> str:
    return "report" if state.get("failure") else "explainability"
