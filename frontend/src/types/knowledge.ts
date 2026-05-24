export type MasteryStatus = 'unknown' | 'learning' | 'mastered' | 'atomic';
export type Difficulty = 1 | 2 | 3;
export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error';
export type ToastType = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

export interface KnowledgeNode {
  id: string;
  title: string;
  explanation: string;
  difficulty: Difficulty;
  status: MasteryStatus;
  depth: number;
  parentId: string | null;
  prerequisites: string[];
  createdAt: number;
  position: { x: number; y: number };
  isDecomposing?: boolean;
  isChatting?: boolean;
  reasoning?: string;
  error?: string;
  chatHistory?: ChatMessage[];
}

export interface KnowledgeEdge {
  id: string;
  source: string;
  target: string;
  type: 'prerequisite' | 'derived';
}

export interface DecomposeRequest {
  nodeId: string;
  concept: string;
  currentDepth: number;
  masteredNodes: string[];
  conversationHistory: ChatMessage[];
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  nodeId?: string;
}

export interface SubNode {
  title: string;
  explanation: string;
  difficulty: Difficulty;
  isOptional?: boolean;
  is_optional?: boolean;
}

export interface DecomposeThinkingMessage {
  type: 'decompose_thinking';
  parentId: string;
  status?: string;
  reasoning?: string;
}

export interface DecomposeResultMessage {
  type: 'decompose_result';
  parentId: string;
  subNodes?: SubNode[];
  sub_nodes?: SubNode[];
  reasoning?: string;
  isAtomic?: boolean;
  is_atomic?: boolean;
  detectedCycles?: string[];
  detected_cycles?: string[];
}

export interface ChatStreamMessage {
  type: 'chat_stream';
  nodeId: string;
  token: string;
}

export interface ChatCompleteMessage {
  type: 'chat_complete';
  nodeId: string;
  fullResponse?: string;
}

export interface ErrorMessage {
  type: 'error';
  code?: string;
  message: string;
  nodeId?: string;
}

export type ServerMessage =
  | DecomposeThinkingMessage
  | DecomposeResultMessage
  | ChatStreamMessage
  | ChatCompleteMessage
  | ErrorMessage
  | { type: 'pong'; timestamp?: number };
