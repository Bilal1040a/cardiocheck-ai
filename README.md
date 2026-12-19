# CardioCheck AI

An educational heart-health screening platform where **six LangGraph agents** and **five scikit-learn models** work together on the UCI Cleveland dataset (303 patients). Built for the Pak Angels GenAI and Agentic AI hackathon.

> Educational prototype. Not a medical device, not clinically validated, never a diagnosis.

## Run it

Requirements: Python 3.11+, Node 20+.

```bash
./run_dev.sh          # API on :8000, app on http://localhost:5173
# or a single process:
./run_prod.sh         # builds the front end, serves everything on http://localhost:8000
```

Manual steps: `pip install -r backend/requirements.txt`, then `cd backend && python -m uvicorn app.main:app --port 8000`, and in another terminal `cd frontend && npm install && npm run dev`.

The first start trains the five models (about 6 seconds) and saves them under `backend/data/artifacts/`.

## Development mode vs configured mode

Nothing needs an account or key to run. Each service falls back to a labelled development mode:

| Service | Not configured | Configured |
|---|---|---|
| Auth | Local email/password accounts (scrypt hashes, signed tokens). Forgot-password shows the reset link on screen because no email is sent. | Set `SUPABASE_URL`, `SUPABASE_ANON_KEY` (+ `SUPABASE_JWT_SECRET`). The browser signs in with Supabase and the API verifies its JWT. |
| Database | SQLite file in `backend/data/` | `DATABASE_URL` for PostgreSQL / Supabase. Run `supabase/schema.sql` first (tables + row level security). |
| Language model | Agents run all real tools and models; plain-language text is written from templates and labelled as such in the UI | `GEMINI_API_KEY` or `OPENAI_API_KEY`. The Explainability and Report agents ask the model to phrase their findings; unsafe wording is rejected and falls back to the template. |

Copy `backend/.env.example` to `backend/.env` to configure. The sidebar and AI Agent Center always show which mode is active.

## Architecture

```
frontend/   React 19, TypeScript, Tailwind v4, Radix + cva components (shadcn-style), Recharts, Framer Motion
backend/app/
  main.py, config.py, db.py, models.py, security.py, schemas.py
  routers/    auth, assessments (+ progress, reports), misc (config, lab, dashboard, analytics, agents, settings)
  ml/         core.py (pipelines, split), service.py (training, evaluation, prediction), train.py
  agents/     state, tools, nodes (six agents), graph (LangGraph), runner (background thread), llm, events
  services/   pdf_report.py (reportlab)
  knowledge/  medical_kb.json (referenced educational passages)
supabase/schema.sql   tables mirroring the models + RLS policies
e2e/e2e.cjs           Playwright journey test (desktop + mobile)
```

### The agent workflow

`START > Intake > Analysis > Prediction > Explainability > Research > Report > END`, with conditional edges:

- **Invalid or missing data**: Intake ends the run with status `needs_correction`. Nothing is predicted. The user corrects the flagged fields and resubmits (a new run of the same assessment).
- **Model failure**: the graph jumps to the Report agent, which writes a failure report. No predictions are stored or shown.
- **Models disagree** (a 3-2 split or a probability spread above 0.35): the Explainability agent calls `investigate_disagreement` and logs a routing event.
- **Research unavailable** (knowledge base missing or `RESEARCH_ENABLED=false`): the limitation is stated in the results and the PDF.

Agents share a typed state. Every tool call is timed and written as an `agent_events` row the moment it happens; the Agent Center polls those rows. `DEMO_PACING_MS` (default 600) adds a short pause between agents so the animation is watchable. Set it to 0 for full speed.

### Machine learning

Pipelines (median/mode imputation, scaling, model) are fitted on the 80% training split only; scaling and imputation never see test rows. Test metrics come from 61 held-out patients, plus 5-fold cross-validation on the training patients. The Model Laboratory slider recomputes metrics in the browser from the saved test probabilities and cross-checks one model against the server.

Explainability: exact Logistic Regression contributions, plus a model-agnostic baseline-substitution method for all five models. SHAP is not used.

## Tests

```bash
cd backend && python -m pytest tests -q                 # 18 tests (SQLite)
TEST_DATABASE_URL=postgresql://... python -m pytest tests -q   # same suite on PostgreSQL
cd e2e && BASE=http://127.0.0.1:5173 node e2e.cjs       # browser journey, needs Playwright
```

Tests cover auth, access control between users, the full six-agent run, invalid data and resubmission, forced model failure, missing research, forced disagreement, lab metrics vs scikit-learn, train/test disjointness, PDF download, deletion, the Gemini path against a local fake server, and Supabase JWT verification with locally signed tokens.

## Honest limits

- The Supabase Auth and Gemini/OpenAI paths were tested only against local stand-ins (signed test tokens, a fake HTTP server), not live services, because no keys were available.
- Agents choose their tools by fixed logic, not by an LLM deciding which tool to call. The LLM only phrases findings.
- UI components are hand-written in the shadcn style (Radix primitives, class-variance-authority), not generated by the shadcn CLI.
- Educational passages are short paraphrases written for this project. Source pages for blood pressure, cholesterol and fasting glucose were checked; the other nine (ECG, stress testing, heart rate, angina, angiography, thallium scan, risk factors, overview, warning signs) could not be fetched during the build and are marked `url_checked: false` in `medical_kb.json`. Their wording is general knowledge, but open each link and confirm it before presenting.
- Dataset: 303 patients, one hospital, mostly men. Results illustrate how models behave and are not reliable for anyone's health.
