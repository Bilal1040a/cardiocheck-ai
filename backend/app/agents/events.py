"""Writes the execution log. Each event is committed immediately so the browser can poll it live."""
from __future__ import annotations

from sqlalchemy import func, select

from ..db import SessionLocal
from ..models import AgentEvent, AgentExecution


class Recorder:
    def __init__(self, assessment_id: str, run: int):
        self.assessment_id, self.run = assessment_id, run
        with SessionLocal() as db:
            self.seq = db.scalar(select(func.coalesce(func.max(AgentEvent.seq), 0))
                                 .where(AgentEvent.assessment_id == assessment_id)) or 0

    def event(self, agent: str, kind: str, message: str, data: dict | None = None) -> None:
        self.seq += 1
        with SessionLocal() as db:
            db.add(AgentEvent(assessment_id=self.assessment_id, run=self.run, seq=self.seq,
                              agent_name=agent, event_type=kind, message=message, data=data))
            db.commit()

    def execution(self, agent: str, status: str, input_summary: str, output_summary: str,
                  ms: float, tool_calls: list, llm: dict | None, error: str | None) -> None:
        with SessionLocal() as db:
            db.add(AgentExecution(assessment_id=self.assessment_id, run=self.run, agent_name=agent,
                                  status=status, input_summary=input_summary, output_summary=output_summary,
                                  execution_time=round(ms, 1), tool_calls=tool_calls, llm=llm, error=error))
            db.commit()
