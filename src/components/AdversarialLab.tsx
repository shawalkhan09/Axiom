import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  GitBranch,
  RotateCcw,
  Scissors,
  Undo2,
  AlertTriangle,
} from 'lucide-react';
import {
  AdversarialEvaluation,
  AdversarialMode,
  GameTreeNode,
  Player,
} from '../types/ai';
import {
  Board,
  C4_COLS,
  C4_ROWS,
  checkWinner,
  cloneBoard,
  createEmptyBoard,
  getDropRow,
  runAdversarialSearch,
} from '../algorithms/adversarial';

interface AdversarialLabProps {
  mode: AdversarialMode;
  setMode: (m: AdversarialMode) => void;
  depth: number;
  setDepth: (d: number) => void;
  moveOrdering: boolean;
  setMoveOrdering: (v: boolean) => void;
  evaluation: AdversarialEvaluation | null;
  setEvaluation: (e: AdversarialEvaluation | null) => void;
  board: Board;
  setBoard: React.Dispatch<React.SetStateAction<Board>>;
  onAnalyze: () => void;
}

function formatBound(val: number): string {
  if (val === Infinity) return '+∞';
  if (val === -Infinity) return '-∞';
  if (val >= 90000) return '+WIN';
  if (val <= -90000) return '-WIN';
  return String(val);
}

