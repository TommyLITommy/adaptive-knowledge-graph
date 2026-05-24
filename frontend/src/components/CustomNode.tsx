import { memo, useCallback, useState, type MouseEvent, type ReactNode } from 'react';
import { Handle, NodeProps, Position } from 'reactflow';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
  MessageCircle,
  Mountain,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { MarkdownContent } from './MarkdownContent';
import { Difficulty, KnowledgeNode, MasteryStatus } from '../types/knowledge';

interface NodeData extends KnowledgeNode {
  onDecompose: (nodeId: string, reason?: string) => void;
  onMaster: (nodeId: string) => void;
  onSelect: (nodeId: string) => void;
  onDelete: (nodeId: string) => void;
  isSelected: boolean;
  panelOpen: boolean;
}

const text = {
  easy: '入门',
  advanced: '进阶',
  challenge: '挑战',
  pending: '待判断',
  learning: '学习中',
  mastered: '已掌握',
  boundary: '舒适区边界',
  thinking: 'AI 思考中',
  expand: '展开',
  collapse: '收起',
  openPanel: '右侧面板追问与判断',
  chatCount: (n: number) => `${n} 条对话`,
  delete: '删除此知识点',
};

const difficultyConfig: Record<Difficulty, {
  badge: string;
  border: string;
  bg: string;
  icon: ReactNode;
  label: string;
  bar: string;
}> = {
  1: {
    badge: 'bg-emerald-100 text-emerald-700',
    border: 'border-emerald-300',
    bg: 'bg-emerald-50/80',
    icon: <Zap className="h-3.5 w-3.5" />,
    label: text.easy,
    bar: 'bg-emerald-400',
  },
  2: {
    badge: 'bg-amber-100 text-amber-700',
    border: 'border-amber-300',
    bg: 'bg-amber-50/80',
    icon: <Brain className="h-3.5 w-3.5" />,
    label: text.advanced,
    bar: 'bg-amber-400',
  },
  3: {
    badge: 'bg-rose-100 text-rose-700',
    border: 'border-rose-300',
    bg: 'bg-rose-50/80',
    icon: <Mountain className="h-3.5 w-3.5" />,
    label: text.challenge,
    bar: 'bg-rose-400',
  },
};

const statusConfig: Record<MasteryStatus, {
  icon: ReactNode;
  label: string;
  opacity: string;
}> = {
  unknown: {
    icon: <Sparkles className="h-4 w-4 text-slate-400" />,
    label: text.pending,
    opacity: 'opacity-100',
  },
  learning: {
    icon: <AlertCircle className="h-4 w-4 text-amber-500" />,
    label: text.learning,
    opacity: 'opacity-100',
  },
  mastered: {
    icon: <CheckCircle2 className="h-4 w-4 text-emerald-500" />,
    label: text.mastered,
    opacity: 'opacity-70',
  },
  atomic: {
    icon: <Lock className="h-4 w-4 text-violet-500" />,
    label: text.boundary,
    opacity: 'opacity-100',
  },
};

const PREVIEW_LEN = 100;

export const CustomNode = memo(({ data, selected }: NodeProps<NodeData>) => {
  const [expanded, setExpanded] = useState(false);

  const diffConfig = difficultyConfig[data.difficulty];
  const statusCfg = statusConfig[data.status];
  const isActive = selected || data.isSelected;
  const explanationLong = (data.explanation?.length ?? 0) > PREVIEW_LEN;
  const chatCount = data.chatHistory?.length ?? 0;
  const previewText = explanationLong && !expanded
    ? `${data.explanation.slice(0, PREVIEW_LEN)}…`
    : data.explanation;

  const handleSelect = useCallback(() => {
    data.onSelect(data.id);
  }, [data]);

  const handleDelete = useCallback((event: MouseEvent) => {
    event.stopPropagation();
    data.onDelete(data.id);
  }, [data]);

  return (
    <motion.div
      initial={{ scale: 0.92, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.2 }}
      className={`
        relative w-[280px] rounded-xl border-2 bg-white shadow-md transition-shadow duration-200
        ${diffConfig.border} ${diffConfig.bg} ${statusCfg.opacity}
        ${isActive ? 'ring-2 ring-blue-500/80 ring-offset-2 shadow-xl' : 'hover:shadow-lg'}
      `}
      onClick={handleSelect}
    >
      <div className={`absolute inset-x-0 top-0 h-1 rounded-t-[10px] ${diffConfig.bar}`} />

      <button
        type="button"
        onClick={handleDelete}
        className="absolute right-1.5 top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-md bg-white/90 text-slate-400 shadow-sm ring-1 ring-slate-200/80 transition-colors hover:bg-rose-50 hover:text-rose-600 hover:ring-rose-200"
        title={text.delete}
        aria-label={text.delete}
      >
        <X className="h-3.5 w-3.5" />
      </button>

      <div className="flex items-center justify-between border-b border-black/5 px-3 py-2 pr-8">
        <div className="flex min-w-0 items-center gap-2">
          {data.isDecomposing ? (
            <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
          ) : (
            statusCfg.icon
          )}
          <span className="truncate text-xs font-medium text-slate-600">
            {data.isDecomposing ? text.thinking : statusCfg.label}
          </span>
        </div>
        <div className="flex flex-shrink-0 items-center gap-1.5">
          {chatCount > 0 && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
              <MessageCircle className="h-3 w-3" />
              {chatCount}
            </span>
          )}
          <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${diffConfig.badge}`}>
            {diffConfig.icon}
            {diffConfig.label}
          </span>
          <span className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-500">L{data.depth}</span>
        </div>
      </div>

      <div className="px-3 pt-2.5 pb-3">
        <h3 className="mb-1.5 text-sm font-bold leading-snug text-slate-800">{data.title}</h3>

        <div className="text-xs leading-relaxed text-slate-600">
          {expanded ? (
            <MarkdownContent content={data.explanation} className="!text-xs" />
          ) : (
            <p>{previewText}</p>
          )}
        </div>

        {explanationLong && (
          <button
            type="button"
            onClick={(event) => { event.stopPropagation(); setExpanded(v => !v); }}
            className="mt-1 flex items-center gap-0.5 text-[11px] font-medium text-blue-600 hover:text-blue-700"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3 w-3" />
                {text.collapse}
              </>
            ) : (
              <>
                <ChevronDown className="h-3 w-3" />
                {text.expand}
              </>
            )}
          </button>
        )}

        {data.isDecomposing && data.reasoning && (
          <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-blue-600/90 animate-pulse">
            {data.reasoning}
          </p>
        )}

        {data.error && (
          <p className="mt-2 rounded-md bg-rose-50 px-2 py-1 text-[11px] text-rose-700">{data.error}</p>
        )}

        {isActive && !data.panelOpen && (
          <p className="mt-2 text-center text-[10px] font-medium text-blue-600">{text.openPanel}</p>
        )}

        <div className="mt-2 flex gap-0.5" aria-hidden>
          {[1, 2, 3].map(level => (
            <div
              key={level}
              className={`h-1 flex-1 rounded-full ${level <= data.difficulty ? diffConfig.bar : 'bg-slate-200'}`}
            />
          ))}
        </div>
      </div>

      <Handle type="target" position={Position.Top} className="!h-2.5 !w-2.5 !border-2 !border-white !bg-slate-400" />
      <Handle type="source" position={Position.Bottom} className="!h-2.5 !w-2.5 !border-2 !border-white !bg-slate-400" />
    </motion.div>
  );
});

CustomNode.displayName = 'CustomNode';
