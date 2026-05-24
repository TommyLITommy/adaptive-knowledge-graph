import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  ChatMessage,
  ConnectionStatus,
  DecomposeRequest,
  Difficulty,
  KnowledgeEdge,
  KnowledgeNode,
  ServerMessage,
  SubNode,
  ToastItem,
  ToastType,
} from '../types/knowledge';
import { getDescendantIds, getRootIdForNode, getRootNodes } from '../utils/graphHelpers';

function getWebSocketUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  // 开发环境直连后端，避免 Vite WS 代理不稳定
  return `${protocol}//${window.location.hostname}:8000/ws/knowledge`;
}

const MAX_DEPTH = 5;
const DECOMPOSE_TIMEOUT_MS = 120_000;
const RECONNECT_DELAY_MIN = 1800;
const RECONNECT_DELAY_MAX = 15000;
const MAX_TOASTS = 4;

interface KnowledgeState {
  nodes: KnowledgeNode[];
  edges: KnowledgeEdge[];
  selectedNodeId: string | null;
  focusRootId: string | null;
  panelOpen: boolean;
  connectionStatus: ConnectionStatus;
  wsConnected: boolean;
  ws: WebSocket | null;
  error: string | null;
  toasts: ToastItem[];

  initWebSocket: () => void;
  closeWebSocket: () => void;
  addToast: (message: string, type?: ToastType) => void;
  dismissToast: (id: string) => void;
  addRootNode: (title: string, explanation?: string) => void;
  decomposeNode: (nodeId: string, reason?: string) => void;
  updateNodeStatus: (nodeId: string, status: KnowledgeNode['status']) => void;
  addDecomposedNodes: (
    parentId: string,
    subNodes: SubNode[],
    reasoning?: string,
    isAtomic?: boolean,
    detectedCycles?: string[],
  ) => void;
  setSelectedNodeId: (id: string | null) => void;
  setFocusRootId: (id: string | null) => void;
  setPanelOpen: (open: boolean) => void;
  askNodeQuestion: (nodeId: string, question: string) => void;
  addChatMessage: (nodeId: string, message: ChatMessage) => void;
  deleteNode: (nodeId: string) => void;
  clearGraph: () => void;
  exportToJSON: () => string;
}

let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let shouldReconnect = true;
let reconnectDelay = RECONNECT_DELAY_MIN;
let connectGeneration = 0;
let hasShownConnectedToast = false;
let lastDisconnectToastAt = 0;
const decomposeTimers = new Map<string, ReturnType<typeof setTimeout>>();

function clearDecomposeTimer(nodeId: string) {
  const timer = decomposeTimers.get(nodeId);
  if (timer) {
    clearTimeout(timer);
    decomposeTimers.delete(nodeId);
  }
}

function clearAllDecomposeTimers() {
  decomposeTimers.forEach(timer => clearTimeout(timer));
  decomposeTimers.clear();
}

function scheduleDecomposeTimeout(
  nodeId: string,
  get: () => { nodes: KnowledgeNode[]; addToast: (message: string, type?: ToastType) => void },
  set: (fn: (state: { nodes: KnowledgeNode[] }) => { nodes: KnowledgeNode[] }) => void,
) {
  clearDecomposeTimer(nodeId);
  decomposeTimers.set(nodeId, setTimeout(() => {
    const node = get().nodes.find(n => n.id === nodeId);
    if (!node?.isDecomposing) return;
    set(state => ({
      nodes: state.nodes.map(n => n.id === nodeId
        ? { ...n, isDecomposing: false, error: 'AI 拆解超时（超过 2 分钟），请重试' }
        : n),
    }));
    get().addToast('AI 拆解超时，请重试', 'warning');
  }, DECOMPOSE_TIMEOUT_MS));
}

function normalizeSubNode(subNode: SubNode): { title: string; explanation: string; difficulty: Difficulty; isOptional: boolean } {
  return {
    title: subNode.title,
    explanation: subNode.explanation,
    difficulty: clampDifficulty(subNode.difficulty),
    isOptional: Boolean(subNode.isOptional ?? subNode.is_optional),
  };
}

