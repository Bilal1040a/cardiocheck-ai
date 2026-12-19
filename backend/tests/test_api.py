import json
import jwt, time
import pytest
from sqlalchemy import select
from conftest import GOOD, register, submit, wait_done


def test_auth_flow(client):
    h, email = register(client)
    assert client.get("/api/me", headers=h).json()["email"] == email
    assert client.post("/api/auth/login", json={"email": email, "password": "wrong1234"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": email, "password": "Passw0rdx"}).status_code == 200
    assert client.post("/api/auth/register", json={"name": "x", "email": email, "password": "Passw0rdx"}).status_code == 409
    assert client.post("/api/auth/register", json={"name": "x", "email": "a@b.co", "password": "short"}).status_code == 422
    assert client.get("/api/me").status_code == 401
    assert client.get("/api/me", headers={"Authorization": "Bearer junk"}).status_code == 401


def test_password_reset(client):
    _, email = register(client)
    r = client.post("/api/auth/forgot-password", json={"email": email}).json()
    tok = r["dev_reset_token"]
    assert client.post("/api/auth/reset-password", json={"token": tok, "password": "NewPass123"}).status_code == 200
    assert client.post("/api/auth/reset-password", json={"token": tok, "password": "NewPass456"}).status_code == 400  # one use
    assert client.post("/api/auth/login", json={"email": email, "password": "NewPass123"}).status_code == 200
    # unknown email gives the same shape, no token
    r2 = client.post("/api/auth/forgot-password", json={"email": "nobody@example.com"}).json()
    assert r2["ok"] and "dev_reset_token" not in r2


def test_full_workflow_and_report(client, auth):
    aid = submit(client, auth, urgent_symptoms=["fainting"])
    p = wait_done(client, aid, auth)
    assert p["status"] == "completed"
    names = [e["agent"] for e in p["events"]]
    order = ["Patient Intake Agent", "Data Analysis Agent", "ML Prediction Agent", "Explainability Agent",
             "Health Research Agent", "Report Generation Agent"]
    firsts = [names.index(n) for n in order]
    assert firsts == sorted(firsts)
    assert [x["agent_name"] for x in p["executions"]] == order
    assert all(x["execution_time"] >= 0 and x["status"] == "completed" for x in p["executions"])
    d = client.get(f"/api/assessments/{aid}", headers=auth).json()
    assert len(d["predictions"]) == 5 and d["summary"]["models_total"] == 5
    assert d["urgent_symptoms"] == ["fainting"]
    assert d["explanation"]["narrative"]["source"] == "template"   # no LLM key configured
    assert d["research"]["available"] and all(e["source"]["url"].startswith("https://") for e in d["research"]["entries"])
    assert len(d["reports"]) == 1
    pdf = client.get(d["reports"][0]["url"], headers=auth)
    assert pdf.status_code == 200 and pdf.content[:4] == b"%PDF"
    again = client.post(f"/api/assessments/{aid}/report", headers=auth)
    assert again.status_code == 201
    assert len(client.get("/api/reports", headers=auth).json()) == 2


def test_predictions_match_models(client, auth):
    from app.ml.service import model_service
    aid = submit(client, auth)
    wait_done(client, aid, auth)
    d = client.get(f"/api/assessments/{aid}", headers=auth).json()
    direct = {p["model_name"]: p["estimated_probability"] for p in model_service.predict_all(GOOD)}
    for p in d["predictions"]:
        assert p["estimated_probability"] == pytest.approx(direct[p["model_name"]])


def test_invalid_data_needs_correction_then_resubmit(client, auth):
    bad = {**GOOD, "chol": None, "age": 400, "cp": 9}
    aid = submit(client, auth, bad)
    p = wait_done(client, aid, auth)
    assert p["status"] == "needs_correction"
    d = client.get(f"/api/assessments/{aid}", headers=auth).json()
    assert d["predictions"] == []                      # nothing invented
    assert {e["field"] for e in d["validation"]["errors"]} == {"chol", "age", "cp"}
    assert any("stops and asks" in e["message"] for e in p["events"])
    assert [x["agent_name"] for x in p["executions"]] == ["Patient Intake Agent"]
    r = client.post(f"/api/assessments/{aid}/resubmit", json={"parameters": GOOD}, headers=auth)
    assert r.status_code == 202
    p2 = wait_done(client, aid, auth)
    assert p2["status"] == "completed" and p2["run"] == 2
    assert client.post(f"/api/assessments/{aid}/resubmit", json={"parameters": GOOD}, headers=auth).status_code == 409


def test_model_failure_reports_failure_without_predictions(client, auth, monkeypatch):
    from app.agents import tools
    def boom(params, threshold): raise RuntimeError("model file corrupted")
    monkeypatch.setattr(tools, "run_models", boom)
    aid = submit(client, auth)
    p = wait_done(client, aid, auth)
    assert p["status"] == "failed"
    d = client.get(f"/api/assessments/{aid}", headers=auth).json()
    assert d["predictions"] == [] and "model file corrupted" in d["failure"]["message"]
    agents = [x["agent_name"] for x in p["executions"]]
    assert "Explainability Agent" not in agents and agents[-1] == "Report Generation Agent"
    assert d["reports"]                                # a failure report exists


def test_research_unavailable_is_stated(client, auth, monkeypatch):
    from app.agents import tools
    monkeypatch.setattr(tools, "load_kb", lambda: None)
    aid = submit(client, auth)
    p = wait_done(client, aid, auth)
    d = client.get(f"/api/assessments/{aid}", headers=auth).json()
    assert d["research"]["available"] is False and "could not be loaded" in d["research"]["limitation"]
    assert d["status"] == "completed"


def test_disagreement_triggers_investigation(client, auth, monkeypatch):
    from app.agents import tools
    real = tools.run_models
    def split(params, threshold):
        out = real(params, threshold)
        for i, p in enumerate(out):
            p["estimated_probability"] = [0.9, 0.8, 0.7, 0.2, 0.1][i]
            p["predicted_class"] = int(p["estimated_probability"] >= threshold)
        return out
    monkeypatch.setattr(tools, "run_models", split)
    aid = submit(client, auth)
    p = wait_done(client, aid, auth)
    d = client.get(f"/api/assessments/{aid}", headers=auth).json()
    assert d["summary"]["category"] == "mixed" and d["summary"]["significant_disagreement"]
    assert d["explanation"]["disagreement"]["drivers"]
    assert any(e["type"] == "routing" and "disagree" in e["message"] for e in p["events"])


def test_access_control(client):
    a, _ = register(client); b, _ = register(client)
    aid = submit(client, a)
    wait_done(client, aid, a)
    rid = client.get(f"/api/assessments/{aid}", headers=a).json()["reports"][0]["id"]
    assert client.get(f"/api/assessments/{aid}", headers=b).status_code == 404
    assert client.delete(f"/api/assessments/{aid}", headers=b).status_code == 404
    assert client.get(f"/api/assessments/{aid}/progress", headers=b).status_code == 404
    assert client.get(f"/api/reports/{rid}/download", headers=b).status_code == 404
    assert client.get("/api/assessments", headers=b).json() == []


def test_history_delete_and_data_removal(client, auth):
    aid = submit(client, auth); wait_done(client, auth and aid, auth)
    import os
    path = client.get(f"/api/assessments/{aid}", headers=auth).json()["reports"][0]
    assert client.delete(f"/api/assessments/{aid}", headers=auth).status_code == 204
    assert client.get(f"/api/assessments/{aid}", headers=auth).status_code == 404
    assert client.get("/api/reports", headers=auth).json() == []
    aid2 = submit(client, auth); wait_done(client, aid2, auth)
    assert client.delete("/api/me/data", headers=auth).json()["deleted_assessments"] == 1
    assert client.get("/api/me/export", headers=auth).json()["assessments"] == []


def test_validation_rejects_unknown_and_bad_model(client, auth):
    assert client.post("/api/assessments", json={"parameters": {**GOOD, "hack": 1}}, headers=auth).status_code == 422
    assert client.post("/api/assessments", json={"parameters": GOOD, "selected_model": "GPT"}, headers=auth).status_code == 422
    assert client.post("/api/assessments", json={"parameters": GOOD, "threshold": 5}, headers=auth).status_code == 422


def test_lab_matches_independent_calculation(client, auth):
    import numpy as np
    from sklearn.metrics import accuracy_score, precision_score, recall_score, roc_auc_score
    lab = client.get("/api/lab?threshold=0.35", headers=auth).json()
    y = np.array(lab["y_test"])
    for name, m in lab["models"].items():
        pr = np.array(m["test_probabilities"]); pred = (pr >= 0.35).astype(int)
        got = m["at_threshold"]
        assert got["accuracy"] == pytest.approx(accuracy_score(y, pred))
        assert got["precision"] == pytest.approx(precision_score(y, pred, zero_division=0))
        assert got["recall"] == pytest.approx(recall_score(y, pred))
        assert got["roc_auc"] == pytest.approx(roc_auc_score(y, pr))
        srv = client.get(f"/api/lab/evaluate?model={name}&threshold=0.35", headers=auth).json()
        assert srv["accuracy"] == pytest.approx(got["accuracy"])
    assert lab["dataset"]["n_test"] == len(y)


def test_no_leakage_test_rows_not_in_train():
    from app.ml import core
    from app.config import settings
    df = core.load_data(settings.data_path)
    Xtr, Xte, ytr, yte = core.split_data(df)
    assert set(Xtr.index).isdisjoint(Xte.index) and len(Xtr) + len(Xte) == 303


def test_settings_and_profile(client, auth):
    r = client.patch("/api/me", json={"name": "New Name", "preferred_model": "KNN", "default_threshold": 0.4}, headers=auth)
    assert r.json()["name"] == "New Name" and r.json()["preferences"]["preferred_model"] == "KNN"
    assert client.patch("/api/me", json={"preferred_model": "Nope"}, headers=auth).status_code == 422
    assert client.post("/api/me/change-password", json={"current_password": "bad", "new_password": "Another123"}, headers=auth).status_code == 403
    assert client.post("/api/me/change-password", json={"current_password": "Passw0rdx", "new_password": "Another123"}, headers=auth).status_code == 200


def test_dashboard_and_agents(client, auth):
    aid = submit(client, auth); wait_done(client, aid, auth)
    d = client.get("/api/dashboard", headers=auth).json()
    assert d["total"] == 1 and d["reports"] == 1 and len(d["model_performance"]) == 5 and d["executions"]
    a = client.get("/api/agents", headers=auth).json()
    assert len(a["agents"]) == 6 and all(x["last"] for x in a["agents"])
    assert client.get("/api/notifications", headers=auth).json()


def test_feedback_and_meta(client):
    assert client.post("/api/feedback", json={"name": "A", "email": "a@b.co", "message": "Hello there"}).status_code == 201
    m = client.get("/api/meta").json()
    assert len(m["features"]) == 13 and len(m["agents"]) == 6
    assert client.get("/api/config").json()["auth_mode"] == "local"


def test_llm_path_with_mock_server(client, auth, monkeypatch):
    """The Gemini path against a local fake server: narrative is used, unsafe text is rejected."""
    import threading
    from http.server import BaseHTTPRequestHandler, HTTPServer
    from app.config import settings
    reply = {"text": "These estimates describe patterns in a small dataset."}

    class H(BaseHTTPRequestHandler):
        def do_POST(self):
            self.rfile.read(int(self.headers["content-length"]))
            body = json.dumps({"candidates": [{"content": {"parts": [{"text": reply["text"]}]}}]}).encode()
            self.send_response(200); self.send_header("content-type", "application/json"); self.end_headers(); self.wfile.write(body)
        def log_message(self, *a): pass
    srv = HTTPServer(("127.0.0.1", 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
    monkeypatch.setattr(settings, "gemini_api_key", "test"); monkeypatch.setattr(settings, "llm_provider", "auto")
    monkeypatch.setattr(settings, "llm_base_url", f"http://127.0.0.1:{srv.server_port}")
    aid = submit(client, auth); wait_done(client, aid, auth)
    d = client.get(f"/api/assessments/{aid}", headers=auth).json()
    assert d["explanation"]["narrative"]["source"] == "llm" and d["explanation"]["narrative"]["provider"] == "gemini"
    reply["text"] = "This confirms a diagnosis of heart disease."
    aid = submit(client, auth); wait_done(client, aid, auth)
    d = client.get(f"/api/assessments/{aid}", headers=auth).json()
    assert d["explanation"]["narrative"]["source"] == "template"
    srv.shutdown()


def test_supabase_jwt_verification(client, monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings, "supabase_url", "https://x.supabase.co")
    monkeypatch.setattr(settings, "supabase_anon_key", "anon")
    monkeypatch.setattr(settings, "supabase_jwt_secret", "s" * 40)
    monkeypatch.setenv("AUTH_MODE", "supabase")
    claims = {"sub": "11111111-1111-1111-1111-111111111111", "email": "sb@example.com", "aud": "authenticated",
              "exp": int(time.time()) + 600, "user_metadata": {"name": "Sb User"}}
    good = jwt.encode(claims, "s" * 40, algorithm="HS256")
    r = client.get("/api/me", headers={"Authorization": f"Bearer {good}"})
    assert r.status_code == 200 and r.json()["name"] == "Sb User"      # user row created on first sight
    forged = jwt.encode(claims, "other" * 10, algorithm="HS256")
    assert client.get("/api/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401
    expired = jwt.encode({**claims, "exp": int(time.time()) - 5}, "s" * 40, algorithm="HS256")
    assert client.get("/api/me", headers={"Authorization": f"Bearer {expired}"}).status_code == 401
    assert client.get("/api/config").json()["supabase"]["url"] == "https://x.supabase.co"


def test_supabase_falls_back_to_remote_check(client, monkeypatch):
    """If local JWT verification fails (wrong secret, unknown key), Supabase's own /user endpoint decides."""
    from app import security
    from app.config import settings
    monkeypatch.setattr(settings, "supabase_url", "https://x.supabase.co")
    monkeypatch.setattr(settings, "supabase_anon_key", "anon")
    monkeypatch.setattr(settings, "supabase_jwt_secret", "wrong-secret-" + "x" * 30)
    monkeypatch.setenv("AUTH_MODE", "supabase")
    uid = "22222222-2222-2222-2222-222222222222"
    good = jwt.encode({"sub": uid, "aud": "authenticated", "exp": int(time.time()) + 600}, "real-secret-" + "y" * 30, algorithm="HS256")
    seen = {}

    class R:
        def __init__(self, code, body): self.status_code, self._b, self.text = code, body, ""
        def json(self): return self._b
    def fake_get(url, headers=None, timeout=None):
        seen["url"], seen["headers"] = url, headers
        if headers["Authorization"] == f"Bearer {good}":
            return R(200, {"id": uid, "email": "remote@example.com", "user_metadata": {"name": "Remote User"}})
        return R(401, {})
    monkeypatch.setattr(security.httpx, "get", fake_get)
    r = client.get("/api/me", headers={"Authorization": f"Bearer {good}"})
    assert r.status_code == 200 and r.json()["email"] == "remote@example.com"
    assert seen["url"] == "https://x.supabase.co/auth/v1/user" and seen["headers"]["apikey"] == "anon"
    assert client.get("/api/me", headers={"Authorization": "Bearer nonsense"}).status_code == 401
