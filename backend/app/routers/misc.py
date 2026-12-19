from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..agents import llm
from ..agents.state import AGENTS
from ..config import settings
from ..db import get_db
from ..features import DISCLAIMER, LIMITATIONS, URGENT_SYMPTOMS, public_meta
from ..ml import core
from ..ml.service import metrics_at, model_service
from ..util import iso
from ..models import AgentExecution, Assessment, Feedback, Report, User
from ..schemas import ChangePasswordIn, FeedbackIn, ProfileIn
from .. import security as sec
from .assessments import brief, exec_out
from .auth import user_out

router = APIRouter(prefix="/api", tags=["app"])


@router.get("/health")
def health():
    return {"ok": True}


@router.get("/config")
def config():
    """Public. Tells the browser which auth mode to use and what is configured."""
    out = {"auth_mode": settings.auth_mode, "llm": llm.status(), "research_enabled": settings.research_enabled,
           "demo_pacing_ms": settings.demo_pacing_ms, "env": settings.app_env}
    if settings.auth_mode == "supabase":
        out["supabase"] = {"url": settings.supabase_url, "anon_key": settings.supabase_anon_key}
    return out


@router.get("/meta")
def meta():
    return {"features": public_meta(), "urgent_symptoms": URGENT_SYMPTOMS, "disclaimer": DISCLAIMER,
            "limitations": LIMITATIONS, "models": core.MODEL_NAMES, "agents": AGENTS}


# ---------------- profile ----------------
@router.get("/me")
def me(user: User = Depends(sec.get_current_user)):
    return user_out(user)


@router.patch("/me")
def update_me(body: ProfileIn, user: User = Depends(sec.get_current_user), db: Session = Depends(get_db)):
    if body.name is not None:
        user.name = body.name.strip()
    prefs = dict(user.preferences or {})
    if body.preferred_model is not None:
        if body.preferred_model not in core.MODEL_NAMES:
            raise HTTPException(422, "Unknown model")
        prefs["preferred_model"] = body.preferred_model
    if body.default_threshold is not None:
        prefs["default_threshold"] = body.default_threshold
    user.preferences = prefs
    db.commit()
    return user_out(user)


@router.post("/me/change-password")
def change_password(body: ChangePasswordIn, user: User = Depends(sec.get_current_user), db: Session = Depends(get_db)):
    if settings.auth_mode != "local":
        raise HTTPException(400, "Change your password through Supabase Auth.")
    if not sec.verify_password(body.current_password, user.password_hash):
        raise HTTPException(403, "Current password is incorrect.")
    problem = sec.password_problem(body.new_password)
    if problem:
        raise HTTPException(422, problem)
    user.password_hash = sec.hash_password(body.new_password)
    db.commit()
    return {"ok": True}


@router.get("/me/export")
def export(user: User = Depends(sec.get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Assessment).where(Assessment.user_id == user.id)).all()
    from .assessments import detail
    return {"user": user_out(user), "assessments": [detail(a) for a in rows]}


@router.delete("/me/data")
def delete_data(user: User = Depends(sec.get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Assessment).where(Assessment.user_id == user.id)).all()
    files = [r.file_path for a in rows for r in a.reports]
    n = len(rows)
    for a in rows:
        db.delete(a)
    db.commit()
    for f in files:
        Path(f).unlink(missing_ok=True)
    return {"deleted_assessments": n}


# ---------------- dashboard, analytics ----------------
@router.get("/dashboard")
def dashboard(user: User = Depends(sec.get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Assessment).where(Assessment.user_id == user.id)
                      .order_by(Assessment.assessment_date.desc())).all()
    done = [a for a in rows if a.status == "completed"]
    latest = brief(done[0]) if done else None
    reports = db.scalar(select(func.count(Report.id)).join(Assessment, Report.assessment_id == Assessment.id)
                        .where(Assessment.user_id == user.id)) or 0
    execs = db.scalars(select(AgentExecution).join(Assessment, AgentExecution.assessment_id == Assessment.id)
                       .where(Assessment.user_id == user.id).order_by(AgentExecution.id.desc()).limit(8)).all()
    ev = model_service
    ev.ensure_loaded()
    perf = [{"model": n, "accuracy": m["test"]["accuracy"], "f1": m["test"]["f1"], "roc_auc": m["test"]["roc_auc"],
             "cv_accuracy": m["cv"]["accuracy_mean"]} for n, m in ev.evaluation["models"].items()]
    return {"total": len(rows), "completed": len(done), "latest": latest, "models_analyzed": len(core.MODEL_NAMES),
            "reports": reports, "recent": [brief(a) for a in rows[:5]], "executions": [exec_out(x) for x in execs],
            "model_performance": perf, "pending_correction": sum(a.status == "needs_correction" for a in rows),
            "series": [{"date": iso(a.assessment_date), "mean_probability": brief(a)["mean_probability"]}
                       for a in reversed(done)]}


