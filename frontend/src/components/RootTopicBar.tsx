import { useKnowledgeStore } from '../store/knowledgeStore';
import { getRootNodes, getSubtreeProgress } from '../utils/graphHelpers';

export function RootTopicBar() {
  const { nodes, edges, focusRootId, setFocusRootId, setSelectedNodeId } = useKnowledgeStore();
  const roots = getRootNodes(nodes);

  if (roots.length <= 1) return null;

  return (
    <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-100 bg-slate-50/90 px-3 py-1.5">
      <span className="flex-shrink-0 text-[10px] font-medium uppercase tracking-wide text-slate-400">
        学习主题
      </span>
      {roots.map(root => {
        const progress = getSubtreeProgress(root.id, nodes, edges);
        const isActive = focusRootId === root.id || (!focusRootId && roots[0]?.id === root.id);

        return (
          <button
            key={root.id}
            type="button"
            onClick={() => {
              setFocusRootId(root.id);
              setSelectedNodeId(root.id);
            }}
            className={`flex flex-shrink-0 items-center gap-2 rounded-full border px-3 py-1 text-xs transition-colors ${
              isActive
                ? 'border-blue-300 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
            }`}
          >
            <span className="max-w-[8rem] truncate font-medium">{root.title}</span>
            <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${
              isActive ? 'bg-blue-200/60 text-blue-800' : 'bg-slate-100 text-slate-500'
            }`}
            >
              {progress.percent}%
            </span>
          </button>
        );
      })}
    </div>
  );
}
