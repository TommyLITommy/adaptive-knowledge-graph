import { FormEvent, useCallback, useState } from 'react';
import { Download, RefreshCw, Sparkles, Trash2 } from 'lucide-react';
import { useKnowledgeStore } from '../store/knowledgeStore';
import { ConnectionStatus } from '../types/knowledge';
import { getGraphProgress } from '../utils/graphHelpers';

const text = {
  brand: '知识探索',
  brandHint: '苏格拉底式下探 · 舒适区回溯',
  placeholder: '输入想学透的概念，例如快速排序、微积分、TCP 握手',
  start: '开始',
  idle: '未连接',
  connecting: '连接中',
  connected: 'AI 在线',
  disconnected: '已断开',
  failed: '连接失败',
  reconnect: '重连 AI 服务',
  exportJson: '导出知识图谱',
  clear: '清空画布',
  confirmClear: '清空当前知识图谱？此操作不可撤销。',
  nodeCount: (n: number) => `${n} 个知识点`,
  progress: (p: number) => `掌握 ${p}%`,
};

const connectionLabels: Record<ConnectionStatus, { label: string; dot: string }> = {
  idle: { label: text.idle, dot: 'bg-slate-400' },
  connecting: { label: text.connecting, dot: 'bg-amber-500 animate-pulse' },
  connected: { label: text.connected, dot: 'bg-emerald-500' },
  disconnected: { label: text.disconnected, dot: 'bg-rose-400' },
  error: { label: text.failed, dot: 'bg-rose-500' },
};

export function AppHeader() {
  const [input, setInput] = useState('');
  const {
    nodes,
    connectionStatus,
    error,
    addRootNode,
    initWebSocket,
    clearGraph,
    exportToJSON,
  } = useKnowledgeStore();

  const handleSubmit = useCallback((event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    const concept = input.trim();
    if (!concept) return;
    addRootNode(concept);
    setInput('');
  }, [addRootNode, input]);

  const handleExportJSON = useCallback(() => {
    const blob = new Blob([exportToJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `knowledge-graph-${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }, [exportToJSON]);

  const handleClearGraph = useCallback(() => {
    if (nodes.length === 0) return;
    if (window.confirm(text.confirmClear)) clearGraph();
  }, [clearGraph, nodes.length]);

  const connection = connectionLabels[connectionStatus];
  const progress = getGraphProgress(nodes);

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-md">
      <div className="mx-auto flex h-[3.75rem] max-w-[100rem] items-center gap-3 px-3 sm:gap-4 sm:px-4">
        <div className="hidden min-w-[7.5rem] flex-col sm:flex">
          <span className="text-sm font-semibold text-slate-800">{text.brand}</span>
          <span className="text-[10px] leading-tight text-slate-500">{text.brandHint}</span>
        </div>

        <form onSubmit={handleSubmit} className="flex min-w-0 flex-1 items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 transition-colors focus-within:border-blue-400 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-100">
            <Sparkles className="h-4 w-4 flex-shrink-0 text-blue-500" aria-hidden />
            <input
              type="text"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={text.placeholder}
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
              aria-label="输入学习目标"
            />
          </div>
          <button
            type="submit"
            disabled={!input.trim()}
            className="inline-flex h-9 flex-shrink-0 items-center justify-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {text.start}
          </button>
        </form>

        <div className="flex flex-shrink-0 items-center gap-1 sm:gap-2">
          {nodes.length > 0 && (
            <div className="hidden items-center gap-2 lg:flex">
              <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
                {text.nodeCount(nodes.length)}
              </span>
              <span className="rounded-md bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">
                {text.progress(progress.percent)}
              </span>
            </div>
          )}

          <div
            className="flex max-w-[10rem] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 sm:max-w-xs sm:px-2.5"
            title={error ?? connection.label}
          >
            <span className={`h-2 w-2 flex-shrink-0 rounded-full ${connection.dot}`} aria-hidden />
            <span className="truncate text-xs font-medium text-slate-700">{connection.label}</span>
          </div>

          {error && (
            <span className="hidden max-w-[9rem] truncate text-xs text-rose-600 md:inline" title={error}>
              {error}
            </span>
          )}

          <button
            type="button"
            onClick={initWebSocket}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            title={text.reconnect}
            aria-label={text.reconnect}
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleExportJSON}
            disabled={nodes.length === 0}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
            title={text.exportJson}
            aria-label={text.exportJson}
          >
            <Download className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleClearGraph}
            disabled={nodes.length === 0}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
            title={text.clear}
            aria-label={text.clear}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
