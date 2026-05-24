import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Loader2,
  PanelRightClose,
  Send,
} from 'lucide-react';
import { MarkdownContent } from './MarkdownContent';
import { useKnowledgeStore } from '../store/knowledgeStore';
import {
  difficultyLabels,
  getNodePath,
  getSubtreeProgress,
  statusLabels,
} from '../utils/graphHelpers';

const text = {
  close: '关闭面板',
  understood: '懂了',
  tooHard: '太难，继续拆解',
  askPlaceholder: '向苏格拉底导师追问…',
  send: '发送',
  explanation: '知识说明',
  reasoning: '拆解思路',
  chat: '苏格拉底对话',
  chatting: '导师思考中…',
  noChat: '还没有对话，在下方输入你的疑问或理解',
  progress: '本主题掌握进度',
  path: '知识路径',
};

export function NodeDetailPanel() {
  const {
    nodes,
    edges,
    selectedNodeId,
    setSelectedNodeId,
    setPanelOpen,
    updateNodeStatus,
    decomposeNode,
    askNodeQuestion,
  } = useKnowledgeStore();

  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement>(null);

  const node = nodes.find(n => n.id === selectedNodeId);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [node?.chatHistory, node?.isChatting]);

  const handleSubmit = useCallback((event?: FormEvent) => {
    event?.preventDefault();
    if (!node || !chatInput.trim() || node.isChatting) return;
    askNodeQuestion(node.id, chatInput);
    setChatInput('');
  }, [askNodeQuestion, chatInput, node]);

  if (!node) return null;

  const path = getNodePath(node.id, nodes);
  const rootId = path[0]?.id;
  const progress = rootId ? getSubtreeProgress(rootId, nodes, edges) : null;
  const isMastered = node.status === 'mastered';
  const isAtomic = node.status === 'atomic';
  const canDecompose = !isMastered && !isAtomic && !node.isDecomposing;
  const chatHistory = node.chatHistory ?? [];

  return (
    <aside className="flex h-full w-full max-w-[22rem] flex-shrink-0 flex-col border-l border-slate-200 bg-white shadow-xl sm:max-w-md lg:max-w-[26rem]">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div className="min-w-0 flex-1">
          {progress && (
            <div className="mb-2">
              <div className="mb-1 flex items-center justify-between text-[10px] text-slate-500">
                <span>{text.progress}</span>
                <span className="font-medium text-slate-700">{progress.percent}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
              <p className="mt-1 text-[10px] text-slate-400">
                已掌握 {progress.mastered} · 边界 {progress.atomic} · 共 {progress.total} 个节点
              </p>
            </div>
          )}
          <nav className="flex flex-wrap items-center gap-0.5 text-xs text-slate-500" aria-label={text.path}>
            {path.map((item, index) => (
              <span key={item.id} className="flex items-center gap-0.5">
                {index > 0 && <ChevronRight className="h-3 w-3 flex-shrink-0" />}
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(item.id)}
                  className={`max-w-[6rem] truncate rounded px-0.5 hover:text-blue-600 ${
                    item.id === node.id ? 'font-semibold text-blue-600' : ''
                  }`}
                  title={item.title}
                >
                  {item.title}
                </button>
              </span>
            ))}
          </nav>
        </div>
        <button
          type="button"
          onClick={() => setPanelOpen(false)}
          className="ml-2 flex-shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          title={text.close}
          aria-label={text.close}
        >
          <PanelRightClose className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
            {statusLabels[node.status]}
          </span>
          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
            {difficultyLabels[node.difficulty]}
          </span>
          <span className="font-mono text-xs text-slate-400">L{node.depth}</span>
        </div>

        <h2 className="text-lg font-bold leading-snug text-slate-900">{node.title}</h2>

        {node.isDecomposing && (
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-700">
            <Loader2 className="h-4 w-4 animate-spin" />
            AI 正在拆解前置知识…
          </div>
        )}

        {node.error && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {node.error}
          </div>
        )}

        <section className="mt-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{text.explanation}</h3>
          <MarkdownContent content={node.explanation} />
        </section>

        {node.reasoning && (
          <section className="mt-4 rounded-lg border border-slate-100 bg-slate-50/80 p-3">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{text.reasoning}</h3>
            <MarkdownContent content={node.reasoning} className="text-xs" />
          </section>
        )}

        <section className="mt-6">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{text.chat}</h3>
          {chatHistory.length === 0 && !node.isChatting ? (
            <p className="rounded-lg bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">{text.noChat}</p>
          ) : (
            <div className="space-y-3">
              {chatHistory.map((message, index) => (
                <div
                  key={`${message.role}-${index}-${message.content.slice(0, 20)}`}
                  className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[92%] rounded-xl px-3 py-2 text-sm leading-relaxed ${
                      message.role === 'user'
                        ? 'bg-blue-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 shadow-sm'
                    }`}
                  >
                    {message.role === 'assistant' ? (
                      <MarkdownContent content={message.content} className="!text-inherit [&_a]:text-blue-600" />
                    ) : (
                      message.content
                    )}
                  </div>
                </div>
              ))}
              {node.isChatting && (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {text.chatting}
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
          )}
        </section>
      </div>

      <div className="border-t border-slate-100 bg-slate-50/50 p-4">
        {!isMastered && !isAtomic && (
          <div className="mb-3 flex gap-2">
            <button
              type="button"
              onClick={() => updateNodeStatus(node.id, 'mastered')}
              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 text-sm font-medium text-white hover:bg-emerald-600"
            >
              <CheckCircle2 className="h-4 w-4" />
              {text.understood}
            </button>
            <button
              type="button"
              onClick={() => decomposeNode(node.id, 'too_hard')}
              disabled={!canDecompose}
              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-rose-500 text-sm font-medium text-white hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {node.isDecomposing ? <Loader2 className="h-4 w-4 animate-spin" /> : <AlertCircle className="h-4 w-4" />}
              {text.tooHard}
            </button>
          </div>
        )}

        {!isMastered && (
          <form onSubmit={handleSubmit} className="flex items-end gap-2">
            <textarea
              rows={2}
              value={chatInput}
              onChange={(event) => setChatInput(event.target.value)}
              placeholder={text.askPlaceholder}
              disabled={node.isChatting}
              className="min-h-[2.5rem] flex-1 resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  handleSubmit();
                }
              }}
            />
            <button
              type="submit"
              disabled={!chatInput.trim() || node.isChatting}
              className="inline-flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              title={text.send}
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        )}
      </div>
    </aside>
  );
}

export function PanelToggleButton() {
  const { selectedNodeId, panelOpen, setPanelOpen } = useKnowledgeStore();
  if (!selectedNodeId || panelOpen) return null;

  return (
    <button
      type="button"
      onClick={() => setPanelOpen(true)}
      className="fixed bottom-6 right-6 z-40 flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-lg transition-transform hover:bg-blue-700 hover:scale-105"
    >
      打开学习面板
    </button>
  );
}
