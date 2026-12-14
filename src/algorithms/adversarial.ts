import {
  AdversarialEvaluation,
  AdversarialMode,
  GameTreeNode,
  Player,
} from '../types/ai';

export const C4_ROWS = 6;
export const C4_COLS = 7;

export type Board = (Player | 0)[][];

export function createEmptyBoard(): Board {
  return Array.from({ length: C4_ROWS }, () => Array(C4_COLS).fill(0));
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => [...row]);
}

export function getDropRow(board: Board, col: number): number {
  for (let r = C4_ROWS - 1; r >= 0; r--) {
    if (board[r][col] === 0) return r;
  }
  return -1;
}

export function getValidColumns(board: Board, ordered: boolean): number[] {
  const order = ordered ? [3, 2, 4, 1, 5, 0, 6] : [0, 1, 2, 3, 4, 5, 6];
  return order.filter((c) => board[0][c] === 0);
}

export function checkWinner(
  board: Board
): { winner: Player | 'draw' | null; line: Array<[number, number]> } {
  const dirs: Array<[number, number]> = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c < C4_COLS; c++) {
      const p = board[r][c];
      if (p === 0) continue;
      for (const [dr, dc] of dirs) {
        const line: Array<[number, number]> = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= C4_ROWS || nc < 0 || nc >= C4_COLS || board[nr][nc] !== p) {
            break;
          }
          line.push([nr, nc]);
        }
        if (line.length === 4) {
          return { winner: p, line };
        }
      }
    }
  }

  const full = board[0].every((cell) => cell !== 0);
  if (full) return { winner: 'draw', line: [] };
  return { winner: null, line: [] };
}

function scoreWindow(window: number[], aiPlayer: Player): number {
  const opp: Player = aiPlayer === 2 ? 1 : 2;
  let aiCount = 0;
  let oppCount = 0;
  let emptyCount = 0;

  for (const cell of window) {
    if (cell === aiPlayer) aiCount++;
    else if (cell === opp) oppCount++;
    else emptyCount++;
  }

  if (aiCount === 4) return 10000;
  if (oppCount === 4) return -10000;
  if (aiCount === 3 && emptyCount === 1) return 12;
  if (aiCount === 2 && emptyCount === 2) return 3;
  if (oppCount === 3 && emptyCount === 1) return -18;
  if (oppCount === 2 && emptyCount === 2) return -2;
  return 0;
}

export function evaluateBoard(board: Board, aiPlayer: Player = 2): number {
  let score = 0;

  // Center column preference heuristic
  const centerCol = Math.floor(C4_COLS / 2);
  let centerCount = 0;
  for (let r = 0; r < C4_ROWS; r++) {
    if (board[r][centerCol] === aiPlayer) centerCount++;
  }
  score += centerCount * 4;

  // Horizontal
  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c <= C4_COLS - 4; c++) {
      score += scoreWindow(
        [board[r][c], board[r][c + 1], board[r][c + 2], board[r][c + 3]],
        aiPlayer
      );
    }
  }

  // Vertical
  for (let c = 0; c < C4_COLS; c++) {
    for (let r = 0; r <= C4_ROWS - 4; r++) {
      score += scoreWindow(
        [board[r][c], board[r + 1][c], board[r + 2][c], board[r + 3][c]],
        aiPlayer
      );
    }
  }

  // Positive diagonal
  for (let r = 0; r <= C4_ROWS - 4; r++) {
    for (let c = 0; c <= C4_COLS - 4; c++) {
      score += scoreWindow(
        [board[r][c], board[r + 1][c + 1], board[r + 2][c + 2], board[r + 3][c + 3]],
        aiPlayer
      );
    }
  }

  // Negative diagonal
  for (let r = 3; r < C4_ROWS; r++) {
    for (let c = 0; c <= C4_COLS - 4; c++) {
      score += scoreWindow(
        [board[r][c], board[r - 1][c + 1], board[r - 2][c + 2], board[r - 3][c + 3]],
        aiPlayer
      );
    }
  }

  return score;
}

