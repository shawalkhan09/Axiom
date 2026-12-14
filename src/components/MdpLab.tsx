import React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Play,
  RotateCcw,
  StepForward,
  AlertTriangle,
} from 'lucide-react';
import { MdpAction, MdpCell, MdpCellKind, MdpSnapshot } from '../types/ai';
import {
  createInitialMdpSnapshot,
  createMdpPreset,
  runValueIterationToConvergence,
  stepValueIteration,
} from '../algorithms/mdp';

interface MdpLabProps {
  grid: MdpCell[][];
  setGrid: React.Dispatch<React.SetStateAction<MdpCell[][]>>;
  snapshot: MdpSnapshot;
  setSnapshot: React.Dispatch<React.SetStateAction<MdpSnapshot>>;
  gamma: number;
  setGamma: (g: number) => void;
  livingReward: number;
  setLivingReward: (r: number) => void;
  slipNoise: number;
  setSlipNoise: (n: number) => void;
  onAnalyze: () => void;
}

const NEXT_KIND: Record<MdpCellKind, MdpCellKind> = {
  normal: 'wall',
  wall: 'pit',
  pit: 'goal',
  goal: 'subgoal',
  subgoal: 'normal',
};

function renderPolicyArrow(action: MdpAction | null) {
  switch (action) {
    case 'U':
      return <ArrowUp className="w-4 h-4 text-slate-800" />;
    case 'D':
      return <ArrowDown className="w-4 h-4 text-slate-800" />;
    case 'L':
      return <ArrowLeft className="w-4 h-4 text-slate-800" />;
    case 'R':
      return <ArrowRight className="w-4 h-4 text-slate-800" />;
    default:
      return null;
  }
}

