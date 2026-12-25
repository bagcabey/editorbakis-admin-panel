import type { FinanceEdge, FinanceKind, FinanceNode, FinanceProblem } from '../../types.js';

export type PositionedFinanceNode = {
  node: FinanceNode;
  x: number;
  y: number;
  width: number;
  height: number;
  depth: number;
  hiddenChildren: number;
};

export type ProjectedFinanceEdge = FinanceEdge & {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

export type FinanceLayout = {
  nodes: PositionedFinanceNode[];
  edges: ProjectedFinanceEdge[];
  hierarchyEdges: ProjectedFinanceEdge[];
  width: number;
  height: number;
};

const COLUMN_ORDER: FinanceKind[] = ['source', 'cash', 'pool', 'sink'];
const NODE_WIDTH = 220;
const NODE_HEIGHT = 120;
const COLUMN_GAP = 72;
const NODE_GAP = 16;
const NODE_INDENT = 24;
const TOP = 48;
const SIDE = 16;

export const columnLeft = (index: number): number => SIDE + index * (NODE_WIDTH + COLUMN_GAP);

/**
 * Hareketi, bakiyesi ve sorunu olmayan dalları ayırır. Dolu bir dalın üst dalları kalır;
 * tamamen boş aşamada kök dallar görünür kalır ki akışın o basamağı kaybolmasın.
 */
export const activeFinanceNodes = (
  nodes: FinanceNode[],
  edges: FinanceEdge[],
  problems: Pick<FinanceProblem, 'nodeId'>[],
): FinanceNode[] => {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const keep = new Set<string>();
  const keepWithParents = (id: string | null | undefined): void => {
    let current = id ? byId.get(id) : undefined;
    while (current && !keep.has(current.id)) {
      keep.add(current.id);
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
  };
  for (const node of nodes) {
    if (node.inKurus || node.outKurus || node.balanceKurus) keepWithParents(node.id);
  }
  for (const edge of edges) { keepWithParents(edge.fromId); keepWithParents(edge.toId); }
  for (const problem of problems) keepWithParents(problem.nodeId);
  for (const kind of COLUMN_ORDER) {
    if (nodes.some((node) => node.kind === kind && keep.has(node.id))) continue;
    for (const node of nodes) if (node.kind === kind && !node.parentId) keep.add(node.id);
  }
  return nodes.filter((node) => keep.has(node.id));
};

const compareNodes = (left: FinanceNode, right: FinanceNode): number =>
  left.sortOrder - right.sortOrder || left.name.localeCompare(right.name, 'tr') || left.id.localeCompare(right.id);

const ancestorDepth = (node: FinanceNode, byId: Map<string, FinanceNode>): number => {
  let depth = 0;
  let current = node;
  const seen = new Set<string>();

  while (current.parentId && !seen.has(current.id)) {
    seen.add(current.id);
    const parent = byId.get(current.parentId);
    if (!parent) break;
    depth += 1;
    current = parent;
  }

  return depth;
};

const descendantCount = (
  node: FinanceNode,
  children: Map<string, FinanceNode[]>,
  seen = new Set<string>(),
): number => {
  if (seen.has(node.id)) return 0;
  seen.add(node.id);
  const direct = children.get(node.id) ?? [];
  const count = direct.reduce(
    (total, child) => total + 1 + descendantCount(child, children, seen),
    0,
  );
  seen.delete(node.id);
  return count;
};

const projectedId = (
  id: string,
  byId: Map<string, FinanceNode>,
  collapsed: ReadonlySet<string>,
): string => {
  let current = byId.get(id);
  const seen = new Set<string>();

  while (current?.parentId && !seen.has(current.id)) {
    seen.add(current.id);
    const parent = byId.get(current.parentId);
    if (!parent) break;
    if (collapsed.has(parent.id)) return parent.id;
    current = parent;
  }

  return id;
};

const siblingScore = (
  node: FinanceNode,
  edges: FinanceEdge[],
  baseRank: ReadonlyMap<string, number>,
): number => {
  const neighbours = edges.flatMap((edge) => {
    if (edge.fromId === node.id && baseRank.has(edge.toId)) return [baseRank.get(edge.toId)!];
    if (edge.toId === node.id && baseRank.has(edge.fromId)) return [baseRank.get(edge.fromId)!];
    return [];
  });
  return neighbours.length
    ? neighbours.reduce((sum, value) => sum + value, 0) / neighbours.length
    : Number.POSITIVE_INFINITY;
};

/** Orders each column by a depth-first tree walk. Crossing reduction stays within siblings. */
export function orderNodesByTree(
  column: FinanceNode[],
  visibleIds: ReadonlySet<string>,
  children: Map<string, FinanceNode[]>,
  edges: FinanceEdge[],
  rankReference?: ReadonlyMap<string, number>,
): FinanceNode[] {
  const baseRank = rankReference ?? new Map(column.slice().sort(compareNodes).map((node, index) => [node.id, index]));
  const visibleColumn = column.filter((node) => visibleIds.has(node.id));
  const visibleColumnIds = new Set(visibleColumn.map((node) => node.id));
  const orderGroup = (group: FinanceNode[]): FinanceNode[] => group.slice().sort((left, right) => {
    const leftScore = siblingScore(left, edges, baseRank);
    const rightScore = siblingScore(right, edges, baseRank);
    return leftScore - rightScore || compareNodes(left, right);
  });

  const result: FinanceNode[] = [];
  const visited = new Set<string>();
  const visit = (node: FinanceNode): void => {
    if (visited.has(node.id)) return;
    visited.add(node.id);
    result.push(node);
    const directChildren = (children.get(node.id) ?? [])
      .filter((child) => visibleColumnIds.has(child.id));
    for (const child of orderGroup(directChildren)) visit(child);
  };

  const roots = visibleColumn.filter((node) => !node.parentId || !visibleColumnIds.has(node.parentId));
  for (const root of orderGroup(roots)) visit(root);
  for (const node of visibleColumn) visit(node);
  return result;
}

export const edgeWidth = (amountKurus: number, maximumKurus: number): number => {
  if (maximumKurus <= 0) return 2;
  return Math.min(28, Math.max(2, 2 + (amountKurus / maximumKurus) * 26));
};

/** Yalnız genişliğe sığdırır; yazı okunur kalsın diye alt sınırın altına inmez, yükseklik uzar. */
export const fitFinanceScale = (
  canvasWidth: number,
  viewportWidth: number,
  minimum = 0.8,
): number => {
  if (canvasWidth <= 0 || viewportWidth <= 0) return 1;
  return Math.max(minimum, Math.min(1, viewportWidth / canvasWidth));
};

export const addMonthsClamped = (dateIso: string, months: number): string => {
  const [year, month, day] = dateIso.split('-').map(Number);
  const target = new Date(Date.UTC(year!, month! - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day!, lastDay));
  return target.toISOString().slice(0, 10);
};

/** Directed closure: selected node, upstream ancestors and downstream descendants. */
export const connectedFinanceNodes = (
  selectedId: string | null,
  edges: { fromId: string; toId: string }[],
): Set<string> => {
  if (!selectedId) return new Set();
  const result = new Set([selectedId]);
  const walk = (id: string, upstream: boolean): void => {
    for (const edge of edges) {
      const next = upstream
        ? edge.toId === id ? edge.fromId : null
        : edge.fromId === id ? edge.toId : null;
      if (next && !result.has(next)) {
        result.add(next);
        walk(next, upstream);
      }
    }
  };
  walk(selectedId, true);
  walk(selectedId, false);
  return result;
};

const projectEdge = (
  edge: FinanceEdge,
  positioned: Map<string, PositionedFinanceNode>,
): ProjectedFinanceEdge | null => {
  const from = positioned.get(edge.fromId);
  const to = positioned.get(edge.toId);
  if (!from || !to) return null;

  const rightward = from.x < to.x;
  return {
    ...edge,
    x1: rightward ? from.x + from.width : from.x,
    y1: from.y + from.height / 2,
    x2: rightward ? to.x : to.x + to.width,
    y2: to.y + to.height / 2,
  };
};

/** Üst dalın sol altından inip alt dalın sol ortasına varan dirsek çizgi. */
const projectHierarchyEdge = (
  parentId: string,
  childId: string,
  positioned: Map<string, PositionedFinanceNode>,
): ProjectedFinanceEdge | null => {
  const parent = positioned.get(parentId);
  const child = positioned.get(childId);
  if (!parent || !child) return null;
  return {
    fromId: parentId,
    toId: childId,
    amountKurus: 0,
    count: 0,
    x1: parent.x + NODE_INDENT / 2,
    y1: parent.y + parent.height,
    x2: child.x,
    y2: child.y + child.height / 2,
  };
};

/** Pure, deterministic placement for the finance canvas. */
export function layoutFinance(
  nodes: FinanceNode[],
  edges: FinanceEdge[],
  collapsed: ReadonlySet<string> = new Set(),
): FinanceLayout {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const children = new Map<string, FinanceNode[]>();
  for (const node of nodes) {
    if (!node.parentId) continue;
    const list = children.get(node.parentId) ?? [];
    list.push(node);
    children.set(node.parentId, list);
  }
  for (const list of children.values()) list.sort(compareNodes);

  const visible = nodes.filter((node) => projectedId(node.id, byId, collapsed) === node.id);
  const visibleIds = new Set(visible.map((node) => node.id));
  const columns = new Map<FinanceKind, FinanceNode[]>(COLUMN_ORDER.map((kind) => [kind, []]));
  for (const node of visible) columns.get(node.kind)?.push(node);
  const rankReference = new Map<string, number>();
  for (const kind of COLUMN_ORDER) {
    (columns.get(kind) ?? []).slice().sort(compareNodes).forEach((node, index) => rankReference.set(node.id, index));
  }
  for (const kind of COLUMN_ORDER) {
    const column = columns.get(kind) ?? [];
    columns.set(kind, orderNodesByTree(column, visibleIds, children, edges, rankReference));
  }

  const projected = new Map<string, FinanceEdge>();
  for (const edge of edges) {
    const fromId = projectedId(edge.fromId, byId, collapsed);
    const toId = projectedId(edge.toId, byId, collapsed);
    if (fromId === toId || !byId.has(fromId) || !byId.has(toId)) continue;
    const key = `${fromId}->${toId}`;
    const current = projected.get(key);
    if (current) {
      current.amountKurus += edge.amountKurus;
      current.count += edge.count;
    } else {
      projected.set(key, { fromId, toId, amountKurus: edge.amountKurus, count: edge.count });
    }
  }

  const positioned = new Map<string, PositionedFinanceNode>();
  for (const [columnIndex, kind] of COLUMN_ORDER.entries()) {
    const column = columns.get(kind) ?? [];
    column.forEach((node, row) => {
      const depth = ancestorDepth(node, byId);
      positioned.set(node.id, {
        node,
        x: columnLeft(columnIndex) + depth * NODE_INDENT,
        y: TOP + row * (NODE_HEIGHT + NODE_GAP),
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        depth,
        hiddenChildren: descendantCount(node, children),
      });
    });
  }

  const hierarchyEdges = nodes.flatMap((node) => {
    if (!node.parentId) return [];
    const parentId = projectedId(node.parentId, byId, collapsed);
    const childId = projectedId(node.id, byId, collapsed);
    if (parentId === childId || childId !== node.id) return [];
    const edge = projectHierarchyEdge(parentId, childId, positioned);
    return edge ? [edge] : [];
  });

  const laidEdges = [...projected.values()]
    .map((edge) => projectEdge(edge, positioned))
    .filter((edge): edge is ProjectedFinanceEdge => edge !== null);
  const maxRows = Math.max(1, ...COLUMN_ORDER.map((kind) => columns.get(kind)?.length ?? 0));
  const rightEdge = Math.max(
    columnLeft(COLUMN_ORDER.length - 1) + NODE_WIDTH,
    ...[...positioned.values()].map((item) => item.x + item.width),
  );

  return {
    nodes: [...positioned.values()],
    edges: laidEdges,
    hierarchyEdges,
    width: rightEdge + SIDE,
    height: TOP + SIDE + maxRows * NODE_HEIGHT + Math.max(0, maxRows - 1) * NODE_GAP,
  };
}

export const nodeDepth = (node: FinanceNode, nodes: FinanceNode[]): number =>
  ancestorDepth(node, new Map(nodes.map((item) => [item.id, item])));
