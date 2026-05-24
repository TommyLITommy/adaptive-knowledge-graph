import asyncio
import json
import logging
from dataclasses import dataclass
from typing import Any, AsyncGenerator

from models.schemas import ChatMessage, SubNode
from services import deepseek_client
from utils.log_helpers import log_section

logger = logging.getLogger("knowledge_graph.ai")

TEXT = {
    "definition": "基础定义",
    "operation": "核心操作",
    "application": "进阶应用",
    "definition_exp": "先把概念的边界、对象和基本语义说清楚。",
    "operation_exp": "理解这个概念在实际问题中如何被使用。",
    "application_exp": "把概念放到更复杂的场景中进行迁移。",
}

MOCK_DECOMPOSE_DB: dict[str, list[dict]] = {
    "default": [
        {"title": TEXT["definition"], "explanation": TEXT["definition_exp"], "difficulty": 1, "isOptional": False},
        {"title": TEXT["operation"], "explanation": TEXT["operation_exp"], "difficulty": 2, "isOptional": False},
        {"title": TEXT["application"], "explanation": TEXT["application_exp"], "difficulty": 3, "isOptional": False},
    ],
    "sort": [
        {"title": "比较操作", "explanation": "判断两个元素的大小关系。", "difficulty": 1, "isOptional": False},
        {"title": "交换与移动", "explanation": "把元素放到更接近目标顺序的位置。", "difficulty": 1, "isOptional": False},
        {"title": "时间复杂度", "explanation": "用增长趋势衡量算法效率。", "difficulty": 2, "isOptional": False},
        {"title": "稳定性分析", "explanation": "分析相等元素的相对顺序是否保持。", "difficulty": 3, "isOptional": False},
    ],
    "recursion": [
        {"title": "基准条件", "explanation": "递归终止的边界判断。", "difficulty": 1, "isOptional": False},
        {"title": "调用栈", "explanation": "函数嵌套执行时的内存结构。", "difficulty": 2, "isOptional": False},
        {"title": "自我相似性", "explanation": "大问题与小问题具有相同结构。", "difficulty": 2, "isOptional": False},
        {"title": "尾递归优化", "explanation": "特定递归形式下的栈空间复用。", "difficulty": 3, "isOptional": True},
    ],
    "bluetooth": [
        {"title": "射频通信", "explanation": "2.4GHz 频段无线信号的发射与接收。", "difficulty": 1, "isOptional": False},
        {"title": "协议分层", "explanation": "HCI、L2CAP、ATT、GAP 等层次的职责划分。", "difficulty": 2, "isOptional": False},
        {"title": "配对与加密", "explanation": "设备身份验证和数据安全传输机制。", "difficulty": 2, "isOptional": False},
        {"title": "功耗优化", "explanation": "BLE 广播间隔、连接参数与休眠策略。", "difficulty": 3, "isOptional": False},
    ],
}

KEYWORD_ALIASES = {
    "sort": ["sort", "sorting", "排序"],
    "recursion": ["recursion", "recursive", "递归"],
    "bluetooth": ["bluetooth", "ble", "蓝牙"],
}


@dataclass
class DecomposeResult:
    sub_nodes: list[SubNode]
    reasoning: str
    is_atomic: bool = False


def _match_topic(concept: str) -> str:
    lowered = concept.lower()
    for topic, aliases in KEYWORD_ALIASES.items():
        if any(alias in lowered for alias in aliases):
            return topic
    return "default"


