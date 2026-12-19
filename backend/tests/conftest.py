import os, tempfile, pathlib
_tmp = tempfile.mkdtemp()
os.environ.update({"DATABASE_URL": os.environ.get("TEST_DATABASE_URL", f"sqlite:///{_tmp}/t.db"),
                   "DEMO_PACING_MS": "0", "REPORTS_DIR": f"{_tmp}/reports", "APP_ENV": "development",
                   "GEMINI_API_KEY": "", "OPENAI_API_KEY": "", "SUPABASE_URL": "", "SUPABASE_ANON_KEY": ""})
import time, uuid
import pytest
from fastapi.testclient import TestClient
from app.main import app

GOOD = dict(age=63, sex=1, cp=1, trestbps=145, chol=233, fbs=1, restecg=2, thalach=150,
            exang=0, oldpeak=2.3, slope=3, ca=0, thal=6)


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


def register(client, name="Tester"):
    email = f"{uuid.uuid4().hex[:8]}@example.com"
    r = client.post("/api/auth/register", json={"name": name, "email": email, "password": "Passw0rdx"})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["token"]}, email


@pytest.fixture()
def auth(client):
    return register(client)[0]


def wait_done(client, aid, headers, timeout=30):
    end = time.time() + timeout
    while time.time() < end:
        p = client.get(f"/api/assessments/{aid}/progress", headers=headers).json()
        if p["status"] in ("completed", "failed", "needs_correction"):
            return p
        time.sleep(0.2)
    raise AssertionError("assessment did not finish")


def submit(client, headers, params=None, **kw):
    r = client.post("/api/assessments", json={"parameters": params or GOOD, **kw}, headers=headers)
    assert r.status_code == 202, r.text
    return r.json()["id"]
