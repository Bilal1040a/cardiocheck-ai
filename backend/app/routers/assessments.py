from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..agents.runner import start_async
from ..agents.state import AGENTS
from ..config import settings
from ..db import get_db
from ..features import DISCLAIMER, FEATURES, LIMITATIONS
from ..ml import core
from ..util import iso
from ..models import AgentEvent, AgentExecution, Assessment, Prediction, Report, User
from ..schemas import AssessmentIn
from ..security import get_current_user
from ..services.pdf_report import build_pdf

router = APIRouter(prefix="/api", tags=["assessments"])


def _own(db: Session, user: User, aid: str) -> Assessment:
    a = db.scalar(select(Assessment).where(Assessment.id == aid, Assessment.user_id == user.id))
    if not a:
        raise HTTPException(404, "Assessment not found")
    return a


def _preds(a: Assessment) -> list[dict]:
    rows = [p for p in a.predictions if p.run == a.run_number]
    order = {n: i for i, n in enumerate(core.MODEL_NAMES)}
    rows.sort(key=lambda p: order.get(p.model_name, 99))
    return [{"model_name": p.model_name, "predicted_class": p.predicted_class,
             "estimated_probability": p.estimated_probability} for p in rows]


def brief(a: Assessment) -> dict:
    preds = _preds(a)
    mean = sum(p["estimated_probability"] for p in preds) / len(preds) if preds else None
    s = a.summary or {}
    return {"id": a.id, "date": iso(a.assessment_date), "status": a.status, "threshold": a.threshold,
            "mean_probability": mean, "agreement": s.get("agreement"), "category": s.get("category"),
            "models_positive": s.get("models_positive"), "urgent": bool(a.urgent_symptoms),
            "predictions": preds, "parameters": a.health_parameters, "run_number": a.run_number,
            "reports": len(a.reports)}


def detail(a: Assessment) -> dict:
    d = brief(a)
    d.update({"urgent_symptoms": a.urgent_symptoms, "selected_model": a.selected_model, "validation": a.validation,
              "analysis": a.analysis, "summary": a.summary, "explanation": a.explanation, "research": a.research,
              "failure": a.failure, "disclaimer": DISCLAIMER, "limitations": LIMITATIONS,
              "reports": [{"id": r.id, "created_at": iso(r.created_at), "size_bytes": r.size_bytes,
                           "url": r.report_url} for r in sorted(a.reports, key=lambda r: r.created_at, reverse=True)]})
    return d


def _check_model(name: str) -> str:
    if name not in core.MODEL_NAMES:
        raise HTTPException(422, f"Unknown model. Choose one of: {', '.join(core.MODEL_NAMES)}")
    return name


@router.post("/assessments", status_code=202)
def create(body: AssessmentIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    unknown = set(body.parameters) - set(FEATURES)
    if unknown:
        raise HTTPException(422, f"Unknown parameter(s): {', '.join(sorted(unknown))}")
    a = Assessment(user_id=user.id, health_parameters=body.cleaned(), urgent_symptoms=body.urgent_symptoms,
                   threshold=body.threshold, selected_model=_check_model(body.selected_model), status="queued")
    db.add(a)
    db.commit()
    start_async(a.id)
    return {"id": a.id, "status": "queued"}


@router.get("/assessments")
def list_all(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Assessment).where(Assessment.user_id == user.id)
                      .order_by(Assessment.assessment_date.desc())).all()
    return [brief(a) for a in rows]


