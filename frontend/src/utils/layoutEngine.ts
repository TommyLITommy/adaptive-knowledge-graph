import { KnowledgeNode, KnowledgeEdge } from '../types/knowledge';

interface LayoutResult {
  nodes: any[];
  edges: any[];
}

export function layoutGraph(
  nodes: KnowledgeNode[], 
  edges: KnowledgeEdge[],
  options: { nodeWidth?: number; nodeHeight?: number; levelGap?: number; siblingGap?: number; rootOffsetY?: number } = {}
): LayoutResult {
  const {
    nodeWidth = 280,
    levelGap = 300,
    siblingGap = 340,
    rootOffsetY = 48,
  } = options;

  const childrenMap = new Map<string, string[]>();
  const parentMap = new Map<string, string>();

  edges.forEach(edge => {
    if (!childrenMap.has(edge.source)) childrenMap.set(edge.source, []);
    childrenMap.get(edge.source)!.push(edge.target);
    parentMap.set(edge.target, edge.source);
  });

  const positionedNodes = new Map<string, { x: number; y: number }>();
  const subtreeWidth = new Map<string, number>();

  function calcSubtreeWidth(nodeId: string): number {
    const children = childrenMap.get(nodeId) || [];
    if (children.length === 0) {
      subtreeWidth.set(nodeId, nodeWidth + siblingGap);
      return subtreeWidth.get(nodeId)!;
    }
    const totalWidth = children.reduce((sum, child) => sum + calcSubtreeWidth(child), 0);
    subtreeWidth.set(nodeId, totalWidth);
    return totalWidth;
  }

  const rootNodes = nodes.filter(n => !parentMap.has(n.id));
  rootNodes.forEach(root => calcSubtreeWidth(root.id));

  function assignPosition(nodeId: string, startX: number, y: number) {
    const children = childrenMap.get(nodeId) || [];
    const width = subtreeWidth.get(nodeId)!;
    const myX = startX + width / 2 - nodeWidth / 2;

    positionedNodes.set(nodeId, { x: myX, y });

    let childStartX = startX;
    children.forEach(childId => {
      assignPosition(childId, childStartX, y + levelGap);
      childStartX += subtreeWidth.get(childId)!;
    });
  }

  let globalStartX = 0;
  rootNodes.forEach(root => {
    assignPosition(root.id, globalStartX, rootOffsetY);
    globalStartX += subtreeWidth.get(root.id)!;
  });

  const allX = Array.from(positionedNodes.values()).map(p => p.x);
  const minX = allX.length > 0 ? Math.min(...allX) : 0;
  const offsetX = -minX + siblingGap / 2;

  return {
    nodes: nodes.map(node => ({
      id: node.id,
      position: {
        x: (positionedNodes.get(node.id)?.x ?? node.position.x) + offsetX,
        y: positionedNodes.get(node.id)?.y ?? node.position.y,
      },
      data: node,
    })),
    edges: edges.map(edge => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: 'smoothstep',
      animated: true,
      style: { stroke: '#94a3b8', strokeWidth: 2 },
    })),
  };
}
