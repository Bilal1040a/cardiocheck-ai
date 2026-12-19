"""LangGraph wiring: START > intake > analysis > prediction > explainability > research > report > END,
with conditional routing for invalid data and model failure."""
from __future__ import annotations

from langgraph.graph import END, START, StateGraph

from .events import Recorder
from .nodes import Graph, route_after_intake, route_after_prediction
from .state import AGENT_NAME, AgentState


def build_graph(rec: Recorder):
    g = Graph(rec)

    def request_correction(state: AgentState):
        errs = state["validation"]["errors"]
        rec.event(AGENT_NAME["intake"], "routing",
                  f"Routing: {len(errs)} value(s) are invalid or missing, so the workflow stops and asks the patient to correct them. Nothing was predicted.",
                  {"fields": [e["field"] for e in errs]})
        return {"status": "needs_correction"}

    wf = StateGraph(AgentState)
    wf.add_node("intake", g.intake)
    wf.add_node("request_correction", request_correction)
    wf.add_node("analysis", g.analysis)
    wf.add_node("prediction", g.prediction)
    wf.add_node("explainability", g.explainability)
    wf.add_node("research", g.research)
    wf.add_node("report", g.report)

    wf.add_edge(START, "intake")
    wf.add_conditional_edges("intake", route_after_intake,
                             {"analysis": "analysis", "request_correction": "request_correction"})
    wf.add_edge("request_correction", END)
    wf.add_edge("analysis", "prediction")
    wf.add_conditional_edges("prediction", route_after_prediction,
                             {"explainability": "explainability", "report": "report"})
    wf.add_conditional_edges("explainability", lambda st: "report" if st.get("failure") else "research",
                             {"research": "research", "report": "report"})
    wf.add_edge("research", "report")
    wf.add_edge("report", END)
    return wf.compile()