@router.get("/assessments/{aid}")
def get_one(aid: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return detail(_own(db, user, aid))


@router.delete("/assessments/{aid}", status_code=204)
def delete(aid: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    a = _own(db, user, aid)
    if a.status in ("queued", "running"):
        raise HTTPException(409, "This assessment is still running. Delete it when it finishes.")
    files = [r.file_path for r in a.reports]
    db.delete(a)
    db.commit()
    for f in files:
        Path(f).unlink(missing_ok=True)


@router.post("/assessments/{aid}/resubmit", status_code=202)
def resubmit(aid: str, body: AssessmentIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    a = _own(db, user, aid)
    if a.status != "needs_correction":
        raise HTTPException(409, "Only assessments that need correction can be resubmitted.")
    a.health_parameters = body.cleaned()
    a.urgent_symptoms = body.urgent_symptoms
    a.threshold = body.threshold
    a.selected_model = _check_model(body.selected_model)
    a.status = "queued"
    db.commit()
    start_async(a.id)
    return {"id": a.id, "status": "queued"}


@router.get("/assessments/{aid}/progress")
def progress(aid: str, after: int = Query(0, ge=0), user: User = Depends(get_current_user),
             db: Session = Depends(get_db)):
    a = _own(db, user, aid)
    events = db.scalars(select(AgentEvent).where(AgentEvent.assessment_id == aid, AgentEvent.seq > after)
                        .order_by(AgentEvent.seq)).all()
    execs = db.scalars(select(AgentExecution).where(AgentExecution.assessment_id == aid,
                                                    AgentExecution.run == a.run_number)
                       .order_by(AgentExecution.id)).all()
    return {"status": a.status, "run": a.run_number,
            "events": [{"seq": e.seq, "run": e.run, "agent": e.agent_name, "type": e.event_type,
                        "message": e.message, "data": e.data, "at": iso(e.created_at)} for e in events],
            "executions": [exec_out(x) for x in execs]}


def exec_out(x: AgentExecution) -> dict:
    return {"id": x.id, "assessment_id": x.assessment_id, "run": x.run, "agent_name": x.agent_name, "status": x.status,
            "input_summary": x.input_summary, "output_summary": x.output_summary, "execution_time": x.execution_time,
            "tool_calls": x.tool_calls, "llm": x.llm, "error": x.error, "created_at": iso(x.created_at)}


# ---------------- reports ----------------
def _payload(a: Assessment) -> dict:
    d = detail(a)
    return {"assessment_id": a.id, "run": a.run_number, "parameters": a.health_parameters,
            "urgent_symptoms": a.urgent_symptoms, "threshold": a.threshold, "date": iso(a.assessment_date),
            "analysis": a.analysis, "predictions": d["predictions"], "summary": a.summary, "explanation": a.explanation,
            "research": a.research, "failure": a.failure, "narratives": (a.summary or {}).get("narratives", {}),
            "disclaimer": DISCLAIMER, "limitations": LIMITATIONS}


@router.post("/assessments/{aid}/report", status_code=201)
def make_report(aid: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    a = _own(db, user, aid)
    if a.status not in ("completed", "failed"):
        raise HTTPException(409, "The assessment has not finished yet.")
    import uuid
    path = settings.reports_dir / f"{a.id}_run{a.run_number}_{uuid.uuid4().hex[:6]}.pdf"
    size = build_pdf(_payload(a), path)
    rid = str(uuid.uuid4())
    db.add(Report(id=rid, assessment_id=a.id, report_url=f"/api/reports/{rid}/download", file_path=str(path), size_bytes=size))
    db.commit()
    return {"id": rid, "url": f"/api/reports/{rid}/download", "size_bytes": size}


@router.get("/reports")
def list_reports(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.execute(select(Report, Assessment).join(Assessment, Report.assessment_id == Assessment.id)
                      .where(Assessment.user_id == user.id).order_by(Report.created_at.desc())).all()
    return [{"id": r.id, "assessment_id": a.id, "assessment_date": iso(a.assessment_date),
             "created_at": iso(r.created_at), "size_bytes": r.size_bytes, "status": a.status,
             "url": r.report_url} for r, a in rows]


@router.get("/reports/{rid}/download")
def download(rid: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = db.execute(select(Report, Assessment).join(Assessment, Report.assessment_id == Assessment.id)
                     .where(Report.id == rid, Assessment.user_id == user.id)).first()
    if not row:
        raise HTTPException(404, "Report not found")
    path = Path(row[0].file_path).resolve()
    if settings.reports_dir.resolve() not in path.parents or not path.exists():
        raise HTTPException(404, "The report file is no longer available. Generate it again from the results page.")
    return FileResponse(path, media_type="application/pdf", filename=f"CardioCheck-report-{row[1].id[:8]}.pdf")
