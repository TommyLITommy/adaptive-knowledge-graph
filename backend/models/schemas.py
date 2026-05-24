from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class MasteryStatus(str, Enum):
    UNKNOWN = "unknown"
    LEARNING = "learning"
    MASTERED = "mastered"
    ATOMIC = "atomic"


class Difficulty(int, Enum):
    EASY = 1
    MEDIUM = 2
    HARD = 3


class ApiModel(BaseModel):
    model_config = ConfigDict(populate_by_name=True)


class ChatMessage(ApiModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=2000)
    node_id: str | None = Field(default=None, alias="nodeId")


class DecomposeRequest(ApiModel):
    node_id: str = Field(..., min_length=1, alias="nodeId")
    concept: str = Field(..., min_length=1, max_length=120)
    current_depth: int = Field(..., ge=0, le=5, alias="currentDepth")
    mastered_nodes: list[str] = Field(default_factory=list, alias="masteredNodes")
    conversation_history: list[ChatMessage] = Field(default_factory=list, alias="conversationHistory")
    reason: str | None = Field(default=None, max_length=80)


class ChatRequest(ApiModel):
    node_id: str = Field(..., min_length=1, alias="nodeId")
    question: str = Field(..., min_length=1, max_length=1000)
    context: list[ChatMessage] = Field(default_factory=list)
    node_title: str = Field(default="", max_length=120, alias="nodeTitle")
    node_explanation: str = Field(default="", max_length=2000, alias="nodeExplanation")


class SubNode(ApiModel):
    title: str = Field(..., min_length=1, max_length=50)
    explanation: str = Field(..., min_length=1, max_length=300)
    difficulty: Difficulty = Field(...)
    is_optional: bool = Field(default=False, alias="isOptional")


class DecomposeResponse(ApiModel):
    parent_id: str = Field(..., alias="parentId")
    sub_nodes: list[SubNode] = Field(default_factory=list, alias="subNodes")
    reasoning: str
    detected_cycles: list[str] = Field(default_factory=list, alias="detectedCycles")
    is_atomic: bool = Field(default=False, alias="isAtomic")


class GraphExport(ApiModel):
    nodes: list[dict[str, Any]]
    edges: list[dict[str, Any]]
    metadata: dict[str, Any] = Field(default_factory=dict)


class ErrorMessage(ApiModel):
    type: Literal["error"] = "error"
    code: str
    message: str
    node_id: str | None = Field(default=None, alias="nodeId")
