from __future__ import annotations

from typing import Any, TypedDict

AGENTS = [
    {"key": "intake", "name": "Patient Intake Agent", "icon": "clipboard-check",
     "responsibility": "Checks every answer is present, in range and uses a valid code. Asks for corrections instead of guessing.",
     "task": "Validate the 13 health parameters"},
    {"key": "analysis", "name": "Data Analysis Agent", "icon": "chart-scatter",
     "responsibility": "Compares your values with published reference bands and with the dataset, and looks for unusual combinations.",
     "task": "Find unusual values and patterns"},
    {"key": "prediction", "name": "ML Prediction Agent", "icon": "cpu",
     "responsibility": "Runs all five trained models and measures how far they agree.",
     "task": "Run five models and compare"},
    {"key": "explainability", "name": "Explainability Agent", "icon": "scan-search",
     "responsibility": "Shows which inputs moved each estimate, and explains why models disagree when they do.",
     "task": "Explain what moved each estimate"},
    {"key": "research", "name": "Health Research Agent", "icon": "book-open-check",
     "responsibility": "Finds educational passages from trusted health organisations, kept separate from your own results.",
     "task": "Collect referenced education"},
    {"key": "report", "name": "Report Generation Agent", "icon": "file-text",
     "responsibility": "Assembles the structured report and the printable PDF.",
     "task": "Build the report and PDF"},
]
AGENT_NAME = {a["key"]: a["name"] for a in AGENTS}


class AgentState(TypedDict, total=False):
    assessment_id: str
    run: int
    parameters: dict
    urgent_symptoms: list
    threshold: float
    selected_model: str
    date: str
    # produced by agents
    validation: dict
    analysis: dict
    predictions: list
    summary: dict
    explanation: dict
    research: dict
    narratives: dict
    failure: dict | None
    status: str  # running | completed | failed | needs_correction
    report_file: str | None
    log: list[Any]