@router.get("/analytics")
def analytics(user: User = Depends(sec.get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Assessment).where(Assessment.user_id == user.id, Assessment.status == "completed")
                      .order_by(Assessment.assessment_date)).all()
    items = [brief(a) for a in rows]
    cats = {"all_negative": 0, "mixed": 0, "all_positive": 0}
    for i in items:
        if i["category"] in cats:
            cats[i["category"]] += 1
    return {"assessments": items, "categories": cats, "reference": model_service.reference["numeric"]
            if model_service.reference else None}


@router.get("/agents")
def agents(user: User = Depends(sec.get_current_user), db: Session = Depends(get_db)):
    out = []
    for a in AGENTS:
        last = db.scalars(select(AgentExecution).join(Assessment, AgentExecution.assessment_id == Assessment.id)
                          .where(Assessment.user_id == user.id, AgentExecution.agent_name == a["name"])
                          .order_by(AgentExecution.id.desc()).limit(1)).first()
        out.append({**a, "last": exec_out(last) if last else None})
    active = db.scalar(select(Assessment.id).where(Assessment.user_id == user.id,
                                                   Assessment.status.in_(("queued", "running"))).limit(1))
    return {"agents": out, "active_assessment_id": active, "llm": llm.status()}


@router.get("/agents/executions")
def executions(user: User = Depends(sec.get_current_user), db: Session = Depends(get_db), limit: int = Query(40, le=200)):
    rows = db.scalars(select(AgentExecution).join(Assessment, AgentExecution.assessment_id == Assessment.id)
                      .where(Assessment.user_id == user.id).order_by(AgentExecution.id.desc()).limit(limit)).all()
    return [exec_out(x) for x in rows]


@router.get("/notifications")
def notifications(user: User = Depends(sec.get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Assessment).where(Assessment.user_id == user.id)
                      .order_by(Assessment.assessment_date.desc()).limit(12)).all()
    out = []
    for a in rows:
        when = iso(a.updated_at) if a.updated_at else iso(a.assessment_date)
        if a.status == "needs_correction":
            out.append({"id": a.id + "-c", "kind": "warning", "text": "An assessment needs corrected values before it can run.",
                        "assessment_id": a.id, "at": when})
        elif a.status == "completed":
            out.append({"id": a.id + "-d", "kind": "ok", "text": "An assessment finished and its report is ready.",
                        "assessment_id": a.id, "at": when})
        elif a.status == "failed":
            out.append({"id": a.id + "-f", "kind": "error", "text": "An assessment failed to complete.",
                        "assessment_id": a.id, "at": when})
        if a.urgent_symptoms:
            out.append({"id": a.id + "-u", "kind": "urgent", "text": "You reported symptoms that can need urgent care. Contact a clinician.",
                        "assessment_id": a.id, "at": when})
    return out[:10]


@router.post("/feedback", status_code=201)
def feedback(body: FeedbackIn, db: Session = Depends(get_db)):
    db.add(Feedback(name=body.name.strip(), email=body.email.lower(), message=body.message.strip()))
    db.commit()
    return {"ok": True}


# ---------------- model laboratory ----------------
@router.get("/lab")
def lab(threshold: float = Query(0.5, ge=0.0, le=1.0), user: User = Depends(sec.get_current_user)):
    return model_service.lab(threshold)


@router.get("/lab/evaluate")
def lab_evaluate(model: str, threshold: float = Query(0.5, ge=0.0, le=1.0), user: User = Depends(sec.get_current_user)):
    model_service.ensure_loaded()
    m = model_service.evaluation["models"].get(model)
    if not m:
        raise HTTPException(404, "Unknown model")
    return metrics_at(model_service.evaluation["y_test"], m["test_probabilities"], threshold)
