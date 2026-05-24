# 自适应知识图谱学习系统

基于"无限画板 + 大语言模型"的知识解答系统。核心机制：用户输入任意概念或题目，AI 通过递归对话拆解知识点，逐级向下分解，直到抵达用户当前认知舒适区，全程可视化并可回溯。

## 系统架构

```
┌─────────────────────────────────────────────────────────┐
│                    前端 (React 18+)                      │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐ │
│  │ React Flow  │  │  Zustand    │  │  Markdown渲染   │ │
│  │ 画布引擎    │  │  状态管理   │  │  节点内容展示   │ │
│  └─────────────┘  └─────────────┘  └─────────────────┘ │
│                         │                               │
│              WebSocket (实时AI流式响应)                  │
└─────────────────────────┼───────────────────────────────┘
                          │
┌─────────────────────────┼───────────────────────────────┐
│                    后端 (FastAPI)                        │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐ │
│  │  REST API   │  │  WebSocket  │  │  DeepSeek/Kimi  │ │
│  │  图谱CRUD   │  │  流式对话   │  │  API代理/编排   │ │
│  └─────────────┘  └─────────────┘  └─────────────────┘ │
│                         │                               │
│              循环依赖检测 + 上下文压缩引擎                │
└─────────────────────────────────────────────────────────┘
```

## 快速开始

### 后端启动

```bash
cd backend
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# 编辑 .env 填入你的 DeepSeek API Key
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

### 前端启动

```bash
cd frontend
npm install
npm run dev
```

## 核心功能

1. **输入与渲染**：用户输入文本，系统在无限画板上生成根节点
2. **递归拆解**：点击节点选择"懂了"/"太难了"，AI 自动拆解为更基础的前置知识点
3. **可视化**：树状布局自动排列，支持平移、缩放、拖拽
4. **AI 上下文增强**：传入已掌握节点列表，跳过或标记为可选

## 技术栈

- **前端**：React 18 + React Flow + TailwindCSS + Zustand + Framer Motion
- **后端**：Python FastAPI + WebSocket
- **AI API**：DeepSeek API / Kimi API
- **存储**：IndexedDB（前端）+ Redis（后端缓存）

## 项目结构

```
adaptive-knowledge-graph/
├── frontend/          # React 前端
│   ├── src/
│   │   ├── components/  # React 组件
│   │   ├── store/       # Zustand 状态管理
│   │   ├── types/       # TypeScript 类型定义
│   │   └── utils/       # 工具函数
│   └── package.json
├── backend/           # FastAPI 后端
│   ├── routers/       # API 路由
│   ├── services/      # 业务逻辑
│   ├── models/        # 数据模型
│   ├── prompts/       # AI Prompt 模板
│   └── requirements.txt
└── README.md
```
