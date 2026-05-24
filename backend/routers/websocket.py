import json
import logging
import uuid

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from models.schemas import ChatRequest, DecomposeRequest
from services.runtime import ai_decomposer, context_manager, cycle_detector
from utils.log_helpers import format_payload, log_section, preview_text

router = APIRouter()
logger = logging.getLogger("knowledge_graph.ws")


class ConnectionManager:
    def __init__(self):
        self.active_connections: dict[str, WebSocket] = {}

    async def connect(self, websocket: WebSocket, client_id: str):
        await websocket.accept()
        self.active_connections[client_id] = websocket

    def disconnect(self, client_id: str):
        self.active_connections.pop(client_id, None)

    async def send_json(self, client_id: str, data: dict):
        websocket = self.active_connections.get(client_id)
        msg_type = data.get("type", "?")
        should_log_payload = msg_type != "chat_stream"
        if websocket:
            if should_log_payload:
                logger.info(
                    "[TRACE][WS][SEND] client=%s type=%s trace_id=%s payload=%s",
                    client_id,
                    msg_type,
                    data.get("traceId", "-"),
                    format_payload(data),
                )
            await websocket.send_json(data)
        else:
            if should_log_payload:
                logger.warning(
                    "[TRACE][WS][DROP] client=%s disconnected before send type=%s trace_id=%s payload=%s",
                    client_id,
                    msg_type,
                    data.get("traceId", "-"),
                    format_payload(data),
                )


manager = ConnectionManager()


def _trace_id() -> str:
    return uuid.uuid4().hex[:12]


async def send_error(
    client_id: str,
    code: str,
    message: str,
    node_id: str | None = None,
    *,
    trace_id: str = "",
):
    payload = {
        "type": "error",
        "code": code,
        "message": message,
        "nodeId": node_id,
        "traceId": trace_id,
    }
    await manager.send_json(client_id, payload)


def _log_frontend_message(client_id: str, msg_type: str, payload: dict, trace_id: str) -> None:
    log_section(logger, f"[TRACE][WS][RECV][{trace_id}] received frontend websocket message | type={msg_type}")
    logger.info("client_id=%s", client_id)
    logger.info("payload=%s", format_payload(payload))


def _log_chat_history(context: list) -> None:
    if not context:
        logger.info("对话历史: （无）")
        return
    logger.info("对话历史共 %s 条:", len(context))
    for index, item in enumerate(context[-6:], start=1):
        if hasattr(item, "role"):
            role, content = item.role, item.content
        else:
            role, content = item.get("role", "?"), item.get("content", "")
        logger.info("  [%s] %s: %s", index, role, preview_text(content, 200))


@router.websocket("/ws/knowledge")
async def knowledge_websocket(websocket: WebSocket):
    client_id = f"client_{id(websocket)}"
    await manager.connect(websocket, client_id)
    logger.info("[TRACE][WS][CONNECT] client=%s websocket accepted", client_id)

    try:
        while True:
            try:
                raw_message = await websocket.receive_text()
                message = json.loads(raw_message)
            except json.JSONDecodeError:
                await send_error(client_id, "INVALID_JSON", "Message must be valid JSON.", trace_id=_trace_id())
                continue

            msg_type = message.get("type")
            payload = message.get("payload", {})
            if not isinstance(payload, dict):
                trace_id = _trace_id()
                logger.warning(
                    "[TRACE][WS][VALIDATION][%s] payload must be an object | client=%s type=%s payload=%s",
                    trace_id,
                    client_id,
                    msg_type,
                    format_payload(payload),
                )
                await send_error(client_id, "INVALID_REQUEST", "payload must be an object.", trace_id=trace_id)
                continue

            trace_id = str(payload.get("traceId") or _trace_id())

            if msg_type == "decompose":
                _log_frontend_message(client_id, msg_type, payload, trace_id)
                await handle_decompose(client_id, payload, trace_id=trace_id)
            elif msg_type == "chat":
                _log_frontend_message(client_id, msg_type, payload, trace_id)
                await handle_chat(client_id, payload, trace_id=trace_id)
            elif msg_type == "ping":
                logger.debug("[TRACE][WS][PING][%s] client=%s", trace_id, client_id)
                await manager.send_json(
                    client_id,
                    {"type": "pong", "timestamp": int(__import__("time").time()), "traceId": trace_id},
                )
            else:
                logger.warning(
                    "[TRACE][WS][UNKNOWN][%s] client=%s type=%s payload=%s",
                    trace_id,
                    client_id,
                    msg_type,
                    format_payload(payload),
                )
                await send_error(
                    client_id,
                    "UNKNOWN_MESSAGE",
                    f"Unsupported message type: {msg_type}",
                    trace_id=trace_id,
                )
    except WebSocketDisconnect:
        logger.info("[TRACE][WS][DISCONNECT] client=%s websocket closed", client_id)
        manager.disconnect(client_id)


