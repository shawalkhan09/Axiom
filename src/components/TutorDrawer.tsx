import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  RefreshCw,
  Send,
  X,
  XCircle,
} from 'lucide-react';
import { GeminiAnalysis, LabModule } from '../types/ai';

interface TutorDrawerProps {
  open: boolean;
  onClose: () => void;
  module: LabModule;
  loading: boolean;
  error: string | null;
  analysis: GeminiAnalysis | null;
  onRefreshAnalysis: () => void;
  snapshot: Record<string, unknown>;
}

export const TutorDrawer: React.FC<TutorDrawerProps> = ({
  open,
  onClose,
  module,
  loading,
  error,
  analysis,
  onRefreshAnalysis,
  snapshot,
}) => {
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [questionInput, setQuestionInput] = useState('');
  const [qaLoading, setQaLoading] = useState(false);
  const [qaAnswer, setQaAnswer] = useState<string | null>(null);
  const [qaError, setQaError] = useState<string | null>(null);

  if (!open) return null;

  const moduleTitle =
    module === 'pathfinding'
      ? 'State-Space Search & Heuristics'
      : module === 'adversarial'
      ? 'Adversarial Search & α-β Pruning'
      : module === 'mdp'
      ? 'Markov Decision Processes'
      : 'Comparative Benchmarks';

  const handleAskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionInput.trim() || qaLoading) return;
    setQaLoading(true);
    setQaError(null);
    setQaAnswer(null);
    try {
      const res = await fetch('/api/ai/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          module: moduleTitle,
          question: questionInput.trim(),
          snapshot,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to reach course tutor endpoint.');
      }
      setQaAnswer(data.answer);
    } catch (err: unknown) {
      setQaError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setQaLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Course Proof and Complexity Analyzer"
    >
      <div className="w-full max-w-lg bg-white h-full border-l border-slate-200 flex flex-col shadow-xl">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 truncate">
              Theoretical Proof & Complexity Analyzer
            </h2>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              Active Context · {moduleTitle}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedOption(null);
                onRefreshAnalysis();
              }}
              disabled={loading}
              aria-label="Re-analyze current state"
              className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close analyzer"
              className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="space-y-4">
              <div className="h-4 w-3/4 bg-slate-100 rounded animate-pulse" />
              <div className="h-20 w-full bg-slate-100 rounded-lg animate-pulse" />
              <div className="h-24 w-full bg-slate-100 rounded-lg animate-pulse" />
              <div className="h-32 w-full bg-slate-100 rounded-lg animate-pulse" />
            </div>
          ) : error ? (
            <div className="border border-rose-200 bg-rose-50 rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-rose-800 text-sm font-semibold">
                <XCircle className="w-4 h-4 shrink-0" />
                Analysis Unavailable
              </div>
              <p className="text-xs text-rose-700 leading-relaxed">{error}</p>
              <button
                type="button"
                onClick={onRefreshAnalysis}
                className="px-3 py-1.5 rounded-md bg-rose-700 text-white text-xs font-medium hover:bg-rose-800"
              >
                Retry Analysis
              </button>
            </div>
          ) : analysis ? (
            <>
              {/* Synthesis */}
              <section className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-500">
                  01. Simulation Synthesis
                </h3>
                <p className="text-sm text-slate-800 leading-relaxed">
                  {analysis.summary}
                </p>
              </section>

              <div className="border-t border-slate-100" />

              {/* Optimality & Soundness */}
              <section className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-500">
                  02. Optimality & Soundness Proof
                </h3>
                <p className="text-sm text-slate-800 leading-relaxed">
                  {analysis.optimalityCheck}
                </p>
              </section>

              <div className="border-t border-slate-100" />

              {/* Complexity */}
              <section className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-500">
                  03. Time & Space Complexity
                </h3>
                <p className="text-sm text-slate-800 leading-relaxed">
                  {analysis.complexityNote}
                </p>
              </section>

              <div className="border-t border-slate-100" />

              {/* Grounded Exam Check Question */}
              <section className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0284C7]">
                  <BookOpen className="w-3.5 h-3.5" />
                  Concept Check Question
                </div>
                <p className="text-sm font-medium text-slate-900 leading-snug">
                  {analysis.quiz.question}
                </p>

                <div className="space-y-1.5">
                  {analysis.quiz.options.map((opt, idx) => {
                    const isPicked = selectedOption === idx;
                    const isCorrect = idx === analysis.quiz.correctIndex;
                    const revealed = selectedOption !== null;

                    let btnStyle =
                      'border-slate-200 bg-white text-slate-800 hover:bg-slate-100';
                    if (revealed) {
                      if (isCorrect) {
                        btnStyle =
                          'border-emerald-400 bg-emerald-50 text-emerald-900 font-medium';
                      } else if (isPicked) {
                        btnStyle = 'border-rose-400 bg-rose-50 text-rose-900';
                      } else {
                        btnStyle = 'border-slate-200 bg-white text-slate-500';
                      }
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedOption(idx)}
                        className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors flex items-center justify-between gap-2 ${btnStyle}`}
                      >
                        <span>{opt}</span>
                        {revealed && isCorrect && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                        {revealed && isPicked && !isCorrect && (
                          <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {selectedOption !== null && (
                  <p className="text-xs text-slate-700 leading-relaxed pt-1 border-t border-slate-200">
                    {analysis.quiz.explanation}
                  </p>
                )}
              </section>
            </>
          ) : null}

          {/* Follow-up Theoretical Question */}
          <section className="pt-2 border-t border-slate-200 space-y-3">
            <h3 className="text-xs font-semibold text-slate-700">
              Ask About This Simulation State
            </h3>
            <form onSubmit={handleAskSubmit} className="flex gap-2">
              <input
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder="e.g., Why did A* expand fewer nodes than UCS?"
                className="flex-1 text-xs border border-slate-200 rounded-lg px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-[#0284C7]"
              />
              <button
                type="submit"
                disabled={qaLoading || !questionInput.trim()}
                className="px-3 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-medium disabled:opacity-40 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                Ask
              </button>
            </form>

            {qaLoading && (
              <p className="text-xs text-slate-500">Analyzing simulation telemetry...</p>
            )}
            {qaError && (
              <p className="text-xs text-rose-600">{qaError}</p>
            )}
            {qaAnswer && (
              <div className="bg-sky-50/60 border border-sky-200 rounded-lg p-3 text-xs text-slate-800 leading-relaxed">
                {qaAnswer}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
