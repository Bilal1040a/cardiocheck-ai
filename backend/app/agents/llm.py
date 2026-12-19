"""Optional LLM layer (Gemini or OpenAI). It only writes plain-language narratives from facts the
tools already computed. It never produces predictions, numbers or sources.

If no key is configured, `narrate` returns None and the agent uses a clearly labelled template.
"""
from __future__ import annotations

import re
import time

import httpx

from ..config import settings

FORBIDDEN = [
    r"\bconfirmed? (a )?diagnos", r"\byou (have|do not have|don't have) (heart disease|a heart)",
    r"\bdiagnos(e|ed|is) (you|of)", r"\bprescri", r"\btake \d+ ?mg",
    r"\bguarantee", r"\bcauses? your\b", r"\bis caused by\b",
]
_FORBIDDEN_RE = re.compile("|".join(FORBIDDEN), re.I)

SYSTEM = (
    "You write short, plain-language text for a student heart-health screening prototype. "
    "Use ONLY the facts given. Do not add numbers, medicines, doses, sources or claims that are not in the facts. "
    "Never say the person has or does not have heart disease, never give a diagnosis, never claim a cause, "
    "never tell the person to start or stop a medicine. Say 'estimate', 'pattern' and 'in this dataset'. "
    "Keep it under 120 words. No headings, no lists."
)


def status() -> dict:
    provider = settings.resolved_llm_provider
    return {"configured": provider is not None, "provider": provider, "model": settings.resolved_llm_model,
            "mode": "llm" if provider else "development"}


def _call_gemini(prompt: str) -> str:
    base = settings.llm_base_url or "https://generativelanguage.googleapis.com"
    url = f"{base}/v1beta/models/{settings.resolved_llm_model}:generateContent"
    r = httpx.post(url, headers={"x-goog-api-key": settings.gemini_api_key}, timeout=settings.llm_timeout_s,
                   json={"systemInstruction": {"parts": [{"text": SYSTEM}]},
                         "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                         "generationConfig": {"temperature": 0.3, "maxOutputTokens": 400}})
    r.raise_for_status()
    return r.json()["candidates"][0]["content"]["parts"][0]["text"]


def _call_openai(prompt: str) -> str:
    base = settings.llm_base_url or "https://api.openai.com"
    r = httpx.post(f"{base}/v1/chat/completions", timeout=settings.llm_timeout_s,
                   headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                   json={"model": settings.resolved_llm_model, "temperature": 0.3, "max_tokens": 400,
                         "messages": [{"role": "system", "content": SYSTEM}, {"role": "user", "content": prompt}]})
    r.raise_for_status()
    return r.json()["choices"][0]["message"]["content"]


def narrate(task: str, facts: str) -> dict | None:
    """Return {'text', 'provider', 'model', 'ms'} or {'error': ...}; None when no LLM is configured."""
    provider = settings.resolved_llm_provider
    if provider is None:
        return None
    prompt = f"Task: {task}\n\nFacts:\n{facts}"
    t0 = time.perf_counter()
    try:
        text = (_call_gemini if provider == "gemini" else _call_openai)(prompt).strip()
    except Exception as exc:  # network, quota, bad key, parse
        return {"error": f"{type(exc).__name__}: {str(exc)[:160]}", "provider": provider,
                "model": settings.resolved_llm_model}
    ms = round((time.perf_counter() - t0) * 1000)
    if not text or _FORBIDDEN_RE.search(text):
        return {"error": "LLM output rejected by the safety filter; template text used instead.",
                "provider": provider, "model": settings.resolved_llm_model, "ms": ms}
    return {"text": text, "provider": provider, "model": settings.resolved_llm_model, "ms": ms}
