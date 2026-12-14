import { MdpAction, MdpCell, MdpCellKind, MdpSnapshot } from '../types/ai';

export const MDP_ROWS = 5;
export const MDP_COLS = 7;

export function createMdpPreset(
  preset: 'cliff' | 'discount' | 'bottleneck'
): MdpCell[][] {
  const grid: MdpCell[][] = Array.from({ length: MDP_ROWS }, (_, r) =>
    Array.from({ length: MDP_COLS }, (_, c) => ({
      r,
      c,
      kind: 'normal' as MdpCellKind,
    }))
  );

  if (preset === 'cliff') {
    grid[0][6] = { r: 0, c: 6, kind: 'goal', terminalReward: 1.0 };
    grid[1][6] = { r: 1, c: 6, kind: 'pit', terminalReward: -1.0 };
    grid[1][2] = { r: 1, c: 2, kind: 'wall' };
    grid[2][2] = { r: 2, c: 2, kind: 'wall' };
    grid[3][4] = { r: 3, c: 4, kind: 'wall' };
    grid[4][2] = { r: 4, c: 2, kind: 'pit', terminalReward: -1.0 };
    grid[4][3] = { r: 4, c: 3, kind: 'pit', terminalReward: -1.0 };
    grid[4][4] = { r: 4, c: 4, kind: 'pit', terminalReward: -1.0 };
    return grid;
  }

  if (preset === 'discount') {
    // Near subgoal (+0.35) vs distant high goal (+1.0): low gamma prefers near subgoal
    grid[4][0] = { r: 4, c: 0, kind: 'normal' };
    grid[2][1] = { r: 2, c: 1, kind: 'subgoal', terminalReward: 0.35 };
    grid[0][6] = { r: 0, c: 6, kind: 'goal', terminalReward: 1.0 };
    grid[1][3] = { r: 1, c: 3, kind: 'wall' };
    grid[2][3] = { r: 2, c: 3, kind: 'wall' };
    grid[3][3] = { r: 3, c: 3, kind: 'wall' };
    grid[1][5] = { r: 1, c: 5, kind: 'pit', terminalReward: -1.0 };
    return grid;
  }

  // Stochastic bottleneck: narrow bridge flanked by pits
  grid[0][6] = { r: 0, c: 6, kind: 'goal', terminalReward: 1.0 };
  grid[1][3] = { r: 1, c: 3, kind: 'pit', terminalReward: -1.0 };
  grid[3][3] = { r: 3, c: 3, kind: 'pit', terminalReward: -1.0 };
  grid[0][3] = { r: 0, c: 3, kind: 'wall' };
  grid[4][3] = { r: 4, c: 3, kind: 'wall' };
  grid[2][5] = { r: 2, c: 5, kind: 'wall' };
  return grid;
}

export function createInitialMdpSnapshot(grid: MdpCell[][]): MdpSnapshot {
  const values = grid.map((row) =>
    row.map((cell) => {
      if (cell.kind === 'goal' || cell.kind === 'pit' || cell.kind === 'subgoal') {
        return cell.terminalReward ?? 0;
      }
      return 0;
    })
  );

  const policy: (MdpAction | null)[][] = grid.map((row) =>
    row.map(() => null)
  );

  return {
    iteration: 0,
    delta: 0,
    values,
    policy,
    deltaHistory: [],
    converged: false,
  };
}

const ACTION_DELTAS: Record<MdpAction, { dr: number; dc: number }> = {
  U: { dr: -1, dc: 0 },
  D: { dr: 1, dc: 0 },
  L: { dr: 0, dc: -1 },
  R: { dr: 0, dc: 1 },
};

const PERPENDICULAR: Record<MdpAction, [MdpAction, MdpAction]> = {
  U: ['L', 'R'],
  D: ['L', 'R'],
  L: ['U', 'D'],
  R: ['U', 'D'],
};

const ALL_ACTIONS: MdpAction[] = ['U', 'R', 'D', 'L'];

function transitionOutcome(
  grid: MdpCell[][],
  r: number,
  c: number,
  action: MdpAction
): { nr: number; nc: number } {
  const d = ACTION_DELTAS[action];
  const nr = r + d.dr;
  const nc = c + d.dc;
  if (
    nr < 0 ||
    nr >= grid.length ||
    nc < 0 ||
    nc >= grid[0].length ||
    grid[nr][nc].kind === 'wall'
  ) {
    return { nr: r, nc: c };
  }
  return { nr, nc };
}

export function stepValueIteration(
  grid: MdpCell[][],
  prev: MdpSnapshot,
  gamma: number,
  livingReward: number,
  slipNoise: number
): MdpSnapshot {
  const rows = grid.length;
  const cols = grid[0].length;
  const nextValues: number[][] = Array.from({ length: rows }, () =>
    Array(cols).fill(0)
  );
  const nextPolicy: (MdpAction | null)[][] = Array.from({ length: rows }, () =>
    Array(cols).fill(null)
  );

  let maxDelta = 0;
  const pIntended = Math.max(0, 1 - slipNoise);
  const pSlipSide = slipNoise / 2;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = grid[r][c];
      if (cell.kind === 'wall') {
        nextValues[r][c] = 0;
        nextPolicy[r][c] = null;
        continue;
      }
      if (cell.kind === 'goal' || cell.kind === 'pit' || cell.kind === 'subgoal') {
        nextValues[r][c] = cell.terminalReward ?? 0;
        nextPolicy[r][c] = null;
        continue;
      }

      let bestQ = -Infinity;
      let bestAction: MdpAction = 'R';

      for (const action of ALL_ACTIONS) {
        const [perp1, perp2] = PERPENDICULAR[action];
        const outcomes = [
          { prob: pIntended, pos: transitionOutcome(grid, r, c, action) },
          { prob: pSlipSide, pos: transitionOutcome(grid, r, c, perp1) },
          { prob: pSlipSide, pos: transitionOutcome(grid, r, c, perp2) },
        ];

        let qVal = 0;
        for (const out of outcomes) {
          const targetCell = grid[out.pos.nr][out.pos.nc];
          const isTerminal =
            targetCell.kind === 'goal' ||
            targetCell.kind === 'pit' ||
            targetCell.kind === 'subgoal';
          const futureVal = isTerminal
            ? targetCell.terminalReward ?? 0
            : prev.values[out.pos.nr][out.pos.nc];
          const immediate = isTerminal ? 0 : livingReward;
          qVal += out.prob * (immediate + gamma * futureVal);
        }

        if (qVal > bestQ + 1e-9) {
          bestQ = qVal;
          bestAction = action;
        }
      }

      nextValues[r][c] = Number(bestQ.toFixed(4));
      nextPolicy[r][c] = bestAction;
      maxDelta = Math.max(maxDelta, Math.abs(nextValues[r][c] - prev.values[r][c]));
    }
  }

  const roundedDelta = Number(maxDelta.toFixed(5));
  return {
    iteration: prev.iteration + 1,
    delta: roundedDelta,
    values: nextValues,
    policy: nextPolicy,
    deltaHistory: [...prev.deltaHistory.slice(-49), roundedDelta],
    converged: roundedDelta < 0.0005,
  };
}

export function runValueIterationToConvergence(
  grid: MdpCell[][],
  current: MdpSnapshot,
  gamma: number,
  livingReward: number,
  slipNoise: number,
  maxIterations = 80
): MdpSnapshot {
  let state = current;
  for (let i = 0; i < maxIterations; i++) {
    state = stepValueIteration(grid, state, gamma, livingReward, slipNoise);
    if (state.converged) break;
  }
  return state;
}
