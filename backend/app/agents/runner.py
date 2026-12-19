"""Runs the graph in a background thread and saves each agent's result as soon as it is ready."""
from __future__ import annotations

import threading
from datetime import datetime, timezone

from ..db import SessionLocal
from ..models import Assessment, Prediction
from .events import Recorder
from .graph import build_graph
from .state import AgentState

PERSIST_KEYS = ("validation", "analysis", "summary", "explanation", "research", "failure")


def run_assessment(assessment_id: str) -> None:
    with SessionLocal() as db:
        a = db.get(Assessment, assessment_id)
        a.run_number = (a.run_number or 0) + 1
        a.status = "running"
        a.failure = None
        run = a.run_number
        state: AgentState = {
            "assessment_id": a.id, "run": run, "parameters": dict(a.health_parameters),
            "urgent_symptoms": list(a.urgent_symptoms or []), "threshold": a.threshold,
            "selected_model": a.selected_model, "date": a.assessment_date.isoformat(),
            "narratives": {}, "failure": None, "status": "running"}
        db.commit()

    rec = Recorder(assessment_id, run)
    rec.event("Orchestrator", "info", f"Run {run} started with a LangGraph workflow of 6 agents.")
    final_status = "failed"
    try:
        graph = build_graph(rec)
        merged = dict(state)
        for update in graph.stream(state, stream_mode="updates"):
            for _node, delta in update.items():
                if not delta:
                    continue
                merged.update(delta)
                _persist(assessment_id, run, delta, merged)
        final_status = merged.get("status", "running")
        if final_status == "running":
            final_status = "completed" if not merged.get("failure") else "failed"
    except Exception as exc:  # orchestration crash: say so, do not invent results
        rec.event("Orchestrator", "failed", f"Workflow crashed: {type(exc).__name__}: {exc}")
        with SessionLocal() as db:
            a = db.get(Assessment, assessment_id)
            a.failure = {"agent": "Orchestrator", "message": f"{type(exc).__name__}: {exc}"}
            db.commit()
    with SessionLocal() as db:
        a = db.get(Assessment, assessment_id)
        a.status = final_status
        a.updated_at = datetime.now(timezone.utc)
        db.commit()
    rec.event("Orchestrator", "info", f"Run {run} finished with status: {final_status}.", {"status": final_status})


def _persist(assessment_id: str, run: int, delta: dict, merged: dict) -> None:
    with SessionLocal() as db:
        a = db.get(Assessment, assessment_id)
        for k in PERSIST_KEYS:
            if k in delta:
                setattr(a, k, delta[k])
        if "narratives" in delta:
            summ = dict(a.summary or merged.get("summary") or {})
            summ["narratives"] = delta["narratives"]
            a.summary = summ
        if "predictions" in delta:
            for old in list(a.predictions):
                if old.run != run:
                    pass
            for p in delta["predictions"]:
                db.add(Prediction(assessment_id=assessment_id, run=run, model_name=p["model_name"],
                                  predicted_class=p["predicted_class"], estimated_probability=p["estimated_probability"]))
        db.commit()


def start_async(assessment_id: str) -> None:
    threading.Thread(target=run_assessment, args=(assessment_id,), daemon=True, name=f"run-{assessment_id[:8]}").start()
