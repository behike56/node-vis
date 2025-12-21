
export type Graph = {
  nodes: Node[];
  edges: Edge[];
};

export type Node = {
  id: string;
  label?: string;
};

export type Edge = {
  id: string;
  from: string;
  to: string;
};

export type ParseError = {
  line: number; // 1-based
  message: string;
  text: string;
};