export const AdversarialLab: React.FC<AdversarialLabProps> = ({
  mode,
  setMode,
  depth,
  setDepth,
  moveOrdering,
  setMoveOrdering,
  evaluation,
  setEvaluation,
  board,
  setBoard,
  onAnalyze,
}) => {
  const [history, setHistory] = useState<Board[]>([]);
  const [turn, setTurn] = useState<Player>(1);
  const [expandedBranchId, setExpandedBranchId] = useState<string | null>(null);
  const [hoverCol, setHoverCol] = useState<number | null>(null);

  const gameState = useMemo(() => checkWinner(board), [board]);
  const winningSet = useMemo(() => {
    const s = new Set<string>();
    gameState.line.forEach(([r, c]) => s.add(`${r},${c}`));
    return s;
  }, [gameState.line]);

  const activeEval = useMemo(() => {
    if (evaluation) return evaluation;
    return runAdversarialSearch(board, depth, mode, moveOrdering, 2);
  }, [evaluation, board, depth, mode, moveOrdering]);

  const reevaluateCurrentBoard = (
    nextMode: AdversarialMode = mode,
    nextDepth: number = depth,
    nextOrdering: boolean = moveOrdering,
    targetBoard: Board = board
  ) => {
    const res = runAdversarialSearch(targetBoard, nextDepth, nextMode, nextOrdering, 2);
    setEvaluation(res);
    setExpandedBranchId(res.tree.children[0]?.id ?? null);
  };

  const handleColumnClick = (col: number) => {
    if (gameState.winner !== null) return;
    if (turn !== 1) return;
    const dropRow = getDropRow(board, col);
    if (dropRow === -1) return;

    const prevSnapshot = cloneBoard(board);
    const afterHuman = cloneBoard(board);
    afterHuman[dropRow][col] = 1;

    setHistory((h) => [...h, prevSnapshot]);

    const afterHumanCheck = checkWinner(afterHuman);
    if (afterHumanCheck.winner !== null) {
      setBoard(afterHuman);
      setTurn(2);
      reevaluateCurrentBoard(mode, depth, moveOrdering, afterHuman);
      return;
    }

    // AI responds immediately using configured search parameters
    const aiEval = runAdversarialSearch(afterHuman, depth, mode, moveOrdering, 2);
    const aiRow = getDropRow(afterHuman, aiEval.bestCol);
    if (aiRow !== -1) {
      afterHuman[aiRow][aiEval.bestCol] = 2;
    }

    setBoard(afterHuman);
    setEvaluation(aiEval);
    setExpandedBranchId(aiEval.tree.children.find((c) => c.isPV)?.id ?? aiEval.tree.children[0]?.id ?? null);
    setTurn(1);
  };

  const handleAiSuggestMove = () => {
    if (gameState.winner !== null) return;
    const activePlayer: Player = turn;
    const aiEval = runAdversarialSearch(board, depth, mode, moveOrdering, activePlayer);
    const row = getDropRow(board, aiEval.bestCol);
    if (row === -1) return;

    setHistory((h) => [...h, cloneBoard(board)]);
    const next = cloneBoard(board);
    next[row][aiEval.bestCol] = activePlayer;
    setBoard(next);
    setEvaluation(aiEval);
    setExpandedBranchId(aiEval.tree.children.find((c) => c.isPV)?.id ?? aiEval.tree.children[0]?.id ?? null);
    setTurn(activePlayer === 1 ? 2 : 1);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setBoard(prev);
    setTurn(1);
    reevaluateCurrentBoard(mode, depth, moveOrdering, prev);
  };

  const handleReset = () => {
    const empty = createEmptyBoard();
    setBoard(empty);
    setHistory([]);
    setTurn(1);
    setEvaluation(null);
  };

  const pruningReduction =
    activeEval.theoreticalNodes > 0
      ? Math.max(
          0,
          Math.round((1 - activeEval.nodesEvaluated / activeEval.theoreticalNodes) * 100)
        )
      : 0;

  return (
    <div className="space-y-6">
      {/* Top 4-column metric strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Nodes Evaluated</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {activeEval.nodesEvaluated.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Worst-case b^d: {activeEval.theoreticalNodes.toLocaleString()}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Alpha-Beta Cutoffs</div>
          <div className="mt-1 text-2xl font-semibold text-[#0284C7] font-mono tabular-nums">
            {activeEval.branchesPruned}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {pruningReduction}% search space skipped
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">AI Best Move (MAX)</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            Col {activeEval.bestCol + 1}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Root Utility: {formatBound(activeEval.bestScore)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
          <div className="text-xs font-medium text-slate-500">Match State</div>
          <div className="mt-1.5 flex items-center gap-2">
            {gameState.winner === 1 ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-[#0284C7] shrink-0" />
                <span className="text-sm font-semibold text-slate-900">Human Wins</span>
              </>
            ) : gameState.winner === 2 ? (
              <>
                <Cpu className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="text-sm font-semibold text-amber-700">AI Wins</span>
              </>
            ) : gameState.winner === 'draw' ? (
              <>
                <AlertTriangle className="w-4 h-4 text-slate-500 shrink-0" />
                <span className="text-sm font-semibold text-slate-700">Draw Board</span>
              </>
            ) : (
              <>
                <GitBranch className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-sm font-semibold text-slate-900">
                  {turn === 1 ? 'Your Move (Blue)' : 'AI Turn (Amber)'}
                </span>
              </>
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {activeEval.runtimeMs} ms search time
          </div>
        </div>
      </div>

      {/* Main Split: Connect-4 Arena (Left) + Live Game Tree & Controls (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Stage: Connect-4 Arena */}
        <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Adversarial Connect-4 Arena
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any column to drop a disc · Scores above columns show AI lookahead utility
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleUndo}
                disabled={history.length === 0}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Undo
              </button>
              <button
                type="button"
                onClick={handleAiSuggestMove}
                disabled={gameState.winner !== null}
                className="px-2.5 py-1.5 rounded-lg bg-[#0F172A] text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-40 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Cpu className="w-3.5 h-3.5" />
                Step AI Move
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                aria-label="Reset game board"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Per-column utility readout strip */}
          <div className="grid grid-cols-7 gap-2 px-3">
            {activeEval.columnScores.map((cs) => {
              const isBest = cs.col === activeEval.bestCol && cs.valid;
              return (
                <div
                  key={cs.col}
                  className={`text-center py-1 rounded-md text-[11px] font-mono tabular-nums border ${
                    !cs.valid
                      ? 'bg-slate-50 border-slate-100 text-slate-300'
                      : isBest
                      ? 'bg-amber-50 border-amber-300 text-amber-800 font-semibold'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  {!cs.valid
                    ? 'FULL'
                    : cs.score === null
                    ? 'PRUNE'
                    : formatBound(cs.score)}
                </div>
              );
            })}
          </div>

          {/* 6x7 Board Frame */}
          <div className="bg-slate-900 p-3 rounded-xl border border-slate-800">
            <div className="grid grid-cols-7 gap-2">
              {board.map((row, r) =>
                row.map((cell, c) => {
                  const isWinCell = winningSet.has(`${r},${c}`);
                  const isHoverCol = hoverCol === c && gameState.winner === null && board[0][c] === 0;
                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      aria-label={`Column ${c + 1} Row ${r + 1}`}
                      onMouseEnter={() => setHoverCol(c)}
                      onMouseLeave={() => setHoverCol(null)}
                      onClick={() => handleColumnClick(c)}
                      className={`aspect-square rounded-full flex items-center justify-center transition-transform duration-150 ${
                        cell === 1
                          ? 'bg-[#0284C7] shadow-inner'
                          : cell === 2
                          ? 'bg-amber-500 shadow-inner'
                          : isHoverCol
                          ? 'bg-slate-700 ring-2 ring-sky-400/50'
                          : 'bg-slate-800'
                      } ${isWinCell ? 'ring-3 ring-emerald-400 scale-95' : ''}`}
                    >
                      {isWinCell && (
                        <span className="w-2.5 h-2.5 rounded-full bg-white" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Player Legend & Heuristic Formula */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-[#0284C7] inline-block" />
                Human (MIN relative to AI)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-amber-500 inline-block" />
                AI Agent (MAX)
              </span>
            </div>
            <span className="font-mono text-[11px] text-slate-500">
              Eval: center·4 + 3-in-row·12 + 2-in-row·3
            </span>
          </div>
        </div>

        {/* Right Stage: Controls + Live Alpha-Beta Game Tree Inspector */}
        <div className="xl:col-span-6 space-y-4">
          {/* Search Engine Settings */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Adversarial Search Engine
              </h3>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setMode('alphabeta');
                    reevaluateCurrentBoard('alphabeta', depth, moveOrdering);
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'alphabeta'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Alpha-Beta Pruning
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('minimax');
                    reevaluateCurrentBoard('minimax', depth, moveOrdering);
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'minimax'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Full Minimax
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="c4-depth" className="font-medium text-slate-700">
                    Lookahead Depth (Ply)
                  </label>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    d = {depth}
                  </span>
                </div>
                <input
                  id="c4-depth"
                  type="range"
                  min={1}
                  max={5}
                  step={1}
                  value={depth}
                  onChange={(e) => {
                    const nextD = Number(e.target.value);
                    setDepth(nextD);
                    reevaluateCurrentBoard(mode, nextD, moveOrdering);
                  }}
                  className="w-full accent-[#0284C7]"
                />
              </div>

              <label className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                <div>
                  <div className="text-xs font-semibold text-slate-800">
                    Center-First Move Ordering
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Explores cols [4,3,5,2,6,1,7] first
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={moveOrdering}
                  onChange={(e) => {
                    setMoveOrdering(e.target.checked);
                    reevaluateCurrentBoard(mode, depth, e.target.checked);
                  }}
                  className="w-4 h-4 accent-[#0284C7]"
                />
              </label>
            </div>
          </div>

          {/* Live Game Tree Pruning Inspector */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Live Game-Tree Trace (Top 2 Plies)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Click any Depth-1 MIN node to inspect its Depth-2 MAX cutoffs
                </p>
              </div>
              <button
                type="button"
                onClick={onAnalyze}
                className="px-3 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Analyze Pruning
              </button>
            </div>

            {/* Root Node */}
            <div className="border border-slate-200 rounded-lg p-3 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-semibold text-slate-900">
                  ROOT · MAX
                </span>
                <span className="text-xs text-slate-500">
                  Selected Col {activeEval.bestCol + 1}
                </span>
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-700">
                v = {formatBound(activeEval.tree.score ?? 0)} · α={formatBound(activeEval.tree.alpha)} · β={formatBound(activeEval.tree.beta)}
              </div>
            </div>

            {/* Depth 1 Branches */}
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {activeEval.tree.children.map((child: GameTreeNode) => {
                const isExpanded = expandedBranchId === child.id;
                return (
                  <div
                    key={child.id}
                    className={`border rounded-lg transition-colors ${
                      child.pruned
                        ? 'border-rose-200 bg-rose-50/40'
                        : child.isPV
                        ? 'border-[#0284C7] bg-sky-50/40'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={child.pruned || child.children.length === 0}
                      onClick={() =>
                        setExpandedBranchId(isExpanded ? null : child.id)
                      }
                      className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-mono font-semibold text-slate-800">
                          Col {child.moveCol !== null ? child.moveCol + 1 : '?'} · {child.nodeType}
                        </span>
                        {child.isPV && (
                          <span className="text-[11px] font-semibold text-[#0284C7]">
                            Principal Variation
                          </span>
                        )}
                        {child.pruned && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
                            <Scissors className="w-3 h-3" />
                            PRUNED (α ≥ β)
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
                        {child.pruned
                          ? 'Skipped'
                          : `v=${formatBound(child.score ?? 0)} [α=${formatBound(child.alpha)}, β=${formatBound(child.beta)}]`}
                      </div>
                    </button>

                    {isExpanded && child.children.length > 0 && (
                      <div className="px-3 pb-2.5 pt-1 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {child.children.map((grand) => (
                          <div
                            key={grand.id}
                            className={`px-2.5 py-1.5 rounded-md border text-[11px] font-mono tabular-nums flex items-center justify-between ${
                              grand.pruned
                                ? 'border-rose-200 bg-rose-50 text-rose-700 line-through'
                                : grand.isPV
                                ? 'border-sky-300 bg-sky-50 text-slate-900'
                                : 'border-slate-200 bg-slate-50 text-slate-700'
                            }`}
                          >
                            <span>
                              Reply Col {grand.moveCol !== null ? grand.moveCol + 1 : '?'}
                            </span>
                            <span>
                              {grand.pruned ? 'PRUNED' : formatBound(grand.score ?? 0)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
