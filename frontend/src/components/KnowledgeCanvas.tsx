import { useCallback, useEffect, useMemo, useRef } from 'react';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from 'reactflow';
import { BookOpen, ChevronRight, HelpCircle, Target } from 'lucide-react';
import 'reactflow/dist/style.css';
import { CustomNode } from './CustomNode';
import { useKnowledgeStore } from '../store/knowledgeStore';
import { layoutGraph } from '../utils/layoutEngine';
import { KnowledgeNode } from '../types/knowledge';

const nodeTypes = { knowledgeNode: CustomNode };

const text = {
  emptyTitle: '从任意概念开始探索',
  emptyDesc: '输入你想学透的主题，AI 会将其拆解为前置知识点，并通过追问引导你逐步下探到知识舒适区。',
  step1: '输入概念，生成根节点',
  step2: '点击节点，在右侧面板追问或判断掌握',
  step3: '沿图谱回溯，串联已掌握的知识',
};

function EmptyState() {
  const steps = [
    { icon: Target, text: text.step1 },
    { icon: HelpCircle, text: text.step2 },
    { icon: BookOpen, text: text.step3 },
  ];

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-6">
      <div className="max-w-md rounded-2xl border border-slate-200/80 bg-white/90 px-8 py-10 text-center shadow-lg backdrop-blur-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-blue-50">
          <BookOpen className="h-7 w-7 text-blue-600" />
        </div>
        <h2 className="text-lg font-semibold text-slate-800">{text.emptyTitle}</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{text.emptyDesc}</p>
        <ul className="mt-6 space-y-3 text-left">
          {steps.map(({ icon: Icon, text: stepText }, index) => (
            <li key={stepText} className="flex items-start gap-3 text-sm text-slate-700">
              <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-500">
                {index + 1}
              </span>
              <Icon className="mt-0.5 h-4 w-4 flex-shrink-0 text-blue-500" aria-hidden />
              <span className="leading-snug">{stepText}</span>
            </li>
          ))}
        </ul>
        <p className="mt-6 flex items-center justify-center gap-1 text-xs text-slate-400">
          在顶部输入框开始
          <ChevronRight className="h-3.5 w-3.5" />
        </p>
      </div>
    </div>
  );
}

function CanvasInner() {
  const {
    nodes,
    edges,
    updateNodeStatus,
    decomposeNode,
    deleteNode,
    selectedNodeId,
    setSelectedNodeId,
    panelOpen,
  } = useKnowledgeStore();

  const [rfNodes, setRfNodes, onNodesChange] = useNodesState([]);
  const [rfEdges, setRfEdges, onEdgesChange] = useEdgesState([]);
  const { fitView, setCenter } = useReactFlow();
  const layoutTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const lastFitKeyRef = useRef('');
  const lastCenteredIdRef = useRef<string | null>(null);

  const graphShapeKey = useMemo(() => {
    const nodeShape = nodes.map(node => `${node.id}:${node.parentId ?? 'root'}:${node.depth}:${node.status}`).join('|');
    const edgeShape = edges.map(edge => `${edge.source}>${edge.target}`).join('|');
    return `${nodeShape}__${edgeShape}`;
  }, [edges, nodes]);

  useEffect(() => {
    const layouted = layoutGraph(nodes, edges);

    setRfNodes(layouted.nodes.map(node => {
      const nodeData = node.data as KnowledgeNode;

      return {
        id: node.id,
        type: 'knowledgeNode',
        position: node.position,
        data: {
          ...nodeData,
          onDecompose: decomposeNode,
          onMaster: (nodeId: string) => updateNodeStatus(nodeId, 'mastered'),
          onSelect: setSelectedNodeId,
          onDelete: deleteNode,
          isSelected: node.id === selectedNodeId,
          panelOpen,
        },
      };
    }));

    setRfEdges(layouted.edges);
  }, [
    deleteNode,
    decomposeNode,
    edges,
    nodes,
    panelOpen,
    selectedNodeId,
    setRfEdges,
    setRfNodes,
    setSelectedNodeId,
    updateNodeStatus,
  ]);

  useEffect(() => {
    if (nodes.length === 0 || graphShapeKey === lastFitKeyRef.current) return;
    lastFitKeyRef.current = graphShapeKey;
    clearTimeout(layoutTimeoutRef.current);
    layoutTimeoutRef.current = setTimeout(
      () => fitView({ padding: 0.2, duration: 400 }),
      150,
    );
  }, [fitView, graphShapeKey, nodes.length]);

  useEffect(() => {
    if (!selectedNodeId || selectedNodeId === lastCenteredIdRef.current) return;
    lastCenteredIdRef.current = selectedNodeId;

    const layouted = layoutGraph(nodes, edges);
    const positioned = layouted.nodes.find(node => node.id === selectedNodeId);
    if (!positioned) return;

    const nodeWidth = 280;
    const nodeHeight = 120;
    setCenter(
      positioned.position.x + nodeWidth / 2,
      positioned.position.y + nodeHeight / 2,
      { zoom: 0.85, duration: 350 },
    );
  }, [edges, nodes, selectedNodeId, setCenter]);

  const handleNodeClick = useCallback((_: unknown, node: { id: string }) => {
    setSelectedNodeId(node.id);
  }, [setSelectedNodeId]);

  const handlePaneClick = useCallback(() => {
    lastCenteredIdRef.current = null;
  }, []);

  const isEmpty = nodes.length === 0;
  const minimapClass = panelOpen
    ? '!bottom-4 !right-4 max-lg:!right-4 lg:!right-[27rem]'
    : '!bottom-4 !right-4';

  return (
    <div className="relative h-full w-full bg-[radial-gradient(circle_at_1px_1px,#cbd5e1_1px,transparent_0)] bg-[length:24px_24px] bg-slate-50">
      {isEmpty && <EmptyState />}
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={handleNodeClick}
        onPaneClick={handlePaneClick}
        nodeTypes={nodeTypes}
        fitView
        attributionPosition="bottom-left"
        minZoom={0.1}
        maxZoom={2}
        defaultEdgeOptions={{ type: 'smoothstep', animated: true }}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#94a3b8" gap={24} size={1} />
        <Controls className="!bottom-4 !left-4 rounded-lg border border-slate-200 bg-white shadow-md" />
        <MiniMap
          className={`rounded-lg border border-slate-200 bg-white shadow-md ${minimapClass}`}
          maskColor="rgba(248, 250, 252, 0.75)"
          nodeColor={(node) => {
            const data = node.data as KnowledgeNode | undefined;
            if (data?.isDecomposing) return '#3b82f6';
            if (data?.status === 'mastered') return '#10b981';
            if (data?.status === 'atomic') return '#8b5cf6';
            if (data?.status === 'learning') return '#f59e0b';
            return '#94a3b8';
          }}
        />
      </ReactFlow>
    </div>
  );
}

export function KnowledgeCanvas() {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  );
}
