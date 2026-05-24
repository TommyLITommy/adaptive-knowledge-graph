import { KnowledgeEdge, KnowledgeNode, MasteryStatus } from '../types/knowledge';

export function getRootNodes(nodes: KnowledgeNode[]): KnowledgeNode[] {
  return nodes
    .filter(node => node.parentId === null)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export function getNodePath(nodeId: string, nodes: KnowledgeNode[]): KnowledgeNode[] {
  const nodeMap = new Map(nodes.map(node => [node.id, node]));
  const path: KnowledgeNode[] = [];
  let current = nodeMap.get(nodeId);

  while (current) {
    path.unshift(current);
    current = current.parentId ? nodeMap.get(current.parentId) : undefined;
  }

  return path;
}

export function getRootIdForNode(nodeId: string, nodes: KnowledgeNode[]): string | null {
  const path = getNodePath(nodeId, nodes);
  return path[0]?.id ?? null;
}

export function getDescendantIds(rootId: string, edges: KnowledgeEdge[]): Set<string> {
  const childrenMap = new Map<string, string[]>();
  edges.forEach(edge => {
    if (!childrenMap.has(edge.source)) childrenMap.set(edge.source, []);
    childrenMap.get(edge.source)!.push(edge.target);
  });

  const result = new Set<string>([rootId]);
  const queue = [rootId];

  while (queue.length > 0) {
    const id = queue.shift()!;
    const children = childrenMap.get(id) ?? [];
    children.forEach(childId => {
      if (!result.has(childId)) {
        result.add(childId);
        queue.push(childId);
      }
    });
  }

  return result;
}

export interface GraphProgress {
  total: number;
  mastered: number;
  atomic: number;
  learning: number;
  percent: number;
}

export function getGraphProgress(nodes: KnowledgeNode[]): GraphProgress {
  const total = nodes.length;
  if (total === 0) return { total: 0, mastered: 0, atomic: 0, learning: 0, percent: 0 };

  const mastered = nodes.filter(n => n.status === 'mastered').length;
  const atomic = nodes.filter(n => n.status === 'atomic').length;
  const learning = nodes.filter(n => n.status === 'learning').length;
  const percent = Math.round(((mastered + atomic) / total) * 100);

  return { total, mastered, atomic, learning, percent };
}

export function getSubtreeProgress(
  rootId: string,
  nodes: KnowledgeNode[],
  edges: KnowledgeEdge[],
): GraphProgress {
  const ids = getDescendantIds(rootId, edges);
  const subtree = nodes.filter(node => ids.has(node.id));
  return getGraphProgress(subtree);
}

export const statusLabels: Record<MasteryStatus, string> = {
  unknown: '待判断',
  learning: '学习中',
  mastered: '已掌握',
  atomic: '舒适区边界',
};

export const difficultyLabels: Record<1 | 2 | 3, string> = {
  1: '入门',
  2: '进阶',
  3: '挑战',
};