function clampDifficulty(difficulty: Difficulty | number): Difficulty {
  if (difficulty <= 1) return 1;
  if (difficulty >= 3) return 3;
  return 2;
}

function createNodeId(prefix = 'node') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function createToastId() {
  return `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function nodeHasChildren(edges: KnowledgeEdge[], nodeId: string) {
  return edges.some(edge => edge.source === nodeId);
}

function sendWhenOpen(ws: WebSocket | null, payload: unknown) {
  if (ws?.readyState !== WebSocket.OPEN) return false;
  ws.send(JSON.stringify(payload));
  return true;
}

export const useKnowledgeStore = create<KnowledgeState>()(
  persist(
    (set, get) => ({
      nodes: [],
      edges: [],
      selectedNodeId: null,
      focusRootId: null,
      panelOpen: true,
      connectionStatus: 'idle',
      wsConnected: false,
      ws: null,
      error: null,
      toasts: [],

      addToast: (message, type = 'info') => {
        const toast: ToastItem = { id: createToastId(), message, type };
        set(state => ({
          toasts: [toast, ...state.toasts].slice(0, MAX_TOASTS),
        }));
      },

      dismissToast: (id) => {
        set(state => ({ toasts: state.toasts.filter(t => t.id !== id) }));
      },

      initWebSocket: () => {
        const current = get().ws;
        if (current?.readyState === WebSocket.OPEN || current?.readyState === WebSocket.CONNECTING) return;

        shouldReconnect = true;
        const generation = ++connectGeneration;

        if (reconnectTimer) {
          clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }

        set({ connectionStatus: 'connecting', error: null });
        const ws = new WebSocket(getWebSocketUrl());

        ws.onopen = () => {
          if (generation !== connectGeneration) return;
          reconnectDelay = RECONNECT_DELAY_MIN;
          set({ wsConnected: true, connectionStatus: 'connected', error: null, ws });
          if (!hasShownConnectedToast) {
            hasShownConnectedToast = true;
            get().addToast('AI 服务已连接', 'success');
          }
        };

        ws.onclose = () => {
          if (generation !== connectGeneration) return;
          const hadConnected = get().wsConnected;
          clearAllDecomposeTimers();
          set(state => ({
            wsConnected: false,
            connectionStatus: 'disconnected',
            ws: null,
            nodes: state.nodes.map(node => node.isDecomposing || node.isChatting
              ? { ...node, isDecomposing: false, isChatting: false }
              : node),
          }));
          if (!hadConnected && shouldReconnect && Date.now() - lastDisconnectToastAt > 8000) {
            lastDisconnectToastAt = Date.now();
            set({ connectionStatus: 'error', error: '无法连接 AI 服务，请确认后端已在 8000 端口启动' });
            get().addToast('无法连接 AI 服务，请确认后端已在 8000 端口运行', 'error');
          }
          if (shouldReconnect) {
            reconnectTimer = setTimeout(() => get().initWebSocket(), reconnectDelay);
            reconnectDelay = Math.min(Math.round(reconnectDelay * 1.5), RECONNECT_DELAY_MAX);
          }
        };

        ws.onerror = () => {
          if (generation !== connectGeneration) return;
          set({
            wsConnected: false,
            connectionStatus: 'error',
            error: '无法连接 AI 服务，请确认后端已在 8000 端口启动',
          });
        };

        ws.onmessage = (event) => {
          if (generation !== connectGeneration) return;
          try {
            const data = JSON.parse(event.data) as ServerMessage;

            if (data.type === 'decompose_thinking') {
              set(state => ({
                nodes: state.nodes.map(node => node.id === data.parentId
                  ? {
                      ...node,
                      isDecomposing: true,
                      status: node.status === 'unknown' ? 'learning' : node.status,
                      reasoning: data.reasoning ?? node.reasoning ?? '正在分析前置知识点…',
                      error: undefined,
                    }
                  : node),
              }));
              return;
            }

            if (data.type === 'decompose_result') {
              clearDecomposeTimer(data.parentId);
              get().addDecomposedNodes(
                data.parentId,
                data.subNodes ?? data.sub_nodes ?? [],
                data.reasoning,
                data.isAtomic ?? data.is_atomic,
                data.detectedCycles ?? data.detected_cycles,
              );
              return;
            }

            if (data.type === 'chat_stream') {
              set(state => ({
                nodes: state.nodes.map(node => {
                  if (node.id !== data.nodeId) return node;
                  const history = node.chatHistory ?? [];
                  const last = history[history.length - 1];
                  if (last?.role === 'assistant') {
                    return {
                      ...node,
                      isChatting: true,
                      chatHistory: [
                        ...history.slice(0, -1),
                        { ...last, content: `${last.content}${data.token}` },
                      ],
                    };
                  }
                  return {
                    ...node,
                    isChatting: true,
                    chatHistory: [...history, { role: 'assistant', content: data.token, nodeId: data.nodeId }],
                  };
                }),
              }));
              return;
            }

            if (data.type === 'chat_complete') {
              set(state => ({
                nodes: state.nodes.map(node => node.id === data.nodeId
                  ? { ...node, isChatting: false }
                  : node),
              }));
              return;
            }

            if (data.type === 'error') {
              if (data.nodeId) clearDecomposeTimer(data.nodeId);
              get().addToast(data.message, 'error');
              set(state => ({
                error: data.message,
                nodes: state.nodes.map(node => node.id === data.nodeId
                  ? { ...node, isDecomposing: false, isChatting: false, error: data.message }
                  : node.isDecomposing && !data.nodeId
                    ? { ...node, isDecomposing: false }
                    : node),
              }));
            }
          } catch {
            set({ error: '无法解析 AI 服务响应' });
            get().addToast('无法解析 AI 服务响应', 'error');
          }
        };

        set({ ws });
      },

      closeWebSocket: () => {
        connectGeneration += 1;
        shouldReconnect = false;
        reconnectDelay = RECONNECT_DELAY_MIN;
        hasShownConnectedToast = false;
        if (reconnectTimer) {
          clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        const socket = get().ws;
        if (socket && socket.readyState !== WebSocket.CLOSED) {
          socket.close();
        }
        set({ ws: null, wsConnected: false, connectionStatus: 'disconnected' });
      },

      addRootNode: (title, explanation = '正在分析该概念的前置知识…') => {
        const id = createNodeId();
        const newNode: KnowledgeNode = {
          id,
          title,
          explanation,
          difficulty: 2,
          status: 'learning',
          depth: 0,
          parentId: null,
          prerequisites: [],
          createdAt: Date.now(),
          position: { x: 0, y: 0 },
          // 由 decomposeNode 在成功发出 WS 请求后再置为 true，避免与 decomposeNode 的防重入判断冲突
          isDecomposing: false,
        };

        set(state => ({
          nodes: [...state.nodes, newNode],
          selectedNodeId: id,
          focusRootId: id,
          panelOpen: true,
        }));
        get().addToast(`开始学习「${title}」`, 'info');
        get().decomposeNode(id, 'root');
      },

      decomposeNode: (nodeId, reason = 'too_hard') => {
        const state = get();
        const node = state.nodes.find(n => n.id === nodeId);
        if (!node || node.isDecomposing || node.status === 'mastered') return;

        if (node.depth >= MAX_DEPTH) {
          const msg = `已达最大拆解深度（${MAX_DEPTH} 层），此处即为知识舒适区边界`;
          set({
            selectedNodeId: nodeId,
            panelOpen: true,
            nodes: state.nodes.map(n => n.id === nodeId ? { ...n, error: msg } : n),
          });
          get().addToast(msg, 'warning');
          return;
        }

        if (nodeHasChildren(state.edges, nodeId)) {
          const msg = '该节点已拆解为子知识点，请点击子节点继续下探';
          set({
            selectedNodeId: nodeId,
            panelOpen: true,
            nodes: state.nodes.map(n => n.id === nodeId ? { ...n, error: msg } : n),
          });
          get().addToast(msg, 'warning');
          return;
        }

        const masteredNodes = state.nodes
          .filter(n => n.status === 'mastered')
          .map(n => n.id);

        const conversationHistory = node.chatHistory ?? [];
        const sent = sendWhenOpen(state.ws, {
          type: 'decompose',
          payload: {
            nodeId,
            concept: node.title,
            currentDepth: node.depth,
            masteredNodes,
            conversationHistory,
            reason,
          } as DecomposeRequest & { reason: string },
        });

        set(current => ({
          error: sent ? null : 'AI 服务未连接，节点已保留在本地',
          selectedNodeId: nodeId,
          panelOpen: true,
          nodes: current.nodes.map(n => n.id === nodeId
            ? {
                ...n,
                isDecomposing: sent,
                status: n.status === 'unknown' ? 'learning' : n.status,
                reasoning: sent ? '正在寻找更基础的前置概念…' : n.reasoning,
                error: sent ? undefined : 'AI 服务暂不可用',
              }
            : n),
        }));

        if (!sent) {
          get().addToast('AI 服务未连接，请确认后端已在 8000 端口运行', 'error');
        } else {
          scheduleDecomposeTimeout(nodeId, get, partial => set(partial));
        }
      },

      addDecomposedNodes: (parentId, subNodes, reasoning, isAtomic = false, detectedCycles = []) => {
        const state = get();
        const parent = state.nodes.find(n => n.id === parentId);
        if (!parent) return;

        if (detectedCycles.length > 0) {
          get().addToast(
            `已过滤循环依赖：${detectedCycles.join('、')}`,
            'warning',
          );
        }

        if (isAtomic || subNodes.length === 0) {
          set(current => ({
            nodes: current.nodes.map(node => node.id === parentId
              ? {
                  ...node,
                  status: 'atomic',
                  isDecomposing: false,
                  reasoning: reasoning ?? node.reasoning,
                  explanation: reasoning ?? node.explanation,
                }
              : node),
          }));
          get().addToast(`「${parent.title}」已到达舒适区边界`, 'success');
          return;
        }

        const existingTitles = new Set(
          state.nodes
            .filter(node => node.parentId === parentId)
            .map(node => node.title.trim().toLowerCase()),
        );

        const createdAt = Date.now();
        const newNodes: KnowledgeNode[] = [];
        const newEdges: KnowledgeEdge[] = [];

        subNodes.map(normalizeSubNode).forEach((sub) => {
          const titleKey = sub.title.trim().toLowerCase();
          if (!sub.title.trim() || existingTitles.has(titleKey)) return;
          existingTitles.add(titleKey);

          const id = createNodeId('sub');
          newNodes.push({
            id,
            title: sub.title,
            explanation: sub.explanation,
            difficulty: sub.difficulty,
            status: sub.isOptional ? 'mastered' : 'unknown',
            depth: parent.depth + 1,
            parentId,
            prerequisites: [parentId],
            createdAt,
            position: { x: 0, y: 0 },
          });
          newEdges.push({
            id: `edge_${parentId}_${id}`,
            source: parentId,
            target: id,
            type: 'prerequisite',
          });
        });

        if (newNodes.length === 0) {
          get().addToast('没有新的子知识点可添加', 'info');
          set(current => ({
            nodes: current.nodes.map(node => node.id === parentId
              ? { ...node, isDecomposing: false, reasoning }
              : node),
          }));
          return;
        }

        set(current => ({
          nodes: current.nodes
            .map(node => node.id === parentId
              ? {
                  ...node,
                  isDecomposing: false,
                  reasoning,
                  status: node.status === 'learning' ? 'unknown' : node.status,
                }
              : node)
            .concat(newNodes),
          edges: [...current.edges, ...newEdges],
          selectedNodeId: newNodes[0]?.id ?? parentId,
          panelOpen: true,
        }));
        get().addToast(`拆解出 ${newNodes.length} 个前置知识点`, 'success');
      },

      updateNodeStatus: (nodeId, status) => {
        const node = get().nodes.find(n => n.id === nodeId);
        set(state => ({
          nodes: state.nodes.map(n => n.id === nodeId
            ? { ...n, status, isDecomposing: false, error: undefined }
            : n),
        }));
        if (status === 'mastered' && node) {
          get().addToast(`已掌握「${node.title}」`, 'success');
        }
      },

      setSelectedNodeId: (id) => {
        set({ selectedNodeId: id, panelOpen: id ? true : get().panelOpen });
        if (id) {
          const rootId = getRootIdForNode(id, get().nodes);
          if (rootId) set({ focusRootId: rootId });
        }
      },

      setFocusRootId: (id) => set({ focusRootId: id }),

      setPanelOpen: (open) => set({ panelOpen: open }),

      askNodeQuestion: (nodeId, question) => {
        const node = get().nodes.find(n => n.id === nodeId);
        if (!node || !question.trim()) return;

        const userMessage: ChatMessage = { role: 'user', content: question.trim(), nodeId };
        set(state => ({
          panelOpen: true,
          nodes: state.nodes.map(n => n.id === nodeId
            ? { ...n, isChatting: true, error: undefined }
            : n),
        }));
        get().addChatMessage(nodeId, userMessage);

        const context = get().nodes.find(n => n.id === nodeId)?.chatHistory ?? [];
        const sent = sendWhenOpen(get().ws, {
          type: 'chat',
          payload: {
            nodeId,
            question: question.trim(),
            context,
            nodeTitle: node.title,
            nodeExplanation: node.explanation,
          },
        });

        if (!sent) {
          set(state => ({
            nodes: state.nodes.map(n => n.id === nodeId
              ? { ...n, isChatting: false }
              : n),
          }));
          get().addChatMessage(nodeId, {
            role: 'assistant',
            content: 'AI 服务未连接，请先启动后端再试。',
            nodeId,
          });
          get().addToast('AI 服务未连接', 'error');
        }
      },

      addChatMessage: (nodeId, message) => {
        set(state => ({
          nodes: state.nodes.map(node => node.id === nodeId
            ? { ...node, chatHistory: [...(node.chatHistory ?? []), message] }
            : node),
        }));
      },

      deleteNode: (nodeId) => {
        const state = get();
        const node = state.nodes.find(n => n.id === nodeId);
        if (!node) return;

        const idsToDelete = getDescendantIds(nodeId, state.edges);
        const childCount = idsToDelete.size - 1;

        const confirmMessage = childCount > 0
          ? `删除「${node.title}」及其 ${childCount} 个子知识点？此操作不可撤销。`
          : `删除知识点「${node.title}」？此操作不可撤销。`;
        if (!window.confirm(confirmMessage)) return;

        clearDecomposeTimer(nodeId);

        const remainingNodes = state.nodes.filter(n => !idsToDelete.has(n.id));
        const remainingEdges = state.edges.filter(
          e => !idsToDelete.has(e.source) && !idsToDelete.has(e.target),
        );

        let selectedNodeId = state.selectedNodeId;
        if (selectedNodeId && idsToDelete.has(selectedNodeId)) {
          selectedNodeId = node.parentId && !idsToDelete.has(node.parentId)
            ? node.parentId
            : remainingNodes[0]?.id ?? null;
        }

        let focusRootId = state.focusRootId;
        if (focusRootId && idsToDelete.has(focusRootId)) {
          focusRootId = getRootNodes(remainingNodes)[0]?.id ?? null;
        }

        set({
          nodes: remainingNodes,
          edges: remainingEdges,
          selectedNodeId,
          focusRootId,
          panelOpen: selectedNodeId ? state.panelOpen : false,
        });
        get().addToast(`已删除「${node.title}」${childCount > 0 ? `及 ${childCount} 个子节点` : ''}`, 'info');
      },

      clearGraph: () => {
        set({ nodes: [], edges: [], selectedNodeId: null, focusRootId: null, error: null });
        get().addToast('画布已清空', 'info');
      },

      exportToJSON: () => {
        const state = get();
        return JSON.stringify({
          nodes: state.nodes,
          edges: state.edges,
          exportedAt: new Date().toISOString(),
        }, null, 2);
      },
    }),
    {
      name: 'knowledge-graph-storage',
      partialize: (state) => ({
        nodes: state.nodes,
        edges: state.edges,
        selectedNodeId: state.selectedNodeId,
        focusRootId: state.focusRootId,
        panelOpen: state.panelOpen,
      }),
    },
  ),
);
