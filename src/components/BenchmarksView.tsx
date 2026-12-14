import React, { useMemo } from 'react';
import { CheckCircle2, Download, AlertTriangle } from 'lucide-react';
import {
  AdversarialEvaluation,
  BenchmarkEntry,
  CellTerrain,
  GridCoord,
  HeuristicType,
  MdpSnapshot,
} from '../types/ai';
import { runBenchmarkSuite } from '../algorithms/pathfinding';
import { Board, runAdversarialSearch } from '../algorithms/adversarial';

interface BenchmarksViewProps {
  grid: CellTerrain[][];
  start: GridCoord;
  goal: GridCoord;
  heuristic: HeuristicType;
  board: Board;
  mdpSnapshot: MdpSnapshot;
  gamma: number;
  livingReward: number;
  slipNoise: number;
  onExportReport: () => void;
}

export const BenchmarksView: React.FC<BenchmarksViewProps> = ({
  grid,
  start,
  goal,
  heuristic,
  board,
  mdpSnapshot,
  gamma,
  livingReward,
  slipNoise,
  onExportReport,
}) => {
  const searchBenchmarks: BenchmarkEntry[] = useMemo(
    () => runBenchmarkSuite(grid, start, goal, heuristic),
    [grid, start, goal, heuristic]
  );

  const adversarialComparison = useMemo(() => {
    const depths = [1, 2, 3, 4];
    return depths.map((d) => {
      const mm = runAdversarialSearch(board, d, 'minimax', false, 2);
      const abUnordered = runAdversarialSearch(board, d, 'alphabeta', false, 2);
      const abOrdered = runAdversarialSearch(board, d, 'alphabeta', true, 2);
      const savings =
        mm.nodesEvaluated > 0
          ? Math.round((1 - abOrdered.nodesEvaluated / mm.nodesEvaluated) * 100)
          : 0;
      return {
        depth: d,
        minimaxNodes: mm.nodesEvaluated,
        abUnorderedNodes: abUnordered.nodesEvaluated,
        abOrderedNodes: abOrdered.nodesEvaluated,
        abOrderedTime: abOrdered.runtimeMs,
        savings,
      };
    });
  }, [board]);

  const maxExpanded = Math.max(1, ...searchBenchmarks.map((b) => b.nodesExpanded));

  return (
    <div className="space-y-6">
      {/* Header action strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Empirical Benchmark & Lab Report Suite
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Live comparative measurements executed directly against your current grid map, Connect-4 board, and MDP configuration
          </p>
        </div>

        <button
          type="button"
          onClick={onExportReport}
          className="px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Download Markdown Lab Report
        </button>
      </div>

      {/* Table 1: Classical Search Comparison */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              1. State-Space Search Benchmark (Current Grid)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Start ({start.r}, {start.c}) to Goal ({goal.r}, {goal.c}) · Heuristic:{' '}
              {heuristic === 'zero' ? 'manhattan (defaulted for comparison)' : heuristic}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">Algorithm</th>
                <th className="py-2.5 px-4">Heuristic</th>
                <th className="py-2.5 px-4 text-right">Nodes Expanded</th>
                <th className="py-2.5 px-4 w-40">Expansion Ratio</th>
                <th className="py-2.5 px-4 text-right">Path Steps</th>
                <th className="py-2.5 px-4 text-right">Total Cost</th>
                <th className="py-2.5 px-4 text-right">Peak Frontier</th>
                <th className="py-2.5 px-4">Optimality</th>
                <th className="py-2.5 px-4 text-right">Runtime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {searchBenchmarks.map((row) => (
                <tr key={row.algorithm} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-semibold text-slate-900">{row.label}</td>
                  <td className="py-3 px-4 font-mono text-slate-600">{row.heuristic}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                    {row.nodesExpanded}
                  </td>
                  <td className="py-3 px-4">
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#0284C7] rounded-full"
                        style={{
                          width: `${Math.round((row.nodesExpanded / maxExpanded) * 100)}%`,
                        }}
                      />
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {row.found ? row.pathSteps : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {row.found ? row.totalCost : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {row.maxFrontier}
                  </td>
                  <td className="py-3 px-4">
                    {row.optimal ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Optimal
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {row.found ? 'Suboptimal' : 'Unreachable'}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                    {row.runtimeMs.toFixed(2)} ms
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Table 2: Adversarial Pruning Scaling + MDP Snapshot Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              2. Adversarial Branching Scaling: Minimax vs. Alpha-Beta (Current Board)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Measures how center-first move ordering compounds Alpha-Beta pruning across depths 1–4
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Depth (d)</th>
                  <th className="py-2.5 px-4 text-right">Minimax Nodes</th>
                  <th className="py-2.5 px-4 text-right">α-β (Unordered)</th>
                  <th className="py-2.5 px-4 text-right">α-β (Ordered)</th>
                  <th className="py-2.5 px-4 text-right">Pruning Reduction</th>
                  <th className="py-2.5 px-4 text-right">Runtime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {adversarialComparison.map((row) => (
                  <tr key={row.depth} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                      Ply {row.depth}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.minimaxNodes.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.abUnorderedNodes.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0284C7]">
                      {row.abOrderedNodes.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {row.savings}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                      {row.abOrderedTime.toFixed(2)} ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            3. MDP Convergence Telemetry
          </h3>
          <div className="space-y-2.5 pt-1 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Bellman Iterations</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {mdpSnapshot.iteration}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Final Residual (Δ)</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {mdpSnapshot.delta.toFixed(5)}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Discount Factor (γ)</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {gamma.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Living Reward R(s)</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {livingReward.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-500">Transition Noise</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {(slipNoise * 100).toFixed(0)}%
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
