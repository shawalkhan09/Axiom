import {
  BenchmarkEntry,
  CellTerrain,
  GridCoord,
  HeuristicType,
  SearchAlgorithm,
  SearchResult,
  SearchStep,
} from '../types/ai';

export const GRID_ROWS = 15;
export const GRID_COLS = 25;

export function keyOf(r: number, c: number): string {
  return `${r},${c}`;
}

export function parseKey(key: string): GridCoord {
  const [r, c] = key.split(',').map(Number);
  return { r, c };
}

export function terrainCost(t: CellTerrain): number {
  switch (t) {
    case 'open':
      return 1;
    case 'mud':
      return 3;
    case 'water':
      return 5;
    case 'wall':
      return Infinity;
  }
}

export function computeHeuristic(
  a: GridCoord,
  b: GridCoord,
  type: HeuristicType
): number {
  const dr = Math.abs(a.r - b.r);
  const dc = Math.abs(a.c - b.c);
  switch (type) {
    case 'manhattan':
      return dr + dc;
    case 'euclidean':
      return Number(Math.sqrt(dr * dr + dc * dc).toFixed(2));
    case 'chebyshev':
      return Math.max(dr, dc);
    case 'zero':
      return 0;
  }
}

export function createEmptyGrid(): CellTerrain[][] {
  return Array.from({ length: GRID_ROWS }, () =>
    Array.from({ length: GRID_COLS }, () => 'open' as CellTerrain)
  );
}

export function createPresetGrid(
  preset: 'trap' | 'weighted' | 'maze'
): {
  grid: CellTerrain[][];
  start: GridCoord;
  goal: GridCoord;
} {
  const grid = createEmptyGrid();
  const start = { r: 7, c: 3 };
  const goal = { r: 7, c: 21 };

  if (preset === 'trap') {
    // Classic concave U-wall cul-de-sac that exposes Greedy vs A* behavior
    for (let r = 2; r <= 12; r++) {
      grid[r][13] = 'wall';
    }
    for (let c = 7; c <= 13; c++) {
      grid[2][c] = 'wall';
      grid[12][c] = 'wall';
    }
    // Add mud pockets near top detour
    for (let c = 10; c <= 16; c++) {
      grid[1][c] = 'mud';
    }
    return { grid, start, goal };
  }

  if (preset === 'weighted') {
    // Direct path through heavy water vs longer clean path -> exposes BFS vs UCS/A*
    for (let r = 3; r <= 11; r++) {
      for (let c = 10; c <= 14; c++) {
        grid[r][c] = r >= 5 && r <= 9 ? 'water' : 'mud';
      }
    }
    for (let r = 0; r <= 1; r++) {
      grid[r][12] = 'wall';
    }
    for (let r = 13; r <= 14; r++) {
      grid[r][12] = 'wall';
    }
    grid[2][12] = 'mud';
    return { grid, start, goal };
  }

  // Recursive backtracker maze on odd cells
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      grid[r][c] = 'wall';
    }
  }
  const visited = new Set<string>();
  const stack: GridCoord[] = [{ r: 1, c: 1 }];
  grid[1][1] = 'open';
  visited.add(keyOf(1, 1));

  const dirs = [
    { dr: -2, dc: 0 },
    { dr: 2, dc: 0 },
    { dr: 0, dc: -2 },
    { dr: 0, dc: 2 },
  ];

  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const neighbors: Array<{ r: number; c: number; mr: number; mc: number }> = [];
    for (const d of dirs) {
      const nr = cur.r + d.dr;
      const nc = cur.c + d.dc;
      if (
        nr > 0 &&
        nr < GRID_ROWS - 1 &&
        nc > 0 &&
        nc < GRID_COLS - 1 &&
        !visited.has(keyOf(nr, nc))
      ) {
        neighbors.push({ r: nr, c: nc, mr: cur.r + d.dr / 2, mc: cur.c + d.dc / 2 });
      }
    }
    if (neighbors.length === 0) {
      stack.pop();
    } else {
      const pick = neighbors[Math.floor(Math.random() * neighbors.length)];
      grid[pick.mr][pick.mc] = 'open';
      grid[pick.r][pick.c] = Math.random() < 0.14 ? 'mud' : 'open';
      visited.add(keyOf(pick.r, pick.c));
      stack.push({ r: pick.r, c: pick.c });
    }
  }

  // Ensure start and goal are open and reachable
  const mazeStart = { r: 1, c: 1 };
  const mazeGoal = { r: GRID_ROWS - 2, c: GRID_COLS - 2 };
  grid[mazeStart.r][mazeStart.c] = 'open';
  grid[mazeGoal.r][mazeGoal.c] = 'open';
  // Open 2 extra loops so A* and Greedy have multiple routes to compare
  grid[7][12] = 'open';
  grid[7][13] = 'open';
  grid[3][12] = 'open';

  return { grid, start: mazeStart, goal: mazeGoal };
}

