import config  # noqa: F401 — 加载 backend/.env
from config import log_config_status
from logging_config import setup_logging

setup_logging()
log_config_status()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routers import knowledge, websocket
from services.runtime import ai_decomposer

app = FastAPI(
    title="Adaptive Knowledge Graph API",
    description="AI-powered concept decomposition service for guided concept learning.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(knowledge.router)
app.include_router(websocket.router)


@app.get("/health")
async def health_check():
    return {
        "status": "ok",
        "service": "knowledge-graph-api",
        "ai_provider": "deepseek" if ai_decomposer.uses_deepseek() else "mock",
    }


if __name__ == "__main__":
    import logging

    import uvicorn

    from utils.log_helpers import log_section

    logger = logging.getLogger("knowledge_graph")
    provider = "deepseek（会请求真实 API）" if ai_decomposer.uses_deepseek() else "mock（不会请求 API）"
    log_section(logger, f"知识图谱后端启动 | http://0.0.0.0:8000 | AI={provider}")
    uvicorn.run(app, host="0.0.0.0", port=8000, log_level="info")
