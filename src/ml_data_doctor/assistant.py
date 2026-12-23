"""Optional local Ollama integration. No executable tools or raw samples."""

import os

import httpx
from fastapi import HTTPException
from pydantic import BaseModel, Field

MODEL = os.getenv("DOCTOR_MODEL", "").strip()


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=600)


def explain(report: dict, q: Question) -> str:
    if not MODEL:
        raise HTTPException(503, "Local assistant disabled.")
    facts = [(i["kind"], i["count"]) for i in report["issues"][:50]]
    prompt = f"Explain preprocessing for {report['rows']} training rows. Findings and counts: {facts}. No actions permitted. Question: {q.question}"
    try:
        response = httpx.post(
            "http://127.0.0.1:11434/api/generate",
            trust_env=False,
            timeout=45,
            json=dict(
                model=MODEL, prompt=prompt, stream=False, options=dict(num_predict=400)
            ),
        )
        response.raise_for_status()
        return response.json()["response"]
    except (httpx.HTTPError, KeyError, ValueError) as e:
        raise HTTPException(503, "Check local model availability.") from e
