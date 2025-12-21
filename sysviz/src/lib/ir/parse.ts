
import type { Graph, Node, ParseError } from "./graph";

const nodeMap = new Map<string, Node>();

function getOrCreateNode(id: string): Node {
  let node = nodeMap.get(id);
  if (!node) {
    node = { id, label: id };
    nodeMap.set(id, node);
  }
  return node;
}

export function parseToGraph(input: string): Graph {
  return parseToGraphWithDiagnostics(input).graph;
}

export function parseToGraphWithDiagnostics(
  input: string
): { graph: Graph; errors: ParseError[] } {
  nodeMap.clear();

  const edges: Graph["edges"] = [];
  const errors: ParseError[] = [];

  const rawLines = input.split("\n");

  for (let i = 0; i < rawLines.length; i++) {
    const original = rawLines[i];
    const line = original.trim();
    const lineNo = i + 1;

    if (line.length === 0 || line.startsWith("#")) continue;

    // service api
    if (line.startsWith("service ")) {
      const id = line.slice("service ".length).trim();
      if (!id) {
        errors.push({
          line: lineNo,
          message: "Missing service name after 'service'",
          text: original
        });
        continue;
      }
      getOrCreateNode(id);
      continue;
    }

    // api -> db
    const arrowIdx = line.indexOf("->");
    if (arrowIdx !== -1) {
      const from = line.slice(0, arrowIdx).trim();
      const to = line.slice(arrowIdx + 2).trim();

      if (!from || !to) {
        errors.push({
          line: lineNo,
          message: "Malformed edge. Expected 'A -> B'",
          text: original
        });
        continue;
      }

      getOrCreateNode(from);
      getOrCreateNode(to);

      edges.push({
        id: `${from}->${to}#${edges.length}`,
        from,
        to
      });
      continue;
    }

    // fallback: unknown line
    errors.push({
      line: lineNo,
      message: "Unknown syntax",
      text: original
    });
  }

  const graph: Graph = { nodes: [...nodeMap.values()], edges };
  return { graph, errors };
}