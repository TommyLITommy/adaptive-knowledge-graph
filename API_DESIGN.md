# API 设计文档

## REST API

### POST /api/v1/knowledge/decompose
拆解概念为子知识点

**Request:**
```json
{
  "node_id": "node_123",
  "concept": "快速排序",
  "current_depth": 1,
  "mastered_nodes": [],
  "conversation_history": []
}
```

**Response:**
```json
{
  "parent_id": "node_123",
  "sub_nodes": [
    {
      "title": "分治思想",
      "explanation": "把大问题拆成小问题解决",
      "difficulty": 1,
      "is_optional": false
    }
  ],
  "reasoning": "基于认知科学原理拆解",
  "detected_cycles": []
}
```

### GET /api/v1/knowledge/node/{node_id}/path
获取节点路径

**Response:**
```json
{
  "path": ["算法", "排序算法", "快速排序"]
}
```

### POST /api/v1/knowledge/export
导出图谱

## WebSocket API

- `ws://localhost:8000/ws/knowledge`
- 支持消息类型：`decompose`, `chat`, `ping`
- 支持流式响应

## 状态码

| 状态码 | 说明 |
|--------|------|
| CYCLE_DETECTED | 检测到循环依赖 |
| MAX_DEPTH | 达到最大拆解深度 |
| AI_TIMEOUT | AI 响应超时 |
| INVALID_CONCEPT | 无效概念 |
