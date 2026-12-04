"use client";

import { useEffect, useState } from "react";
import { analyzeTrade } from "@/app/actions";

type Result = Awaited<ReturnType<typeof analyzeTrade>>;

const failures: Record<string, { title: string; text: string; retry?: boolean }> = {
  disabled: { title: "AI analysis is turned off", text: "AI features aren't enabled for this app right now." },
  quota: { title: "AI analysis limit reached", text: "The AI usage quota has been used up. Try again later." },
  busy: { title: "AI analysis is busy", text: "Too many requests right now. Wait a moment and try again.", retry: true },
  unavailable: { title: "AI analysis unavailable", text: "The AI service isn't responding right now.", retry: true },
  error: { title: "AI analysis failed", text: "Something went wrong generating the analysis.", retry: true },
};

export function TradeAnalysis({ tradeId, revision }: { tradeId: string; revision: number }) {
  const [state, setState] = useState<{ key: string; result: Result | null }>({ key: "", result: null });
  const [attempt, setAttempt] = useState(0);
  const key = `${tradeId}:${revision}:${attempt}`;

  useEffect(() => {
    let live = true;
    analyzeTrade(tradeId)
      .catch((): Result => ({ ok: false, reason: "error" }))
      .then((result) => live && setState({ key, result }));
    return () => {
      live = false;
    };
  }, [tradeId, key]);

  const result = state.key === key ? state.result : null;
  if (result && !result.ok && result.reason === "not_applicable") return null;

  return (
    <section aria-live="polite" className="card border-l-4 border-l-indigo-400 p-5">
      <div className="flex items-center gap-2">
        <span aria-hidden>✨</span>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-indigo-700">AI trade analysis</h2>
      </div>
      {!result ? (
        <div className="mt-3 space-y-2" aria-label="Analysing trade">
          <div className="h-3 w-11/12 animate-pulse rounded bg-slate-200" />
          <div className="h-3 w-4/5 animate-pulse rounded bg-slate-200" />
          <div className="h-3 w-2/3 animate-pulse rounded bg-slate-200" />
        </div>
      ) : result.ok ? (
        <>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-800">{result.output}</p>
          <p className="mt-3 text-[11px] text-slate-500">AI-generated from the cards and market prices above. It can be wrong; check before accepting.</p>
        </>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
          <p className="flex-1 text-slate-600">
            <strong className="font-semibold text-slate-800">{failures[result.reason].title}.</strong> {failures[result.reason].text}
          </p>
          {failures[result.reason].retry && (
            <button type="button" className="btn btn-secondary py-1" onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </button>
          )}
        </div>
      )}
    </section>
  );
}
