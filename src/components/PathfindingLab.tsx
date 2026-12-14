import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Flag,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  AlertTriangle,
} from 'lucide-react';
import {
  CellTerrain,
  GridCoord,
  HeuristicType,
  SearchAlgorithm,
  SearchResult,
} from '../types/ai';
import {
  GRID_COLS,
  GRID_ROWS,
  createPresetGrid,
  keyOf,
  runSearchAlgorithm,
  terrainCost,
} from '../algorithms/pathfinding';

type BrushTool = 'wall' | 'mud' | 'water' | 'open' | 'start' | 'goal';

interface PathfindingLabProps {
  grid: CellTerrain[][];
  setGrid: React.Dispatch<React.SetStateAction<CellTerrain[][]>>;
  start: GridCoord;
  setStart: React.Dispatch<React.SetStateAction<GridCoord>>;
  goal: GridCoord;
  setGoal: React.Dispatch<React.SetStateAction<GridCoord>>;
  algorithm: SearchAlgorithm;
  setAlgorithm: (a: SearchAlgorithm) => void;
  heuristic: HeuristicType;
  setHeuristic: (h: HeuristicType) => void;
  weight: number;
  setWeight: (w: number) => void;
  result: SearchResult;
  onAnalyze: () => void;
}

const ALGO_OPTIONS: Array<{ id: SearchAlgorithm; label: string; short: string }> = [
  { id: 'astar', label: 'A* Search', short: 'f = g + w·h' },
  { id: 'ucs', label: 'Uniform-Cost (UCS)', short: 'f = g(n)' },
  { id: 'greedy', label: 'Greedy Best-First', short: 'f = h(n)' },
  { id: 'bfs', label: 'Breadth-First (BFS)', short: 'FIFO Queue' },
  { id: 'dfs', label: 'Depth-First (DFS)', short: 'LIFO Stack' },
];

const HEURISTIC_OPTIONS: Array<{ id: HeuristicType; label: string }> = [
  { id: 'manhattan', label: 'Manhattan L1' },
  { id: 'euclidean', label: 'Euclidean L2' },
  { id: 'chebyshev', label: 'Chebyshev L∞' },
  { id: 'zero', label: 'Zero (h = 0)' },
];

