export type LabModule = 'pathfinding' | 'adversarial' | 'mdp' | 'benchmarks';

export type CellTerrain = 'open' | 'wall' | 'mud' | 'water';

export type SearchAlgorithm = 'astar' | 'ucs' | 'greedy' | 'bfs' | 'dfs';

export type HeuristicType = 'manhattan' | 'euclidean' | 'chebyshev' | 'zero';

export interface GridCoord {
  r: number;
  c: number;
}

export interface SearchStep {
  stepIndex: number;
  current: string | null;
  openKeys: string[];
  closedKeys: string[];
  gScores: Record<string, number>;
  hScores: Record<string, number>;
  fScores: Record<string, number>;
  parents: Record<string, string>;
  pathKeys: string[];
  expandedCount: number;
  maxFrontier: number;
  found: boolean;
}

export interface SearchResult {
  algorithm: SearchAlgorithm;
  heuristic: HeuristicType;
  weight: number;
  steps: SearchStep[];
  finalPath: string[];
  totalCost: number;
  nodesExpanded: number;
  maxFrontier: number;
  found: boolean;
  runtimeMs: number;
}

export interface BenchmarkEntry {
  algorithm: SearchAlgorithm;
  label: string;
  heuristic: string;
  found: boolean;
  nodesExpanded: number;
  pathSteps: number;
  totalCost: number;
  maxFrontier: number;
  optimal: boolean;
  runtimeMs: number;
}

export type Player = 1 | 2; // 1 = Human (Azure), 2 = AI (Amber)

export type AdversarialMode = 'alphabeta' | 'minimax';

export interface GameTreeNode {
  id: string;
  moveCol: number | null;
  depth: number;
  nodeType: 'MAX' | 'MIN';
  score: number | null;
  alpha: number;
  beta: number;
  pruned: boolean;
  isPV: boolean;
  children: GameTreeNode[];
}

export interface AdversarialEvaluation {
  bestCol: number;
  bestScore: number;
  nodesEvaluated: number;
  branchesPruned: number;
  theoreticalNodes: number;
  runtimeMs: number;
  tree: GameTreeNode;
  columnScores: Array<{ col: number; score: number | null; valid: boolean }>;
}

export type MdpCellKind = 'normal' | 'wall' | 'goal' | 'pit' | 'subgoal';

export type MdpAction = 'U' | 'D' | 'L' | 'R';

export interface MdpCell {
  r: number;
  c: number;
  kind: MdpCellKind;
  terminalReward?: number;
}

export interface MdpSnapshot {
  iteration: number;
  delta: number;
  values: number[][];
  policy: (MdpAction | null)[][];
  deltaHistory: number[];
  converged: boolean;
}

export interface GeminiQuiz {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface GeminiAnalysis {
  summary: string;
  optimalityCheck: string;
  complexityNote: string;
  quiz: GeminiQuiz;
}
