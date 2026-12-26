from __future__ import annotations

import json
import re
from typing import Any

import httpx

from app.core.config import get_settings

FALLBACK_MODELS: tuple[str, ...] = ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite")
GROQ_FALLBACK_MODELS: tuple[str, ...] = (
    "openai/gpt-oss-120b",
    "qwen/qwen3.8-27b",
    "openai/gpt-oss-20b",
)


class LLMClient:
    """Provider-agnostic LLM adapter (Gemini REST primary, Groq for AI Coach chat, graceful fallback)."""

    def __init__(self) -> None:
        self.settings = get_settings()

    @property
    def has_live_provider(self) -> bool:
        return bool(self.settings.gemini_api_key.strip())

    @property
    def has_groq_provider(self) -> bool:
        return bool(self.settings.groq_api_key.strip())

    def _groq_model_candidates(self) -> list[str]:
        primary = (self.settings.groq_model or "openai/gpt-oss-120b").strip()
        models = [primary]
        for fallback_model in GROQ_FALLBACK_MODELS:
            if fallback_model not in models:
                models.append(fallback_model)
        return models

    async def generate_groq_chat(
        self,
        messages: list[dict[str, str]],
        fallback: str,
        temperature: float = 0.45,
        max_tokens: int = 512,
    ) -> str | None:
        api_key = self.settings.groq_api_key.strip()
        if not api_key:
            return None

        url = "https://api.groq.com/openai/v1/chat/completions"
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            for model in self._groq_model_candidates():
                payload = {
                    "model": model,
                    "messages": messages,
                    "temperature": temperature,
                    "max_tokens": max_tokens,
                }
                try:
                    res = await client.post(url, headers=headers, json=payload)
                    if res.status_code != 200:
                        continue
                    data = res.json()
                    content = (
                        data.get("choices", [{}])[0]
                        .get("message", {})
                        .get("content", "")
                    )
                    if isinstance(content, str) and content.strip():
                        return content.strip()
                except Exception:
                    continue
        return None

    def _model_candidates(self) -> list[str]:
        primary = (self.settings.gemini_model or "gemini-3.5-flash-lite").strip()
        models = [primary]
        for fallback_model in FALLBACK_MODELS:
            if fallback_model not in models:
                models.append(fallback_model)
        return models

    async def _post_gemini(self, api_key: str, payload: dict[str, Any]) -> str | None:
        async with httpx.AsyncClient(timeout=20.0) as client:
            for model in self._model_candidates():
                url = (
                    "https://generativelanguage.googleapis.com/v1beta/models/"
                    f"{model}:generateContent?key={api_key}"
                )
                try:
                    res = await client.post(url, json=payload)
                    if res.status_code != 200:
                        continue
                    data = res.json()
                    parts = (
                        data.get("candidates", [{}])[0]
                        .get("content", {})
                        .get("parts", [])
                    )
                    text = "".join(
                        p.get("text", "") for p in parts if isinstance(p, dict) and p.get("text")
                    ).strip()
                    if text:
                        return text
                except Exception:
                    continue
        return None

    async def generate_json(self, prompt: str, fallback: dict[str, Any]) -> dict[str, Any]:
        api_key = self.settings.gemini_api_key.strip()
        if not api_key:
            return fallback

        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "temperature": 0.25,
                "responseMimeType": "application/json",
            },
        }
        try:
            text = await self._post_gemini(api_key, payload)
            if not text:
                return fallback
            cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.IGNORECASE)
            parsed = json.loads(cleaned)
            return parsed if isinstance(parsed, dict) else fallback
        except Exception:
            return fallback

    async def generate_text(self, prompt: str, fallback: str) -> str:
        api_key = self.settings.gemini_api_key.strip()
        if not api_key:
            return fallback

        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.45},
        }
        try:
            text = await self._post_gemini(api_key, payload)
            return text or fallback
        except Exception:
            return fallback


llm_client = LLMClient()