async def handle_decompose(client_id: str, payload: dict, *, trace_id: str):
    try:
        request = DecomposeRequest.model_validate(payload)
    except Exception as exc:
        logger.error("[TRACE][WS][VALIDATION][%s] decompose request failed: %s | payload=%s", trace_id, exc, format_payload(payload))
        await send_error(client_id, "INVALID_REQUEST", str(exc), trace_id=trace_id)
        return

    concept = request.concept.strip()
    node_id = request.node_id

    logger.info(
        "[TRACE][WS][DECOMPOSE][%s] concept=%s | node_id=%s | depth=%s | mastered=%s | history_len=%s",
        trace_id,
        concept,
        node_id,
        request.current_depth,
        len(request.mastered_nodes),
        len(request.conversation_history),
    )
    _log_chat_history(request.conversation_history)

    ai_mode = "deepseek" if ai_decomposer.uses_deepseek() else "mock"
    logger.info("[TRACE][AI][ROUTE][%s] decompose provider=%s", trace_id, ai_mode)

    try:
        cycle_detector.register_node(node_id, concept)

        await manager.send_json(client_id, {
            "type": "decompose_thinking",
            "parentId": node_id,
            "status": "analyzing",
            "reasoning": f"正在分析「{concept}」…",
            "traceId": trace_id,
        })

        compressed_context = context_manager.compress(request.mastered_nodes, request.conversation_history)
        got_result = False

        async for chunk in ai_decomposer.decompose_stream(
            concept=concept,
            depth=request.current_depth,
            mastered_nodes=request.mastered_nodes,
            context=compressed_context,
            trace_id=trace_id,
        ):
            if chunk["type"] == "reasoning":
                await manager.send_json(client_id, {
                    "type": "decompose_thinking",
                    "parentId": node_id,
                    "reasoning": chunk["content"],
                    "traceId": trace_id,
                })
                continue

            accepted_sub_nodes = []
            detected_cycles: list[str] = []
            registered_children: list[tuple[str, str]] = []

            for index, sub_node in enumerate(chunk["sub_nodes"]):
                title = sub_node["title"]
                if cycle_detector.would_create_cycle(node_id, title):
                    detected_cycles.append(title)
                    continue
                accepted_sub_nodes.append(sub_node)
                registered_children.append((f"{node_id}:{index}:{title}", title))

            cycle_detector.register_children(node_id, registered_children)
            is_atomic = chunk.get("is_atomic", len(accepted_sub_nodes) == 0)
            await manager.send_json(client_id, {
                "type": "decompose_result",
                "parentId": node_id,
                "subNodes": accepted_sub_nodes,
                "reasoning": chunk["reasoning"],
                "detectedCycles": detected_cycles,
                "isAtomic": is_atomic,
                "traceId": trace_id,
            })
            got_result = True
            logger.info(
                "[TRACE][WS][DECOMPOSE][%s] complete | client=%s | node=%s | sub_nodes=%s | is_atomic=%s | provider=%s",
                trace_id,
                client_id,
                node_id,
                len(accepted_sub_nodes),
                is_atomic,
                ai_mode,
            )

        if not got_result:
            logger.error("[TRACE][WS][DECOMPOSE][%s] no result returned client=%s node=%s", trace_id, client_id, node_id)
            await send_error(client_id, "DECOMPOSE_FAILED", "拆解未返回结果，请重试", node_id, trace_id=trace_id)
    except Exception as exc:
        logger.exception("[TRACE][WS][DECOMPOSE][%s] exception client=%s node=%s", trace_id, client_id, node_id)
        await send_error(client_id, "DECOMPOSE_FAILED", f"拆解失败：{exc}", node_id, trace_id=trace_id)


async def handle_chat(client_id: str, payload: dict, *, trace_id: str):
    try:
        request = ChatRequest.model_validate(payload)
    except Exception as exc:
        logger.error("[TRACE][WS][VALIDATION][%s] chat request failed: %s | payload=%s", trace_id, exc, format_payload(payload))
        await send_error(client_id, "INVALID_REQUEST", str(exc), trace_id=trace_id)
        return

    node_id = request.node_id

    log_section(logger, f"[TRACE][WS][RECV][{trace_id}] received frontend chat question")
    logger.info("client_id=%s | node_id=%s", client_id, node_id)
    logger.info("[前端问题] %s", request.question)
    logger.info("[节点标题] %s", request.node_title or "（未提供）")
    logger.info("[节点说明] %s", preview_text(request.node_explanation or "（未提供）", 300))
    _log_chat_history(request.context)

    ai_mode = "deepseek" if ai_decomposer.uses_deepseek() else "mock"
    logger.info("[TRACE][AI][ROUTE][%s] chat provider=%s", trace_id, ai_mode)

    try:
        token_count = 0
        async for token in ai_decomposer.chat_stream(
            node_id,
            request.question,
            request.context,
            node_title=request.node_title or "",
            node_explanation=request.node_explanation or "",
            trace_id=trace_id,
        ):
            token_count += 1
            await manager.send_json(client_id, {
                "type": "chat_stream",
                "nodeId": node_id,
                "token": token,
                "traceId": trace_id,
            })

        await manager.send_json(client_id, {
            "type": "chat_complete",
            "nodeId": node_id,
            "traceId": trace_id,
        })
        logger.info(
            "[TRACE][WS][CHAT][%s] complete | client=%s | node=%s | stream_chunks=%s | provider=%s",
            trace_id,
            client_id,
            node_id,
            token_count,
            ai_mode,
        )
    except Exception as exc:
        logger.exception("[TRACE][WS][CHAT][%s] exception client=%s node=%s", trace_id, client_id, node_id)
        await send_error(client_id, "CHAT_FAILED", f"对话失败：{exc}", node_id, trace_id=trace_id)