def _mock_data(concept: str, depth: int, mastered_nodes: list[str]) -> list[dict]:
    topic = _match_topic(concept)
    data = MOCK_DECOMPOSE_DB[topic]
    limit = max(2, 4 - depth)

    adjusted: list[dict] = []
    for item in data[:limit]:
        difficulty = max(1, min(3, int(item["difficulty"]) - depth // 2))
        adjusted.append({
            **item,
            "difficulty": difficulty,
            "isOptional": bool(item.get("isOptional")) or depth > 2 and difficulty >= 3 or item["title"] in mastered_nodes,
        })

    return adjusted


def _format_history(messages: list[ChatMessage] | list[dict]) -> str:
    if not messages:
        return "（无）"
    lines: list[str] = []
    for item in messages[-8:]:
        if isinstance(item, ChatMessage):
            role, content = item.role, item.content
        else:
            role, content = item.get("role", "user"), item.get("content", "")
        label = "用户" if role == "user" else "导师"
        lines.append(f"{label}：{content}")
    return "\n".join(lines)


def _normalize_sub_nodes(raw_nodes: list[dict]) -> list[dict]:
    normalized: list[dict] = []
    for item in raw_nodes:
        difficulty = int(item.get("difficulty", 2))
        difficulty = max(1, min(3, difficulty))
        normalized.append({
            "title": str(item.get("title", "")).strip()[:50],
            "explanation": str(item.get("explanation", "")).strip()[:300],
            "difficulty": difficulty,
            "isOptional": bool(item.get("is_optional", item.get("isOptional", False))),
        })
    return [node for node in normalized if node["title"] and node["explanation"]]


class AIDecomposer:
    def uses_deepseek(self) -> bool:
        return deepseek_client.is_configured()

    async def _decompose_with_deepseek(
        self,
        concept: str,
        depth: int,
        mastered_nodes: list[str],
        context: str,
        trace_id: str = "",
    ) -> DecomposeResult:
        logger.info(
            "[TRACE][AI][DECOMPOSE][%s] prepare DeepSeek request | concept=%s depth=%s mastered=%s",
            trace_id or "-",
            concept,
            depth,
            len(mastered_nodes),
        )
        template = deepseek_client.load_prompt("decompose")
        prompt = deepseek_client.render_prompt(
            template,
            concept=concept,
            depth=str(depth),
            mastered_nodes=", ".join(mastered_nodes) if mastered_nodes else "（无）",
            conversation_history=context or "（无）",
        )
        raw = await deepseek_client.chat_completion_text(
            [
                {"role": "system", "content": "你只输出 JSON，不要输出其他说明文字。"},
                {"role": "user", "content": prompt},
            ],
            temperature=0.4,
            purpose=f"decompose:{concept}",
            trace_id=trace_id,
        )
        parsed = deepseek_client.extract_json_object(raw)
        sub_nodes = [SubNode.model_validate(item) for item in _normalize_sub_nodes(parsed.get("sub_nodes", []))]
        reasoning = str(parsed.get("reasoning", f"已将「{concept}」拆解为 {len(sub_nodes)} 个前置概念。"))
        is_atomic = bool(parsed.get("is_atomic", False)) or len(sub_nodes) == 0
        logger.info(
            "[TRACE][AI][DECOMPOSE][%s] parsed DeepSeek response | concept=%s sub_nodes=%s is_atomic=%s",
            trace_id or "-",
            concept,
            len(sub_nodes),
            is_atomic,
        )
        return DecomposeResult(sub_nodes=sub_nodes, reasoning=reasoning, is_atomic=is_atomic)

    async def decompose(
        self,
        concept: str,
        depth: int,
        context: str,
        mastered_nodes: list[str] | None = None,
        trace_id: str = "",
    ) -> DecomposeResult:
        mastered = mastered_nodes or []
        if self.uses_deepseek():
            try:
                return await self._decompose_with_deepseek(concept, depth, mastered, context, trace_id=trace_id)
            except Exception as exc:
                log_section(logger, f"[TRACE][AI][FALLBACK][{trace_id or '-'}] DeepSeek 拆解失败，回退 mock | {exc}")

        log_section(logger, f"[TRACE][AI][MOCK][{trace_id or '-'}] 未请求 DeepSeek API，使用本地 mock 拆解 | concept={concept}")
        raw_nodes = _mock_data(concept, depth, mastered)
        sub_nodes = [SubNode.model_validate(item) for item in raw_nodes]
        reasoning = f"已将「{concept}」拆成 {len(sub_nodes)} 个更容易判断掌握程度的前置概念。"
        return DecomposeResult(sub_nodes=sub_nodes, reasoning=reasoning)

    async def decompose_stream(
        self,
        concept: str,
        depth: int,
        mastered_nodes: list[str],
        context: str = "",
        trace_id: str = "",
    ) -> AsyncGenerator[dict, None]:
        if self.uses_deepseek():
            logger.info("[TRACE][AI][DECOMPOSE][%s] start DeepSeek stream wrapper | concept=%s depth=%s", trace_id or "-", concept, depth)
            yield {"type": "reasoning", "content": f"正在使用 DeepSeek 分析「{concept}」…"}
            try:
                result = await self._decompose_with_deepseek(concept, depth, mastered_nodes, context, trace_id=trace_id)
                yield {"type": "reasoning", "content": result.reasoning}
                yield {
                    "type": "result",
                    "sub_nodes": [node.model_dump(by_alias=True) for node in result.sub_nodes],
                    "reasoning": result.reasoning,
                    "is_atomic": result.is_atomic,
                }
                return
            except Exception as exc:
                log_section(logger, f"[TRACE][AI][FALLBACK][{trace_id or '-'}] DeepSeek 拆解失败，回退 mock | {exc}")
                yield {"type": "reasoning", "content": f"DeepSeek 调用失败，已回退本地模拟：{exc}"}

        log_section(logger, f"[TRACE][AI][MOCK][{trace_id or '-'}] 未请求 DeepSeek API，使用本地 mock 拆解 | concept={concept}")
        yield {"type": "reasoning", "content": f"正在分析「{concept}」的认知结构…"}
        await asyncio.sleep(0.15)
        yield {"type": "reasoning", "content": f"当前深度 {depth}，优先寻找更基础的前置知识…"}
        await asyncio.sleep(0.15)

        result = await self.decompose(concept, depth, context, mastered_nodes, trace_id=trace_id)
        yield {
            "type": "result",
            "sub_nodes": [node.model_dump(by_alias=True) for node in result.sub_nodes],
            "reasoning": result.reasoning,
            "is_atomic": result.is_atomic,
        }

    async def _chat_with_deepseek(
        self,
        question: str,
        context: list[ChatMessage] | list[dict],
        node_title: str = "",
        node_explanation: str = "",
        trace_id: str = "",
    ) -> AsyncGenerator[str, None]:
        logger.info(
            "[TRACE][AI][CHAT][%s] prepare DeepSeek request | node=%s question=%s",
            trace_id or "-",
            node_title,
            question[:160],
        )
        template = deepseek_client.load_prompt("chat")
        prompt = deepseek_client.render_prompt(
            template,
            node_title=node_title or "当前知识点",
            node_explanation=node_explanation or "（暂无说明）",
            question=question,
            history=_format_history(context),
        )
        raw = await deepseek_client.chat_completion_text(
            [
                {"role": "system", "content": "你是苏格拉底式导师。只输出 JSON，包含 answer 与 follow_up_question 字段。"},
                {"role": "user", "content": prompt},
            ],
            temperature=0.7,
            purpose=f"chat:{node_title}",
            trace_id=trace_id,
        )
        try:
            parsed = deepseek_client.extract_json_object(raw)
            answer = str(parsed.get("answer", "")).strip()
            follow_up = str(parsed.get("follow_up_question", "")).strip()
            full_text = answer
            if follow_up:
                full_text = f"{answer}\n\n**追问：** {follow_up}"
        except (json.JSONDecodeError, ValueError):
            full_text = raw.strip()

        logger.info("[TRACE][AI][CHAT][%s] DeepSeek reply parsed | node=%s chars=%s", trace_id or "-", node_title, len(full_text))
        for char in full_text:
            yield char
            await asyncio.sleep(0.008)

    async def chat_stream(
        self,
        node_id: str,
        question: str,
        context: list[ChatMessage] | list[dict],
        *,
        node_title: str = "",
        node_explanation: str = "",
        trace_id: str = "",
    ) -> AsyncGenerator[str, None]:
        del node_id

        if self.uses_deepseek():
            try:
                async for token in self._chat_with_deepseek(
                    question, context, node_title, node_explanation, trace_id=trace_id,
                ):
                    yield token
                return
            except Exception as exc:
                log_section(logger, f"[TRACE][AI][FALLBACK][{trace_id or '-'}] DeepSeek 对话失败，回退 mock | {exc}")

        log_section(logger, f"[TRACE][AI][MOCK][{trace_id or '-'}] 未请求 DeepSeek API，使用本地 mock 对话 | question={question[:80]}")
        response = (
            f"你问的是「{question}」。"
            "我们先抓住它的定义，"
            "再找一个具体例子，"
            "最后判断它和父概念的关系。"
        )
        for char in response:
            yield char
            await asyncio.sleep(0.005)
