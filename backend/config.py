import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

DEEPSEEK_API_KEY = os.getenv("DEEPSEEK_API_KEY", "").strip()
DEEPSEEK_BASE_URL = os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com").rstrip("/")
DEEPSEEK_MODEL = os.getenv("DEEPSEEK_MODEL", "deepseek-chat")

def log_config_status() -> None:
    """在 setup_logging() 之后调用，打印 AI 配置状态。"""
    import logging
    from utils.log_helpers import mask_secret

    log = logging.getLogger("knowledge_graph.config")
    if DEEPSEEK_API_KEY:
        log.info(
            "DeepSeek 已配置 | model=%s | base=%s | key=%s",
            DEEPSEEK_MODEL,
            DEEPSEEK_BASE_URL,
            mask_secret(DEEPSEEK_API_KEY),
        )
    else:
        log.warning("DeepSeek 未配置 DEEPSEEK_API_KEY，拆解/对话将使用本地 mock，不会请求 AI 接口")
