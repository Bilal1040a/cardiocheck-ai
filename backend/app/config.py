"""Application settings, read from environment variables (and an optional .env file).

Every external service is optional. When something is not configured the app runs in a
clearly labelled development mode instead of pretending the service exists:

* No Supabase settings   -> local email/password accounts stored in the local database.
* No DATABASE_URL        -> SQLite file in backend/data/.
* No Gemini/OpenAI key   -> agents write their narratives from templates (no LLM call).
"""
from __future__ import annotations

import os
import secrets
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND_DIR / ".env")


def _bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _dev_secret() -> str:
    """A stable random secret for development so login tokens survive restarts."""
    path = BACKEND_DIR / "data" / ".dev_secret"
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        return path.read_text().strip()
    value = secrets.token_urlsafe(48)
    path.write_text(value)
    return value


def _database_url() -> str:
    url = os.getenv("DATABASE_URL", "").strip()
    if not url:
        return f"sqlite:///{(BACKEND_DIR / 'data' / 'cardiocheck.db').as_posix()}"
    # Supabase and Heroku style URLs start with postgres://; SQLAlchemy wants a driver name.
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


@dataclass
class Settings:
    app_env: str = field(default_factory=lambda: os.getenv("APP_ENV", "development"))
    database_url: str = field(default_factory=_database_url)
    secret_key: str = ""
    token_ttl_minutes: int = field(default_factory=lambda: int(os.getenv("TOKEN_TTL_MINUTES", "720")))
    cors_origins: list[str] = field(default_factory=lambda: [
        o.strip() for o in os.getenv(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173"
        ).split(",") if o.strip()])

    # Supabase (optional)
    supabase_url: str = field(default_factory=lambda: os.getenv("SUPABASE_URL", "").strip().rstrip("/"))
    supabase_anon_key: str = field(default_factory=lambda: os.getenv("SUPABASE_ANON_KEY", "").strip())
    supabase_jwt_secret: str = field(default_factory=lambda: os.getenv("SUPABASE_JWT_SECRET", "").strip())

    # LLM (optional)
    gemini_api_key: str = field(default_factory=lambda: os.getenv("GEMINI_API_KEY", "").strip())
    openai_api_key: str = field(default_factory=lambda: os.getenv("OPENAI_API_KEY", "").strip())
    llm_provider: str = field(default_factory=lambda: os.getenv("LLM_PROVIDER", "auto").strip().lower())
    llm_model: str = field(default_factory=lambda: os.getenv("LLM_MODEL", "").strip())
    llm_base_url: str = field(default_factory=lambda: os.getenv("LLM_BASE_URL", "").strip())
    llm_timeout_s: float = field(default_factory=lambda: float(os.getenv("LLM_TIMEOUT_S", "25")))

    # Behaviour
    demo_pacing_ms: int = field(default_factory=lambda: int(os.getenv("DEMO_PACING_MS", "600")))
    research_enabled: bool = field(default_factory=lambda: _bool("RESEARCH_ENABLED", True))
    reports_dir: Path = field(default_factory=lambda: Path(
        os.getenv("REPORTS_DIR", str(BACKEND_DIR / "data" / "reports"))))
    artifacts_dir: Path = field(default_factory=lambda: Path(
        os.getenv("ARTIFACTS_DIR", str(BACKEND_DIR / "data" / "artifacts"))))
    data_path: Path = field(default_factory=lambda: Path(
        os.getenv("DATASET_PATH", str(BACKEND_DIR / "data" / "processed.cleveland.data"))))

    def __post_init__(self) -> None:
        key = os.getenv("SECRET_KEY", "").strip()
        if not key:
            if self.app_env == "production":
                raise RuntimeError("SECRET_KEY must be set when APP_ENV=production")
            key = _dev_secret()
        self.secret_key = key
        self.reports_dir.mkdir(parents=True, exist_ok=True)
        self.artifacts_dir.mkdir(parents=True, exist_ok=True)

    # ---- derived ----
    @property
    def auth_mode(self) -> str:
        forced = os.getenv("AUTH_MODE", "").strip().lower()
        if forced in {"local", "supabase"}:
            return forced
        return "supabase" if (self.supabase_url and self.supabase_anon_key) else "local"

    @property
    def resolved_llm_provider(self) -> str | None:
        """'gemini', 'openai' or None (development mode)."""
        if self.llm_provider == "none":
            return None
        if self.llm_provider == "gemini" and self.gemini_api_key:
            return "gemini"
        if self.llm_provider == "openai" and self.openai_api_key:
            return "openai"
        if self.llm_provider == "auto":
            if self.gemini_api_key:
                return "gemini"
            if self.openai_api_key:
                return "openai"
        return None

    @property
    def resolved_llm_model(self) -> str | None:
        provider = self.resolved_llm_provider
        if provider is None:
            return None
        if self.llm_model:
            return self.llm_model
        return "gemini-2.5-flash" if provider == "gemini" else "gpt-4o-mini"


settings = Settings()


def reload_settings() -> Settings:
    """Used by tests to pick up changed environment variables."""
    global settings
    settings = Settings()
    return settings
