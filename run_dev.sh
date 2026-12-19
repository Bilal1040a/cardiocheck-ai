#!/usr/bin/env bash
# Starts the API (port 8000) and the React dev server (port 5173). Open http://localhost:5173
set -e
cd "$(dirname "$0")"
pip install -r backend/requirements.txt >/dev/null
(cd frontend && [ -d node_modules ] || npm install)
(cd backend && python -m uvicorn app.main:app --port 8000) &
API=$!
trap "kill $API" EXIT
(cd frontend && npm run dev)