function reconstructPath(
  parents: Record<string, string>,
  endKey: string,
  startKey: string
): string[] {
  const path: string[] = [endKey];
  let cur = endKey;
  let guard = 0;
  while (cur !== startKey && parents[cur] && guard < GRID_ROWS * GRID_COLS + 5) {
    cur = parents[cur];
    path.push(cur);
    guard++;
  }
  return path.reverse();
}

export function runSearchAlgorithm(
  grid: CellTerrain[][],
  start: GridCoord,
  goal: GridCoord,
  algorithm: SearchAlgorithm,
  heuristic: HeuristicType = 'manhattan',
  weight: number = 1
): SearchResult {
  const t0 = performance.now();
  const rows = grid.length;
  const cols = grid[0].length;
  const startKey = keyOf(start.r, start.c);
  const goalKey = keyOf(goal.r, goal.c);

  const gScores: Record<string, number> = { [startKey]: 0 };
  const hScores: Record<string, number> = {
    [startKey]:
      algorithm === 'bfs' || algorithm === 'dfs' || algorithm === 'ucs'
        ? 0
        : computeHeuristic(start, goal, heuristic),
  };
  const fScores: Record<string, number> = {
    [startKey]:
      algorithm === 'greedy'
        ? hScores[startKey]
        : algorithm === 'astar'
        ? gScores[startKey] + weight * hScores[startKey]
        : 0,
  };
  const parents: Record<string, string> = {};
  const closed = new Set<string>();
  const openSet = new Set<string>([startKey]);
  const frontier: string[] = [startKey];
  const steps: SearchStep[] = [];

  let expandedCount = 0;
  let maxFrontier = 1;
  let found = false;
  let finalPath: string[] = [];

  const recordStep = (current: string | null, isFound: boolean, pathKeys: string[]) => {
    steps.push({
      stepIndex: steps.length,
      current,
      openKeys: Array.from(openSet),
      closedKeys: Array.from(closed),
      gScores: { ...gScores },
      hScores: { ...hScores },
      fScores: { ...fScores },
      parents: { ...parents },
      pathKeys,
      expandedCount,
      maxFrontier,
      found: isFound,
    });
  };

  recordStep(null, false, []);

  const dirs = [
    { dr: -1, dc: 0 },
    { dr: 0, dc: 1 },
    { dr: 1, dc: 0 },
    { dr: 0, dc: -1 },
  ];

  while (frontier.length > 0) {
    maxFrontier = Math.max(maxFrontier, frontier.length);

    let currentKey: string;
    if (algorithm === 'bfs') {
      currentKey = frontier.shift()!;
    } else if (algorithm === 'dfs') {
      currentKey = frontier.pop()!;
    } else {
      // Priority selection by fScore (tie-break by lower hScore for A*)
      let bestIdx = 0;
      for (let i = 1; i < frontier.length; i++) {
        const ki = frontier[i];
        const kb = frontier[bestIdx];
        const fi = fScores[ki] ?? Infinity;
        const fb = fScores[kb] ?? Infinity;
        if (fi < fb || (fi === fb && (hScores[ki] ?? 0) < (hScores[kb] ?? 0))) {
          bestIdx = i;
        }
      }
      currentKey = frontier.splice(bestIdx, 1)[0];
    }

    openSet.delete(currentKey);
    if (closed.has(currentKey)) continue;
    closed.add(currentKey);
    expandedCount++;

    if (currentKey === goalKey) {
      found = true;
      finalPath = reconstructPath(parents, goalKey, startKey);
      recordStep(currentKey, true, finalPath);
      break;
    }

    const cur = parseKey(currentKey);
    for (const d of dirs) {
      const nr = cur.r + d.dr;
      const nc = cur.c + d.dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      const terrain = grid[nr][nc];
      if (terrain === 'wall') continue;

      const nKey = keyOf(nr, nc);
      if (closed.has(nKey)) continue;

      const stepCost = algorithm === 'bfs' || algorithm === 'dfs' ? 1 : terrainCost(terrain);
      const tentativeG = (gScores[currentKey] ?? 0) + stepCost;

      if (algorithm === 'bfs' || algorithm === 'dfs') {
        if (!openSet.has(nKey)) {
          parents[nKey] = currentKey;
          gScores[nKey] = (gScores[currentKey] ?? 0) + terrainCost(terrain);
          hScores[nKey] = 0;
          fScores[nKey] = gScores[nKey];
          openSet.add(nKey);
          frontier.push(nKey);
        }
      } else {
        const prevG = gScores[nKey];
        if (prevG === undefined || tentativeG < prevG) {
          parents[nKey] = currentKey;
          gScores[nKey] = tentativeG;
          const h =
            algorithm === 'ucs'
              ? 0
              : computeHeuristic({ r: nr, c: nc }, goal, heuristic);
          hScores[nKey] = h;
          fScores[nKey] =
            algorithm === 'greedy'
              ? h
              : algorithm === 'ucs'
              ? tentativeG
              : Number((tentativeG + weight * h).toFixed(2));
          if (!openSet.has(nKey)) {
            openSet.add(nKey);
            frontier.push(nKey);
          }
        }
      }
    }

    recordStep(currentKey, false, []);
  }

  const runtimeMs = Number((performance.now() - t0).toFixed(2));
  const totalCost = found ? gScores[goalKey] ?? 0 : 0;

  return {
    algorithm,
    heuristic,
    weight,
    steps,
    finalPath,
    totalCost,
    nodesExpanded: expandedCount,
    maxFrontier,
    found,
    runtimeMs,
  };
}

