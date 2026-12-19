#!/usr/bin/env bash
# Builds the front end and serves everything from one process on http://localhost:8000
set -e
cd "$(dirname "$0")"
pip install -r backend/requirements.txt >/dev/null
(cd frontend && npm install && npm run build)
cd backend && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
