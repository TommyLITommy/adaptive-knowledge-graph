# WebSocket 通信协议

## 消息格式

### 客户端 → 服务端

#### 1. 拆解请求
```json
{
  "type": "decompose",
  "payload": {
    "nodeId": "node_1234567890",
    "concept": "快速排序",
    "currentDepth": 1,
    "masteredNodes": ["node_xxx", "node_yyy"],
    "conversationHistory": [
      {"role": "user", "content": "什么是基准值？"},
      {"role": "assistant", "content": "基准值是..."}
    ]
  }
}
```

#### 2. 节点内追问
```json
{
  "type": "chat",
  "payload": {
    "nodeId": "node_1234567890",
    "question": "这个例子中的 X 是什么？",
    "context": [
      {"role": "user", "content": "..."},
      {"role": "assistant", "content": "..."}
    ]
  }
}
```

#### 3. 心跳
```json
{
  "type": "ping"
}
```

### 服务端 → 客户端

#### 1. 拆解思考中（流式）
```json
{
  "type": "decompose_thinking",
  "parentId": "node_1234567890",
  "status": "analyzing",
  "reasoning": "正在分析概念'快速排序'的认知结构..."
}
```

#### 2. 拆解结果（最终）
```json
{
  "type": "decompose_result",
  "parentId": "node_1234567890",
  "subNodes": [
    {
      "title": "分治思想",
      "explanation": "把大问题拆成小问题解决",
      "difficulty": 1,
      "isOptional": false
    }
  ],
  "reasoning": "基于认知科学原理拆解",
  "isAtomic": false
}
```

#### 3. 对话流式响应
```json
{
  "type": "chat_stream",
  "nodeId": "node_1234567890",
  "token": "关"
}
```

#### 4. 对话完成
```json
{
  "type": "chat_complete",
  "nodeId": "node_1234567890",
  "fullResponse": "关于这个问题...",
  "suggestedNodes": ["node_zzz"]
}
```

#### 5. 错误
```json
{
  "type": "error",
  "code": "CYCLE_DETECTED",
  "message": "检测到循环依赖",
  "nodeId": "node_1234567890"
}
```

#### 6. 心跳响应
```json
{
  "type": "pong",
  "timestamp": 1700000000
}
```

## 通信时序

```
用户点击"太难了"          前端发送 decompose
     │                        │
     ▼                        ▼
┌─────────┐              ┌──────────┐
│ 节点A   │─────────────▶│  WebSocket │
│ (深度2) │              │  Server    │
└─────────┘              └────┬─────┘
                              │
                    ┌─────────┼───────────┐
                    ▼         ▼           ▼
              [循环检测]  [深度检查]   [调用AI]
                    │         │           │
                    ▼         ▼           ▼
              发送thinking ──▶ 流式返回 ──▶ 发送result
                    │         │           │
                    ▼         ▼           ▼
              前端显示"AI思考中..."    前端渲染子节点
```