export const MdpLab: React.FC<MdpLabProps> = ({
  grid,
  setGrid,
  snapshot,
  setSnapshot,
  gamma,
  setGamma,
  livingReward,
  setLivingReward,
  slipNoise,
  setSlipNoise,
  onAnalyze,
}) => {
  const handleCellCycle = (r: number, c: number) => {
    const nextGrid = grid.map((row) => row.map((cell) => ({ ...cell })));
    const cur = nextGrid[r][c];
    const nextKind = NEXT_KIND[cur.kind];
    nextGrid[r][c] = {
      r,
      c,
      kind: nextKind,
      terminalReward:
        nextKind === 'goal'
          ? 1.0
          : nextKind === 'pit'
          ? -1.0
          : nextKind === 'subgoal'
          ? 0.35
          : undefined,
    };
    setGrid(nextGrid);
    setSnapshot(createInitialMdpSnapshot(nextGrid));
  };

  const handleLoadPreset = (preset: 'cliff' | 'discount' | 'bottleneck') => {
    const nextGrid = createMdpPreset(preset);
    setGrid(nextGrid);
    const init = createInitialMdpSnapshot(nextGrid);
    setSnapshot(
      runValueIterationToConvergence(nextGrid, init, gamma, livingReward, slipNoise)
    );
  };

  const handleStep = () => {
    setSnapshot((prev) =>
      stepValueIteration(grid, prev, gamma, livingReward, slipNoise)
    );
  };

  const handleConverge = () => {
    setSnapshot((prev) =>
      runValueIterationToConvergence(grid, prev, gamma, livingReward, slipNoise)
    );
  };

  const handleReset = () => {
    setSnapshot(createInitialMdpSnapshot(grid));
  };

  const recomputeWithParams = (g: number, lr: number, sn: number) => {
    const init = createInitialMdpSnapshot(grid);
    setSnapshot(runValueIterationToConvergence(grid, init, g, lr, sn));
  };

  // Build SVG polyline points for Bellman Residual history
  const residualPoints = snapshot.deltaHistory;
  const maxResidual = Math.max(0.01, ...residualPoints);

  return (
    <div className="space-y-6">
      {/* Top 4-column telemetry */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Bellman Iteration (k)</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {snapshot.iteration}
          </div>
          <div className="mt-1 text-xs text-slate-500">Value Iteration backups</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Max Bellman Residual</div>
          <div className="mt-1 text-2xl font-semibold text-[#0284C7] font-mono tabular-nums">
            {snapshot.delta.toFixed(4)}
          </div>
          <div className="mt-1 text-xs text-slate-500">max |V_k+1(s) - V_k(s)|</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Contraction Factor</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            γ = {gamma.toFixed(2)}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Slip p = {(slipNoise * 100).toFixed(0)}% · R(s) = {livingReward.toFixed(2)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Convergence Status</div>
          <div className="mt-1.5 flex items-center gap-2">
            {snapshot.converged ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-sm font-semibold text-emerald-700">
                  Policy Converged
                </span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="text-sm font-semibold text-amber-700">
                  {snapshot.iteration === 0 ? 'Initialized V₀ = 0' : 'Iterating'}
                </span>
              </>
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500">Threshold ε = 0.0005</div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Gridworld Stage */}
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Stochastic MDP Gridworld & Optimal Policy π*(s)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any cell to cycle: Open → Wall → Pit (-1.0) → Goal (+1.0) → Subgoal (+0.35)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleLoadPreset('cliff')}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Cliff & Pit
              </button>
              <button
                type="button"
                onClick={() => handleLoadPreset('discount')}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Discount Horizon
              </button>
              <button
                type="button"
                onClick={() => handleLoadPreset('bottleneck')}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Stochastic Bridge
              </button>
            </div>
          </div>

          {/* 5x7 Gridworld */}
          <div className="grid grid-cols-7 gap-2 bg-slate-100 p-3 rounded-xl border border-slate-200">
            {grid.map((row, r) =>
              row.map((cell, c) => {
                const v = snapshot.values[r]?.[c] ?? 0;
                const action = snapshot.policy[r]?.[c] ?? null;

                let bgStyle = 'bg-white border-slate-200';
                if (cell.kind === 'wall') {
                  bgStyle = 'bg-slate-800 border-slate-900 text-slate-400';
                } else if (cell.kind === 'goal') {
                  bgStyle = 'bg-emerald-600 border-emerald-700 text-white';
                } else if (cell.kind === 'subgoal') {
                  bgStyle = 'bg-sky-600 border-sky-700 text-white';
                } else if (cell.kind === 'pit') {
                  bgStyle = 'bg-rose-600 border-rose-700 text-white';
                } else {
                  if (v > 0.45) bgStyle = 'bg-emerald-100 border-emerald-300 text-slate-900';
                  else if (v > 0.15) bgStyle = 'bg-emerald-50 border-emerald-200 text-slate-900';
                  else if (v < -0.2) bgStyle = 'bg-rose-100 border-rose-300 text-slate-900';
                  else if (v < 0) bgStyle = 'bg-rose-50 border-rose-200 text-slate-900';
                }

                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    onClick={() => handleCellCycle(r, c)}
                    className={`aspect-square rounded-lg border p-1.5 flex flex-col items-center justify-between transition-colors ${bgStyle}`}
                  >
                    <span className="text-[10px] font-medium opacity-80 self-start">
                      {cell.kind === 'wall'
                        ? 'WALL'
                        : cell.kind === 'goal'
                        ? 'GOAL'
                        : cell.kind === 'pit'
                        ? 'PIT'
                        : cell.kind === 'subgoal'
                        ? 'SUB'
                        : ''}
                    </span>

                    <div className="flex-1 flex items-center justify-center">
                      {cell.kind === 'normal' && renderPolicyArrow(action)}
                    </div>

                    <span className="text-xs font-mono font-semibold tabular-nums">
                      {cell.kind === 'wall' ? '—' : v.toFixed(2)}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* Iteration Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleStep}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <StepForward className="w-3.5 h-3.5" />
                Step Bellman Backup (+1)
              </button>
              <button
                type="button"
                onClick={handleConverge}
                className="px-3.5 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                Run to Convergence
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="px-3 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset V₀ = 0
              </button>
            </div>

            <div className="text-xs font-mono text-slate-600">
              V*(s) = max_a Σ P(s&apos;|s,a)[R + γ·V*(s&apos;)]
            </div>
          </div>
        </div>

        {/* Right: MDP Parameters & Residual Convergence Plot */}
        <div className="xl:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">MDP Hyperparameters</h3>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="mdp-gamma" className="font-medium text-slate-700">
                  Discount Factor (γ)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {gamma.toFixed(2)}
                </span>
              </div>
              <input
                id="mdp-gamma"
                type="range"
                min={0.1}
                max={0.99}
                step={0.01}
                value={gamma}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setGamma(val);
                  recomputeWithParams(val, livingReward, slipNoise);
                }}
                className="w-full accent-[#0284C7]"
              />
              <div className="flex justify-between text-[11px] text-slate-500 mt-0.5">
                <span>0.10 (Myopic)</span>
                <span>0.99 (Far-sighted)</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="mdp-living" className="font-medium text-slate-700">
                  Living Reward R(s)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {livingReward.toFixed(2)}
                </span>
              </div>
              <input
                id="mdp-living"
                type="range"
                min={-0.4}
                max={0.05}
                step={0.01}
                value={livingReward}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setLivingReward(val);
                  recomputeWithParams(gamma, val, slipNoise);
                }}
                className="w-full accent-[#0284C7]"
              />
              <div className="flex justify-between text-[11px] text-slate-500 mt-0.5">
                <span>-0.40 (Urgent exit)</span>
                <span>+0.05 (Cautious)</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <label htmlFor="mdp-noise" className="font-medium text-slate-700">
                  Transition Slip Noise
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {(slipNoise * 100).toFixed(0)}%
                </span>
              </div>
              <input
                id="mdp-noise"
                type="range"
                min={0}
                max={0.4}
                step={0.05}
                value={slipNoise}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setSlipNoise(val);
                  recomputeWithParams(gamma, livingReward, val);
                }}
                className="w-full accent-[#0284C7]"
              />
              <div className="flex justify-between text-[11px] text-slate-500 mt-0.5">
                <span>0% (Deterministic)</span>
                <span>40% (High risk)</span>
              </div>
            </div>
          </div>

          {/* Bellman Residual Convergence Curve */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Bellman Residual Curve
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {residualPoints.length} backups
              </span>
            </div>

            <div className="h-32 bg-slate-50 border border-slate-200 rounded-lg p-2 flex items-center justify-center">
              {residualPoints.length < 2 ? (
                <span className="text-xs text-slate-500">
                  Step or run Value Iteration to plot contraction residuals
                </span>
              ) : (
                <svg viewBox="0 0 280 96" className="w-full h-full overflow-visible">
                  <line x1="0" y1="88" x2="280" y2="88" stroke="#CBD5E1" strokeWidth="1" />
                  <line x1="0" y1="8" x2="0" y2="88" stroke="#CBD5E1" strokeWidth="1" />
                  <polyline
                    fill="none"
                    stroke="#0284C7"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={residualPoints
                      .map((val, idx) => {
                        const x =
                          residualPoints.length <= 1
                            ? 0
                            : (idx / (residualPoints.length - 1)) * 272 + 4;
                        const y = 84 - (val / maxResidual) * 72;
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ')}
                  />
                </svg>
              )}
            </div>

            <button
              type="button"
              onClick={onAnalyze}
              className="w-full py-2 px-4 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors"
            >
              Explain Optimal Policy & Contraction
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