export function runAdversarialSearch(
  board: Board,
  depth: number,
  mode: AdversarialMode,
  moveOrdering: boolean,
  aiPlayer: Player = 2
): AdversarialEvaluation {
  const t0 = performance.now();
  const oppPlayer: Player = aiPlayer === 2 ? 1 : 2;

  let nodesEvaluated = 0;
  let branchesPruned = 0;
  let nodeCounter = 0;

  const CAPTURE_TREE_DEPTH = 2; // Capture root + depth 1 + depth 2 for legible inspector

  function search(
    state: Board,
    d: number,
    alpha: number,
    beta: number,
    maximizing: boolean,
    moveCol: number | null,
    ply: number
  ): { score: number; col: number; treeNode: GameTreeNode | null } {
    const captureThis = ply <= CAPTURE_TREE_DEPTH;
    const nodeId = `n-${nodeCounter++}`;
    const validCols = getValidColumns(state, moveOrdering);
    const { winner } = checkWinner(state);

    nodesEvaluated++;

    if (winner === aiPlayer) {
      const val = 100000 + d * 100;
      return {
        score: val,
        col: moveCol ?? -1,
        treeNode: captureThis
          ? {
              id: nodeId,
              moveCol,
              depth: ply,
              nodeType: maximizing ? 'MAX' : 'MIN',
              score: val,
              alpha,
              beta,
              pruned: false,
              isPV: false,
              children: [],
            }
          : null,
      };
    }

    if (winner === oppPlayer) {
      const val = -100000 - d * 100;
      return {
        score: val,
        col: moveCol ?? -1,
        treeNode: captureThis
          ? {
              id: nodeId,
              moveCol,
              depth: ply,
              nodeType: maximizing ? 'MAX' : 'MIN',
              score: val,
              alpha,
              beta,
              pruned: false,
              isPV: false,
              children: [],
            }
          : null,
      };
    }

    if (winner === 'draw' || d === 0 || validCols.length === 0) {
      const val = winner === 'draw' ? 0 : evaluateBoard(state, aiPlayer);
      return {
        score: val,
        col: moveCol ?? -1,
        treeNode: captureThis
          ? {
              id: nodeId,
              moveCol,
              depth: ply,
              nodeType: maximizing ? 'MAX' : 'MIN',
              score: val,
              alpha,
              beta,
              pruned: false,
              isPV: false,
              children: [],
            }
          : null,
      };
    }

    const children: GameTreeNode[] = [];
    let bestCol = validCols[0];
    let bestVal = maximizing ? -Infinity : Infinity;
    let curAlpha = alpha;
    let curBeta = beta;
    let prunedRest = false;

    for (let i = 0; i < validCols.length; i++) {
      const col = validCols[i];
      if (prunedRest) {
        branchesPruned++;
        if (captureThis && ply + 1 <= CAPTURE_TREE_DEPTH) {
          children.push({
            id: `n-${nodeCounter++}`,
            moveCol: col,
            depth: ply + 1,
            nodeType: maximizing ? 'MIN' : 'MAX',
            score: null,
            alpha: curAlpha,
            beta: curBeta,
            pruned: true,
            isPV: false,
            children: [],
          });
        }
        continue;
      }

      const row = getDropRow(state, col);
      state[row][col] = maximizing ? aiPlayer : oppPlayer;
      const res = search(state, d - 1, curAlpha, curBeta, !maximizing, col, ply + 1);
      state[row][col] = 0;

      if (res.treeNode && captureThis) {
        children.push(res.treeNode);
      }

      if (maximizing) {
        if (res.score > bestVal) {
          bestVal = res.score;
          bestCol = col;
        }
        if (mode === 'alphabeta') {
          curAlpha = Math.max(curAlpha, bestVal);
          if (curAlpha >= curBeta) {
            prunedRest = true;
          }
        }
      } else {
        if (res.score < bestVal) {
          bestVal = res.score;
          bestCol = col;
        }
        if (mode === 'alphabeta') {
          curBeta = Math.min(curBeta, bestVal);
          if (curAlpha >= curBeta) {
            prunedRest = true;
          }
        }
      }
    }

    if (captureThis) {
      children.forEach((ch) => {
        if (ch.moveCol === bestCol && !ch.pruned) {
          ch.isPV = true;
        }
      });
    }

    return {
      score: bestVal,
      col: bestCol,
      treeNode: captureThis
        ? {
            id: nodeId,
            moveCol,
            depth: ply,
            nodeType: maximizing ? 'MAX' : 'MIN',
            score: bestVal,
            alpha: curAlpha,
            beta: curBeta,
            pruned: false,
            isPV: ply === 0,
            children,
          }
        : null,
    };
  }

  const working = cloneBoard(board);
  const rootResult = search(working, depth, -Infinity, Infinity, true, null, 0);

  // Build per-column scores sorted 0..6
  const scoreMap = new Map<number, number | null>();
  rootResult.treeNode?.children.forEach((ch) => {
    if (ch.moveCol !== null) {
      scoreMap.set(ch.moveCol, ch.score);
    }
  });

  const columnScores = Array.from({ length: C4_COLS }, (_, col) => ({
    col,
    valid: board[0][col] === 0,
    score: scoreMap.has(col) ? scoreMap.get(col)! : null,
  }));

  // Theoretical worst-case branching factor 7^d cumulative nodes
  let theoreticalNodes = 0;
  const branching = Math.max(1, getValidColumns(board, false).length);
  for (let i = 0; i <= depth; i++) {
    theoreticalNodes += Math.pow(branching, i);
  }

  return {
    bestCol: rootResult.col,
    bestScore: rootResult.score,
    nodesEvaluated,
    branchesPruned,
    theoreticalNodes,
    runtimeMs: Number((performance.now() - t0).toFixed(2)),
    tree: rootResult.treeNode ?? {
      id: 'root',
      moveCol: null,
      depth: 0,
      nodeType: 'MAX',
      score: rootResult.score,
      alpha: -Infinity,
      beta: Infinity,
      pruned: false,
      isPV: true,
      children: [],
    },
    columnScores,
  };
}