export const PathfindingLab: React.FC<PathfindingLabProps> = ({
  grid,
  setGrid,
  start,
  setStart,
  goal,
  setGoal,
  algorithm,
  setAlgorithm,
  heuristic,
  setHeuristic,
  weight,
  setWeight,
  result,
  onAnalyze,
}) => {
  const [brush, setBrush] = useState<BrushTool>('wall');
  const [isDrawing, setIsDrawing] = useState(false);
  const [stepIdx, setStepIdx] = useState<number>(result.steps.length - 1);
  const [playing, setPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(45);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  // Jump to end whenever search parameters/grid change unless user explicitly steps
  useEffect(() => {
    setPlaying(false);
    setStepIdx(Math.max(0, result.steps.length - 1));
  }, [result]);

  useEffect(() => {
    if (!playing) return;
    if (stepIdx >= result.steps.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIdx((prev) => Math.min(result.steps.length - 1, prev + 1));
    }, speedMs);
    return () => window.clearTimeout(timer);
  }, [playing, stepIdx, result.steps.length, speedMs]);

  useEffect(() => {
    const stopDrawing = () => setIsDrawing(false);
    window.addEventListener('mouseup', stopDrawing);
    return () => window.removeEventListener('mouseup', stopDrawing);
  }, []);

  const currentStep = result.steps[Math.min(stepIdx, result.steps.length - 1)] ?? result.steps[0];

  const openSet = useMemo(() => new Set(currentStep?.openKeys ?? []), [currentStep]);
  const closedSet = useMemo(() => new Set(currentStep?.closedKeys ?? []), [currentStep]);
  const pathSet = useMemo(() => new Set(currentStep?.pathKeys ?? []), [currentStep]);

  const applyBrush = (r: number, c: number) => {
    const isStart = r === start.r && c === start.c;
    const isGoal = r === goal.r && c === goal.c;

    if (brush === 'start') {
      if (!isGoal && grid[r][c] !== 'wall') setStart({ r, c });
      return;
    }
    if (brush === 'goal') {
      if (!isStart && grid[r][c] !== 'wall') setGoal({ r, c });
      return;
    }
    if (isStart || isGoal) return;

    setGrid((prev) => {
      if (prev[r][c] === brush) return prev;
      const next = prev.map((row) => [...row]);
      next[r][c] = brush;
      return next;
    });
  };

  const loadPreset = (preset: 'trap' | 'weighted' | 'maze') => {
    const next = createPresetGrid(preset);
    setGrid(next.grid);
    setStart(next.start);
    setGoal(next.goal);
  };

  const clearWalls = () => {
    setGrid(
      Array.from({ length: GRID_ROWS }, () =>
        Array.from({ length: GRID_COLS }, () => 'open' as CellTerrain)
      )
    );
  };

  const inspectedKey = hoveredKey ?? currentStep?.current ?? keyOf(start.r, start.c);
  const inspectedCoord = inspectedKey.split(',').map(Number);
  const inspectedTerrain =
    grid[inspectedCoord[0]]?.[inspectedCoord[1]] ?? 'open';
  const inspectedG = currentStep?.gScores[inspectedKey];
  const inspectedH = currentStep?.hScores[inspectedKey];
  const inspectedF = currentStep?.fScores[inspectedKey];

  const isAdmissible =
    algorithm === 'astar' && weight === 1 && heuristic !== 'zero';
  const isWeightedNonOptimal = algorithm === 'astar' && weight > 1;
  const usesHeuristic = algorithm === 'astar' || algorithm === 'greedy';

  return (
    <div className="space-y-6">
      {/* Top 4-column metric summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Nodes Expanded</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {currentStep?.expandedCount ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Step {stepIdx} of {Math.max(0, result.steps.length - 1)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Total Path Cost</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {result.found ? result.totalCost : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {result.found ? `${Math.max(0, result.finalPath.length - 1)} grid steps` : 'No path reached'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Peak Frontier Size</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {currentStep?.maxFrontier ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Open set: {currentStep?.openKeys.length ?? 0} nodes
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Optimality Guarantee</div>
          <div className="mt-1.5 flex items-center gap-2">
            {algorithm === 'ucs' || isAdmissible || (algorithm === 'astar' && heuristic === 'zero' && weight === 1) ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-sm font-semibold text-emerald-700">Cost-Optimal</span>
              </>
            ) : algorithm === 'bfs' ? (
              <>
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="text-sm font-semibold text-amber-700">Unit-Step Only</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="text-sm font-semibold text-amber-700">
                  {isWeightedNonOptimal ? `Bounded (w=${weight})` : 'Suboptimal'}
                </span>
              </>
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {result.runtimeMs} ms compute
          </div>
        </div>
      </div>

      {/* Two-zone sandbox layout: 65% Stage / 35% Control & Concept Deck */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Stage: Grid Canvas + Playback Scrubber */}
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                State-Space Search Grid
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Drag across cells to paint terrain · Hover any cell to inspect g(n), h(n), and f(n)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => loadPreset('trap')}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Cul-de-Sac Trap
              </button>
              <button
                type="button"
                onClick={() => loadPreset('weighted')}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Weighted Terrain
              </button>
              <button
                type="button"
                onClick={() => loadPreset('maze')}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Generate Maze
              </button>
              <button
                type="button"
                onClick={clearWalls}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Paint Brush Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'wall', label: 'Wall (∞)' },
                  { id: 'mud', label: 'Mud (Cost 3)' },
                  { id: 'water', label: 'Water (Cost 5)' },
                  { id: 'open', label: 'Eraser (Cost 1)' },
                  { id: 'start', label: 'Move Start' },
                  { id: 'goal', label: 'Move Goal' },
                ] as Array<{ id: BrushTool; label: string }>
              ).map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setBrush(tool.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    brush === tool.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tool.label}
                </button>
              ))}
            </div>

            {/* Clean inline legend without pill clutter */}
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-sky-200 border border-sky-400 inline-block" />
                Frontier
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-slate-200 border border-slate-300 inline-block" />
                Expanded
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-[#0284C7] inline-block" />
                Path
              </span>
            </div>
          </div>

          {/* Grid Matrix */}
          <div
            className="select-none overflow-x-auto pb-1"
            onMouseLeave={() => setHoveredKey(null)}
          >
            <div
              className="grid gap-[2px] bg-slate-200 p-[2px] rounded-lg mx-auto"
              style={{
                gridTemplateColumns: `repeat(${GRID_COLS}, minmax(20px, 1fr))`,
                minWidth: '540px',
              }}
            >
              {grid.map((row, r) =>
                row.map((terrain, c) => {
                  const k = keyOf(r, c);
                  const isStart = r === start.r && c === start.c;
                  const isGoal = r === goal.r && c === goal.c;
                  const isCurrent = currentStep?.current === k;
                  const isPath = pathSet.has(k);
                  const isOpen = openSet.has(k);
                  const isClosed = closedSet.has(k);

                  let cellBg = 'bg-white hover:bg-slate-50';
                  if (terrain === 'wall') cellBg = 'bg-slate-800';
                  else if (terrain === 'mud') cellBg = 'bg-amber-100';
                  else if (terrain === 'water') cellBg = 'bg-cyan-100';

                  if (terrain !== 'wall') {
                    if (isPath) {
                      cellBg = 'bg-[#0284C7] text-white';
                    } else if (isCurrent) {
                      cellBg = 'bg-amber-500 text-white';
                    } else if (isOpen) {
                      cellBg =
                        terrain === 'mud'
                          ? 'bg-sky-200/80 ring-1 ring-inset ring-amber-400'
                          : terrain === 'water'
                          ? 'bg-sky-200/80 ring-1 ring-inset ring-cyan-500'
                          : 'bg-sky-100';
                    } else if (isClosed) {
                      cellBg =
                        terrain === 'mud'
                          ? 'bg-amber-200/70'
                          : terrain === 'water'
                          ? 'bg-cyan-200/70'
                          : 'bg-slate-100';
                    }
                  }

                  if (isStart) cellBg = 'bg-emerald-600 text-white';
                  if (isGoal) cellBg = 'bg-rose-600 text-white';

                  return (
                    <button
                      key={k}
                      type="button"
                      aria-label={`Row ${r} Column ${c} ${terrain}`}
                      onMouseDown={() => {
                        setIsDrawing(true);
                        applyBrush(r, c);
                      }}
                      onMouseEnter={() => {
                        setHoveredKey(k);
                        if (isDrawing) applyBrush(r, c);
                      }}
                      className={`aspect-square flex items-center justify-center text-[10px] font-mono transition-colors duration-75 relative ${cellBg}`}
                    >
                      {isStart ? (
                        <MapPin className="w-3.5 h-3.5" />
                      ) : isGoal ? (
                        <Flag className="w-3.5 h-3.5" />
                      ) : terrain === 'mud' && !isPath ? (
                        <span className="text-[9px] text-amber-800 font-semibold">3</span>
                      ) : terrain === 'water' && !isPath ? (
                        <span className="text-[9px] text-cyan-800 font-semibold">5</span>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Playback & Timeline Scrubber */}
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setStepIdx(0);
                }}
                aria-label="Reset trace to step 0"
                className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setStepIdx((i) => Math.max(0, i - 1));
                }}
                aria-label="Step backward"
                className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (stepIdx >= result.steps.length - 1) setStepIdx(0);
                  setPlaying((p) => !p);
                }}
                className="px-3.5 py-2 rounded-lg bg-[#0F172A] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {playing ? 'Pause' : 'Animate Search'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setStepIdx((i) => Math.min(result.steps.length - 1, i + 1));
                }}
                aria-label="Step forward"
                className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-w-[180px] flex items-center gap-3">
              <label htmlFor="trace-scrubber" className="text-xs font-medium text-slate-600 whitespace-nowrap">
                Trace Step
              </label>
              <input
                id="trace-scrubber"
                type="range"
                min={0}
                max={Math.max(0, result.steps.length - 1)}
                value={stepIdx}
                onChange={(e) => {
                  setPlaying(false);
                  setStepIdx(Number(e.target.value));
                }}
                className="w-full accent-[#0284C7]"
              />
              <span className="text-xs font-mono tabular-nums text-slate-700 w-16 text-right">
                {stepIdx}/{Math.max(0, result.steps.length - 1)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="speed-select" className="text-xs text-slate-500 whitespace-nowrap">
                Delay
              </label>
              <select
                id="speed-select"
                value={speedMs}
                onChange={(e) => setSpeedMs(Number(e.target.value))}
                className="text-xs border border-slate-200 rounded-md px-2 py-1.5 bg-white text-slate-700"
              >
                <option value={15}>15 ms (Fast)</option>
                <option value={45}>45 ms (Normal)</option>
                <option value={110}>110 ms (Slow)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Right Control & Concept Deck */}
        <div className="xl:col-span-4 space-y-4">
          {/* Algorithm & Heuristic Selector */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Search Configuration</h3>

            <div className="space-y-1.5">
              {ALGO_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAlgorithm(opt.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-left border transition-colors ${
                    algorithm === opt.id
                      ? 'border-[#0284C7] bg-sky-50/70 text-slate-900'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="text-xs font-semibold">{opt.label}</span>
                  <span className="text-[11px] font-mono text-slate-500">{opt.short}</span>
                </button>
              ))}
            </div>

            {usesHeuristic && (
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div>
                  <label
                    htmlFor="heuristic-select"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Heuristic Function h(n)
                  </label>
                  <select
                    id="heuristic-select"
                    value={heuristic}
                    onChange={(e) => setHeuristic(e.target.value as HeuristicType)}
                    className="w-full text-xs border border-slate-200 rounded-lg px-3 py-2 bg-white text-slate-900"
                  >
                    {HEURISTIC_OPTIONS.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.label}
                      </option>
                    ))}
                  </select>
                </div>

                {algorithm === 'astar' && (
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <label htmlFor="astar-weight" className="font-medium text-slate-700">
                        Heuristic Weight (w)
                      </label>
                      <span className="font-mono tabular-nums text-slate-900 font-semibold">
                        w = {weight.toFixed(1)}
                      </span>
                    </div>
                    <input
                      id="astar-weight"
                      type="range"
                      min={1}
                      max={2.5}
                      step={0.1}
                      value={weight}
                      onChange={(e) => setWeight(Number(e.target.value))}
                      className="w-full accent-[#0284C7]"
                    />
                    <div className="flex justify-between text-[11px] text-slate-500 mt-0.5">
                      <span>1.0 (Optimal A*)</span>
                      <span>2.5 (Weighted Greedy)</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Live Node Formula Inspector */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Node State Inspector</h3>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                ({inspectedCoord[0]}, {inspectedCoord[1]}) · {inspectedTerrain}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                <div className="text-[11px] text-slate-500">g(n) cost</div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 tabular-nums">
                  {inspectedG !== undefined ? inspectedG : '—'}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                <div className="text-[11px] text-slate-500">h(n) est.</div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 tabular-nums">
                  {inspectedH !== undefined ? inspectedH : '—'}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                <div className="text-[11px] text-slate-500">f(n) priority</div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-[#0284C7] tabular-nums">
                  {inspectedF !== undefined ? inspectedF : '—'}
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-600 leading-relaxed pt-1">
              Step transition cost:{' '}
              <span className="font-mono font-medium text-slate-900">
                {terrainCost(inspectedTerrain) === Infinity
                  ? '∞ (Impassable)'
                  : terrainCost(inspectedTerrain)}
              </span>{' '}
              · Evaluation rule:{' '}
              <span className="font-mono text-slate-800">
                {algorithm === 'astar'
                  ? `f(n) = g(n) + ${weight.toFixed(1)}·h(n)`
                  : algorithm === 'ucs'
                  ? 'f(n) = g(n)'
                  : algorithm === 'greedy'
                  ? 'f(n) = h(n)'
                  : algorithm === 'bfs'
                  ? 'Unweighted FIFO'
                  : 'Unweighted LIFO'}
              </span>
            </div>

            <button
              type="button"
              onClick={onAnalyze}
              className="w-full py-2 px-4 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors"
            >
              Run Theoretical Proof & Quiz Check
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