export function runBenchmarkSuite(
  grid: CellTerrain[][],
  start: GridCoord,
  goal: GridCoord,
  heuristic: HeuristicType
): BenchmarkEntry[] {
  const configs: Array<{ algo: SearchAlgorithm; label: string; h: HeuristicType; w: number }> = [
    { algo: 'astar', label: 'A* Search', h: heuristic === 'zero' ? 'manhattan' : heuristic, w: 1 },
    { algo: 'ucs', label: 'Uniform-Cost (Dijkstra)', h: 'zero', w: 1 },
    { algo: 'greedy', label: 'Greedy Best-First', h: heuristic === 'zero' ? 'manhattan' : heuristic, w: 1 },
    { algo: 'bfs', label: 'Breadth-First (BFS)', h: 'zero', w: 1 },
    { algo: 'dfs', label: 'Depth-First (DFS)', h: 'zero', w: 1 },
  ];

  const results = configs.map((cfg) => ({
    cfg,
    res: runSearchAlgorithm(grid, start, goal, cfg.algo, cfg.h, cfg.w),
  }));

  const ucsCost = results.find((r) => r.cfg.algo === 'ucs')?.res.totalCost ?? Infinity;
  const ucsFound = results.find((r) => r.cfg.algo === 'ucs')?.res.found ?? false;

  return results.map(({ cfg, res }) => ({
    algorithm: cfg.algo,
    label: cfg.label,
    heuristic: cfg.h === 'zero' ? 'None' : cfg.h,
    found: res.found,
    nodesExpanded: res.nodesExpanded,
    pathSteps: res.found ? res.finalPath.length - 1 : 0,
    totalCost: res.totalCost,
    maxFrontier: res.maxFrontier,
    optimal: res.found && ucsFound && res.totalCost === ucsCost,
    runtimeMs: res.runtimeMs,
  }));
}
