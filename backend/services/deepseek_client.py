import json
import logging
import re
import time
from pathlib import Path
from typing import Any, AsyncGenerator

import httpx

from config import DEEPSEEK_API_KEY, DEEPSEEK_BASE_URL, DEEPSEEK_MODEL
from utils.log_helpers import BANNER, log_section, preview_text

PROMPTS_DIR = Path(__file__).resolve().parent.parent / "prompts"
logger = logging.getLogger("knowledge_graph.deepseek")


def _trace(trace_id: str) -> str:
    return trace_id or "-"


def is_configured() -> bool:
    return bool(DEEPSEEK_API_KEY)


def load_prompt(name: str) -> str:
    path = PROMPTS_DIR / f"{name}.txt"
    return path.read_text(encoding="utf-8")


def render_prompt(template: str, **kwargs: str) -> str:
    result = template
    for key, value in kwargs.items():
        result = result.replace(f"{{{{{key}}}}}", value)
    return result


def extract_json_object(text: str) -> dict[str, Any]:
    cleaned = text.strip()
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", cleaned)
    if fence:
        cleaned = fence.group(1).strip()
    return json.loads(cleaned)


def _summarize_messages(messages: list[dict[str, str]]) -> str:
    parts = []
    for msg in messages:
        role = msg.get("role", "?")
        content = preview_text(msg.get("content", ""), 120)
        parts.append(f"{role}: {content}")
    return "\n  ".join(parts)


async def chat_completion_text(
    messages: list[dict[str, str]],
    *,
    temperature: float = 0.7,
    purpose: str = "completion",
    trace_id: str = "",
) -> str:
    if not DEEPSEEK_API_KEY:
        raise RuntimeError("DEEPSEEK_API_KEY is not configured")

    url = f"{DEEPSEEK_BASE_URL}/v1/chat/completions"

    trace = _trace(trace_id)
    log_section(logger, f"[TRACE][AI][SEND][{trace}] DeepSeek API request | mode=non-stream | purpose={purpose}")
    logger.info("[TRACE][AI][SEND][%s] url=%s", trace, url)
    logger.info("[TRACE][AI][SEND][%s] model=%s | temperature=%s", trace, DEEPSEEK_MODEL, temperature)
    logger.info("[TRACE][AI][SEND][%s] messages:\n  %s", trace, _summarize_messages(messages))

    body: dict[str, Any] = {
        "model": DEEPSEEK_MODEL,
        "messages": messages,
        "temperature": temperature,
        "stream": False,
    }
    headers = {
        "Authorization": f"Bearer {DEEPSEEK_API_KEY}",
        "Content-Type": "application/json",
    }

    started = time.perf_counter()
    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            logger.info("[TRACE][AI][HTTP][%s] POST sent, waiting for DeepSeek response", trace)
            response = await client.post(url, headers=headers, json=body)
            elapsed_ms = (time.perf_counter() - started) * 1000

            if response.is_error:
                logger.error(
                    "[TRACE][AI][ERROR][%s] DeepSeek returned error | status=%s | elapsed=%.0fms | body=%s",
                    trace,
                    response.status_code,
                    elapsed_ms,
                    preview_text(response.text, 400),
                )
                response.raise_for_status()

            data = response.json()
            content = data["choices"][0]["message"]["content"]
            usage = data.get("usage", {})

            logger.info(
                "[TRACE][AI][RECV][%s] DeepSeek response success | status=%s | elapsed=%.0fms | "
                "prompt_tokens=%s | completion_tokens=%s",
                trace,
                response.status_code,
                elapsed_ms,
                usage.get("prompt_tokens", "?"),
                usage.get("completion_tokens", "?"),
            )
            logger.info("[TRACE][AI][RECV][%s] DeepSeek reply preview: %s", trace, preview_text(content, 600))
            logger.info(BANNER)
            return content
    except httpx.HTTPError as exc:
        elapsed_ms = (time.perf_counter() - started) * 1000
        logger.exception(
            "[TRACE][AI][ERROR][%s] DeepSeek HTTP failed | purpose=%s | elapsed=%.0fms | %s",
            trace,
            purpose,
            elapsed_ms,
            exc,
        )
        raise


async def chat_completion_stream(
    messages: list[dict[str, str]],
    *,
    temperature: float = 0.7,
    purpose: str = "stream",
    trace_id: str = "",
) -> AsyncGenerator[str, None]:
    if not DEEPSEEK_API_KEY:
        raise RuntimeError("DEEPSEEK_API_KEY is not configured")

    url = f"{DEEPSEEK_BASE_URL}/v1/chat/completions"
    trace = _trace(trace_id)
    log_section(logger, f"[TRACE][AI][SEND][{trace}] DeepSeek API request | mode=stream | purpose={purpose}")
    logger.info("[TRACE][AI][SEND][%s] url=%s", trace, url)
    logger.info("[TRACE][AI][SEND][%s] model=%s | temperature=%s", trace, DEEPSEEK_MODEL, temperature)
    logger.info("[TRACE][AI][SEND][%s] messages:\n  %s", trace, _summarize_messages(messages))

    body: dict[str, Any] = {
        "model": DEEPSEEK_MODEL,
        "messages": messages,
        "temperature": temperature,
        "stream": True,
    }
    headers = {
        "Authorization": f"Bearer {DEEPSEEK_API_KEY}",
        "Content-Type": "application/json",
    }

    started = time.perf_counter()
    token_count = 0
    collected: list[str] = []

    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            logger.info("[TRACE][AI][HTTP][%s] streaming POST sent, waiting for DeepSeek response", trace)
            async with client.stream("POST", url, headers=headers, json=body) as response:
                if response.is_error:
                    raw = await response.aread()
                    logger.error(
                        "[TRACE][AI][ERROR][%s] DeepSeek stream error | status=%s | body=%s",
                        trace,
                        response.status_code,
                        preview_text(raw.decode(errors="replace"), 400),
                    )
                    response.raise_for_status()

                async for line in response.aiter_lines():
                    if not line.startswith("data: "):
                        continue
                    payload = line[6:].strip()
                    if payload == "[DONE]":
                        break
                    try:
                        chunk = json.loads(payload)
                    except json.JSONDecodeError:
                        continue
                    delta = chunk["choices"][0].get("delta", {})
                    content = delta.get("content")
                    if content:
                        token_count += 1
                        collected.append(content)
                        yield content

        elapsed_ms = (time.perf_counter() - started) * 1000
        logger.info(
            "[TRACE][AI][RECV][%s] DeepSeek stream complete | chunks=%s | elapsed=%.0fms | reply=%s",
            trace,
            token_count,
            elapsed_ms,
            preview_text("".join(collected), 600),
        )
    except httpx.HTTPError as exc:
        elapsed_ms = (time.perf_counter() - started) * 1000
        logger.exception(
            "[TRACE][AI][ERROR][%s] DeepSeek stream failed | elapsed=%.0fms | %s",
            trace,
            elapsed_ms,
            exc,
        )
        raise
