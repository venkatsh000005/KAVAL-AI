import json
import time
from typing import Any, Dict, Optional

import httpx
from ..config import settings


class OllamaClient:
    """Async client for local Ollama inference with retry, timeout, and offline handling."""

    def __init__(
        self,
        base_url: Optional[str] = None,
        model: Optional[str] = None,
        timeout_seconds: Optional[int] = None,
        max_retries: Optional[int] = None,
    ) -> None:
        self.base_url = (base_url or settings.OLLAMA_URL).rstrip("/")
        self.model = "qwen2.5:1.5b"
        self.timeout_seconds = timeout_seconds or settings.OLLAMA_TIMEOUT_SECONDS
        self.max_retries = max_retries if max_retries is not None else settings.OLLAMA_MAX_RETRIES

    async def health(self) -> Dict[str, Any]:
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                resp = await client.get(f"{self.base_url}/api/tags")
                resp.raise_for_status()
                data = resp.json()
                models = [m.get("name", "") for m in data.get("models", [])]
                model_ready = any(m == self.model or m.startswith(self.model.split(":")[0]) for m in models)
                return {
                    "status": "online",
                    "url": self.base_url,
                    "configured_model": self.model,
                    "model_available": model_ready,
                    "installed_models": models,
                    "error": None,
                }
        except Exception as exc:
            return {
                "status": "offline",
                "url": self.base_url,
                "configured_model": self.model,
                "model_available": False,
                "installed_models": [],
                "error": str(exc),
            }

    async def chat_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        model: Optional[str] = None,
        temperature: float = 0.1,
    ) -> Dict[str, Any]:
        """
        Send a structured JSON chat request to Ollama with bounded retries and timeout.
        Returns {'ok': bool, 'data': dict|None, 'error': str|None, 'duration_ms': int, 'offline': bool}.
        """
        target_model = model or self.model
        payload = {
            "model": target_model,
            "stream": False,
            "format": "json",
            "options": {"temperature": temperature, "num_ctx": 2048},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        start = time.perf_counter()
        last_error = "Unknown error"
        offline = False

        for attempt in range(self.max_retries + 1):
            try:
                async with httpx.AsyncClient(timeout=float(self.timeout_seconds)) as client:
                    resp = await client.post(f"{self.base_url}/api/chat", json=payload)
                    resp.raise_for_status()
                    raw = resp.json()
                    content = (raw.get("message") or {}).get("content", "").strip()
                    parsed = self._parse_json_safe(content)
                    if parsed is None:
                        last_error = "Model returned non-JSON output"
                        continue
                    return {
                        "ok": True,
                        "data": parsed,
                        "error": None,
                        "duration_ms": int((time.perf_counter() - start) * 1000),
                        "offline": False,
                    }
            except (httpx.ConnectError, httpx.ConnectTimeout) as exc:
                offline = True
                last_error = f"Ollama unreachable at {self.base_url}: {exc}"
                break
            except httpx.ReadTimeout:
                last_error = f"Ollama request timed out after {self.timeout_seconds}s (attempt {attempt + 1})"
            except Exception as exc:
                last_error = str(exc)

        return {
            "ok": False,
            "data": None,
            "error": last_error,
            "duration_ms": int((time.perf_counter() - start) * 1000),
            "offline": offline,
        }

    @staticmethod
    def _parse_json_safe(content: str) -> Optional[Dict[str, Any]]:
        if not content:
            return None
        try:
            obj = json.loads(content)
            return obj if isinstance(obj, dict) else {"result": obj}
        except json.JSONDecodeError:
            # Attempt to extract JSON object block if wrapped in markdown fences
            start = content.find("{")
            end = content.rfind("}")
            if start != -1 and end > start:
                try:
                    obj = json.loads(content[start : end + 1])
                    return obj if isinstance(obj, dict) else None
                except json.JSONDecodeError:
                    return None
            return None
