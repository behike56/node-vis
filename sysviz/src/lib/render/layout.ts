import type { Graph } from "../ir/graph";

export type PositionedNode = {
  id: string;
  label: string;
  x: number;
  y: number;
  layer: number;
};

export type PositionedEdge = {
  id: string;
  from: PositionedNode;
  to: PositionedNode;
};

function stableSort<T>(arr: T[], key: (t: T) => string) {
  return [...arr].sort((a, b) => key(a).localeCompare(key(b)));
}

export function layout(graph: Graph) {
  const nodeW = 160;
  const nodeH = 40;
  const gapX = 240;
  const gapY = 80;
  const padX = 60;
  const padY = 60;

  const nodesSorted = stableSort(graph.nodes, (n) => n.id);

  // adjacency / indegree
  const out = new Map<string, string[]>();
  const indeg = new Map<string, number>();
  for (const n of nodesSorted) {
    out.set(n.id, []);
    indeg.set(n.id, 0);
  }
  for (const e of graph.edges) {
    if (!out.has(e.from) || !out.has(e.to)) continue;
    out.get(e.from)!.push(e.to);
    indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1);
  }

  // Kahn topological order (cycles tolerated by fallback)
  const q: string[] = [];
  for (const n of nodesSorted) {
    if ((indeg.get(n.id) ?? 0) === 0) q.push(n.id);
  }
  // 安定性のため
  q.sort();

  const topo: string[] = [];
  while (q.length) {
    const v = q.shift()!;
    topo.push(v);
    const next = stableSort(out.get(v) ?? [], (x) => x);
    for (const u of next) {
      indeg.set(u, (indeg.get(u) ?? 0) - 1);
      if ((indeg.get(u) ?? 0) === 0) {
        q.push(u);
        q.sort();
      }
    }
  }

  // cycle nodes (if any): append deterministically
  const topoSet = new Set(topo);
  const rest = nodesSorted.map((n) => n.id).filter((id) => !topoSet.has(id));
  for (const id of rest) topo.push(id);

  // assign layers: longest-path layering on topo order
  const layer = new Map<string, number>();
  for (const id of topo) layer.set(id, 0);

  for (const v of topo) {
    const lv = layer.get(v) ?? 0;
    for (const u of out.get(v) ?? []) {
      layer.set(u, Math.max(layer.get(u) ?? 0, lv + 1));
    }
  }

  // group by layer
  const layers = new Map<number, string[]>();
  for (const id of topo) {
    const l = layer.get(id) ?? 0;
    if (!layers.has(l)) layers.set(l, []);
    layers.get(l)!.push(id);
  }

  // within each layer: simple heuristic (sort by id for now)
  for (const [l, ids] of layers.entries()) {
    layers.set(l, stableSort(ids, (x) => x));
  }

  const maxLayer = Math.max(0, ...layers.keys());

  // place nodes
  const positionedNodes: PositionedNode[] = [];
  const byId = new Map<string, PositionedNode>();

  for (let l = 0; l <= maxLayer; l++) {
    const ids = layers.get(l) ?? [];
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      const base = graph.nodes.find((n) => n.id === id)!;

      const x = padX + l * gapX;
      const y = padY + i * gapY;

      const pn: PositionedNode = {
        id,
        label: base.label ?? id,
        x,
        y,
        layer: l
      };
      positionedNodes.push(pn);
      byId.set(id, pn);
    }
  }

  // edges
  const positionedEdges: PositionedEdge[] = graph.edges
    .map((e) => {
      const from = byId.get(e.from);
      const to = byId.get(e.to);
      if (!from || !to) return null;
      return { id: e.id, from, to };
    })
    .filter((x): x is PositionedEdge => x !== null);

  // canvas size
  const width = padX * 2 + (maxLayer + 1) * gapX + nodeW;
  const maxY = positionedNodes.reduce((m, n) => Math.max(m, n.y), 0);
  const height = Math.max(400, maxY + padY + nodeH);

  return { nodes: positionedNodes, edges: positionedEdges, width, height, nodeW, nodeH };
}
