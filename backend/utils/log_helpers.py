import json
import logging
from typing import Any

BANNER = "=" * 72


def get_logger(name: str) -> logging.Logger:
    return logging.getLogger(name)


def log_section(logger: logging.Logger, title: str) -> None:
    logger.info(BANNER)
    logger.info(title)
    logger.info(BANNER)


def preview_text(text: str, limit: int = 500) -> str:
    compact = " ".join(str(text).split())
    if len(compact) <= limit:
        return compact
    return f"{compact[:limit]}…"


def format_payload(payload: Any, limit: int = 1500) -> str:
    try:
        text = json.dumps(payload, ensure_ascii=False, default=str)
    except TypeError:
        text = str(payload)
    return preview_text(text, limit)


def mask_secret(value: str, visible_start: int = 6, visible_end: int = 4) -> str:
    if not value:
        return "(未配置)"
    if len(value) <= visible_start + visible_end:
        return "*" * len(value)
    return f"{value[:visible_start]}...{value[-visible_end:]}"
