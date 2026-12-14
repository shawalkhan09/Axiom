import React, { useMemo, useState } from 'react';
import {
  AdversarialEvaluation,
  AdversarialMode,
  CellTerrain,
  GeminiAnalysis,
  GridCoord,
  HeuristicType,
  LabModule,
  MdpCell,
  MdpSnapshot,
  SearchAlgorithm,
} from './types/ai';
import {
  createPresetGrid,
  runBenchmarkSuite,
  runSearchAlgorithm,
} from './algorithms/pathfinding';
import {
  Board,
  createEmptyBoard,
  runAdversarialSearch,
} from './algorithms/adversarial';
import {
  createInitialMdpSnapshot,
  createMdpPreset,
  runValueIterationToConvergence,
} from './algorithms/mdp';
import { PathfindingLab } from './components/PathfindingLab';
import { AdversarialLab } from './components/AdversarialLab';
import { MdpLab } from './components/MdpLab';
import { BenchmarksView } from './components/BenchmarksView';
import { TutorDrawer } from './components/TutorDrawer';

export default function App() {
  const [activeModule, setActiveModule] = useState<LabModule>('pathfinding');

  // Module 1: State-Space Search State
  const initialSearch = useMemo(() => createPresetGrid('trap'), []);
  const [grid, setGrid] = useState<CellTerrain[][]>(initialSearch.grid);
  const [start, setStart] = useState<GridCoord>(initialSearch.start);
  const [goal, setGoal] = useState<GridCoord>(initialSearch.goal);
  const [algorithm, setAlgorithm] = useState<SearchAlgorithm>('astar');
  const [heuristic, setHeuristic] = useState<HeuristicType>('manhattan');
  const [weight, setWeight] = useState<number>(1.0);

  const searchResult = useMemo(
    () => runSearchAlgorithm(grid, start, goal, algorithm, heuristic, weight),
    [grid, start, goal, algorithm, heuristic, weight]
  );

  // Module 2: Adversarial Game Tree State
  const [c4Board, setC4Board] = useState<Board>(() => createEmptyBoard());
  const [advMode, setAdvMode] = useState<AdversarialMode>('alphabeta');
  const [advDepth, setAdvDepth] = useState<number>(4);
  const [moveOrdering, setMoveOrdering] = useState<boolean>(true);
  const [advEval, setAdvEval] = useState<AdversarialEvaluation | null>(null);

  // Module 3: MDP Gridworld State
  const [mdpGrid, setMdpGrid] = useState<MdpCell[][]>(() => createMdpPreset('cliff'));
  const [gamma, setGamma] = useState<number>(0.9);
  const [livingReward, setLivingReward] = useState<number>(-0.04);
  const [slipNoise, setSlipNoise] = useState<number>(0.2);
  const [mdpSnapshot, setMdpSnapshot] = useState<MdpSnapshot>(() => {
    const g = createMdpPreset('cliff');
    const init = createInitialMdpSnapshot(g);
    return runValueIterationToConvergence(g, init, 0.9, -0.04, 0.2);
  });

  // Gemini Theoretical Proof & Complexity Analyzer Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisData, setAnalysisData] = useState<GeminiAnalysis | null>(null);

  const currentSnapshot = useMemo<Record<string, unknown>>(() => {
    if (activeModule === 'pathfinding') {
      const wallCount = grid.flat().filter((t) => t === 'wall').length;
      const mudCount = grid.flat().filter((t) => t === 'mud').length;
      const waterCount = grid.flat().filter((t) => t === 'water').length;
      return {
        algorithm,
        heuristic,
        weight,
        start,
        goal,
        found: searchResult.found,
        nodesExpanded: searchResult.nodesExpanded,
        totalPathCost: searchResult.totalCost,
        pathSteps: Math.max(0, searchResult.finalPath.length - 1),
        maxFrontier: searchResult.maxFrontier,
        terrainCounts: { walls: wallCount, mudCost3: mudCount, waterCost5: waterCount },
      };
    }

    if (activeModule === 'adversarial') {
      const activeEval =
        advEval ?? runAdversarialSearch(c4Board, advDepth, advMode, moveOrdering, 2);
      return {
        algorithm: advMode,
        depthPly: advDepth,
        moveOrdering,
        nodesEvaluated: activeEval.nodesEvaluated,
        branchesPruned: activeEval.branchesPruned,
        theoreticalWorstCaseNodes: activeEval.theoreticalNodes,
        bestColumnChosen: activeEval.bestCol + 1,
        rootUtilityScore: activeEval.bestScore,
      };
    }

    if (activeModule === 'mdp') {
      return {
        iterationsRun: mdpSnapshot.iteration,
        maxBellmanResidualDelta: mdpSnapshot.delta,
        converged: mdpSnapshot.converged,
        discountFactorGamma: gamma,
        livingReward,
        transitionSlipProbability: slipNoise,
        sampleUtilitiesTopRow: mdpSnapshot.values[0],
        samplePolicyTopRow: mdpSnapshot.policy[0],
      };
    }

    return {
      pathfindingBenchmarks: runBenchmarkSuite(grid, start, goal, heuristic),
      mdpIterations: mdpSnapshot.iteration,
      mdpGamma: gamma,
    };
  }, [
    activeModule,
    grid,
    algorithm,
    heuristic,
    weight,
    start,
    goal,
    searchResult,
    advEval,
    c4Board,
    advDepth,
    advMode,
    moveOrdering,
    mdpSnapshot,
    gamma,
    livingReward,
    slipNoise,
  ]);

  const triggerAnalysis = async () => {
    setDrawerOpen(true);
    setAnalysisLoading(true);
    setAnalysisError(null);

    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          module: activeModule,
          snapshot: currentSnapshot,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to analyze simulation state.');
      }
      setAnalysisData(data as GeminiAnalysis);
    } catch (err: unknown) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Unable to reach AI analyzer.'
      );
    } finally {
      setAnalysisLoading(false);
    }
  };

  const handleExportReport = () => {
    const searchBench = runBenchmarkSuite(grid, start, goal, heuristic);
    const mmEval = runAdversarialSearch(c4Board, Math.min(advDepth, 4), 'minimax', false, 2);
    const abEval = runAdversarialSearch(c4Board, Math.min(advDepth, 4), 'alphabeta', true, 2);

    const lines = [
      '# Axiom AI Lab — Semester Assignment Empirical Report',
      '',
      `Generated: ${new Date().toISOString()}`,
      '',
      '## 1. State-Space Search Benchmark',
      `- Grid Size: ${grid.length}x${grid[0].length}`,
      `- Start: (${start.r}, ${start.c}) -> Goal: (${goal.r}, ${goal.c})`,
      `- Active Heuristic: ${heuristic} (weight w=${weight.toFixed(1)})`,
      '',
      '| Algorithm | Nodes Expanded | Path Steps | Total Cost | Optimal | Runtime (ms) |',
      '|---|---:|---:|---:|:---:|---:|',
      ...searchBench.map(
        (b) =>
          `| ${b.label} | ${b.nodesExpanded} | ${b.pathSteps} | ${b.totalCost} | ${
            b.optimal ? 'Yes' : 'No'
          } | ${b.runtimeMs.toFixed(2)} |`
      ),
      '',
      '## 2. Adversarial Game-Tree Pruning (Connect-4)',
      `- Lookahead Depth: ${Math.min(advDepth, 4)} ply`,
      `- Full Minimax Nodes: ${mmEval.nodesEvaluated}`,
      `- Alpha-Beta (Center-First Ordered) Nodes: ${abEval.nodesEvaluated}`,
      `- Branches Pruned: ${abEval.branchesPruned}`,
      '',
      '## 3. Markov Decision Process (Value Iteration)',
      `- Discount Factor (gamma): ${gamma.toFixed(2)}`,
      `- Living Reward R(s): ${livingReward.toFixed(2)}`,
      `- Stochastic Slip Noise: ${(slipNoise * 100).toFixed(0)}%`,
      `- Iterations to Convergence: ${mdpSnapshot.iteration} (final residual = ${mdpSnapshot.delta.toFixed(5)})`,
      '',
      '### Final State Values V(s)',
      '```',
      ...mdpSnapshot.values.map((row) => row.map((v) => v.toFixed(2).padStart(6)).join(' ')),
      '```',
      '',
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'axiom-ai-lab-report.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const navItems: Array<{ id: LabModule; label: string }> = [
    { id: 'pathfinding', label: 'Pathfinding' },
    { id: 'adversarial', label: 'Adversarial' },
    { id: 'mdp', label: 'MDP Gridworld' },
    { id: 'benchmarks', label: 'Benchmarks' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1380px] mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveModule('pathfinding')}
            className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0"
          >
            Axiom AI Lab
          </button>

          {/* Zone 2: 4 concise single-line text nav links */}
          <nav className="flex items-center gap-6 overflow-x-auto">
            {navItems.map((item) => {
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveModule(item.id)}
                  className={`text-sm font-medium py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#0284C7] text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={triggerAnalysis}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Analyze State
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-6 py-6 space-y-6">
        {/* Clean unboxed editorial context header */}
        <div className="flex flex-wrap items-baseline justify-between gap-4 pb-2 border-b border-slate-200/80">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight text-balance">
              {activeModule === 'pathfinding' && 'Informed & Uninformed State-Space Search'}
              {activeModule === 'adversarial' && 'Adversarial Minimax & Alpha-Beta Game Trees'}
              {activeModule === 'mdp' && 'Markov Decision Processes & Bellman Value Iteration'}
              {activeModule === 'benchmarks' && 'Algorithm Complexity Benchmarks & Report Export'}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Artificial Intelligence Course Workbench</span>
              <span aria-hidden="true">·</span>
              <span>Interactive Trace & Empirical Measurement</span>
              <span aria-hidden="true">·</span>
              <span>Formal Proof Verification</span>
            </div>
          </div>
        </div>

        {activeModule === 'pathfinding' && (
          <PathfindingLab
            grid={grid}
            setGrid={setGrid}
            start={start}
            setStart={setStart}
            goal={goal}
            setGoal={setGoal}
            algorithm={algorithm}
            setAlgorithm={setAlgorithm}
            heuristic={heuristic}
            setHeuristic={setHeuristic}
            weight={weight}
            setWeight={setWeight}
            result={searchResult}
            onAnalyze={triggerAnalysis}
          />
        )}

        {activeModule === 'adversarial' && (
          <AdversarialLab
            mode={advMode}
            setMode={setAdvMode}
            depth={advDepth}
            setDepth={setAdvDepth}
            moveOrdering={moveOrdering}
            setMoveOrdering={setMoveOrdering}
            evaluation={advEval}
            setEvaluation={setAdvEval}
            board={c4Board}
            setBoard={setC4Board}
            onAnalyze={triggerAnalysis}
          />
        )}

        {activeModule === 'mdp' && (
          <MdpLab
            grid={mdpGrid}
            setGrid={setMdpGrid}
            snapshot={mdpSnapshot}
            setSnapshot={setMdpSnapshot}
            gamma={gamma}
            setGamma={setGamma}
            livingReward={livingReward}
            setLivingReward={setLivingReward}
            slipNoise={slipNoise}
            setSlipNoise={setSlipNoise}
            onAnalyze={triggerAnalysis}
          />
        )}

        {activeModule === 'benchmarks' && (
          <BenchmarksView
            grid={grid}
            start={start}
            goal={goal}
            heuristic={heuristic}
            board={c4Board}
            mdpSnapshot={mdpSnapshot}
            gamma={gamma}
            livingReward={livingReward}
            slipNoise={slipNoise}
            onExportReport={handleExportReport}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-[1380px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>Axiom AI Lab · Classical Search, Adversarial Game Trees & Stochastic MDPs</span>
          <button
            type="button"
            onClick={handleExportReport}
            className="text-slate-700 hover:text-slate-900 font-medium underline-offset-4 hover:underline"
          >
            Export Markdown Lab Report
          </button>
        </div>
      </footer>

      <TutorDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        module={activeModule}
        loading={analysisLoading}
        error={analysisError}
        analysis={analysisData}
        onRefreshAnalysis={triggerAnalysis}
        snapshot={currentSnapshot}
      />
    </div>
  );
}
