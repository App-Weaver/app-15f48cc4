"use client";

import { useMemo, useState, useTransition } from "react";
import { setCardOnList } from "@/app/actions";
import { CardImage } from "@/components/CardImage";

export type GridCard = { id: string; name: string; localId: string; image: string | null; setName?: string };
type State = { have: number; want: number };

export function CardGrid({
  cards,
  initialStates,
  showProgress = false,
}: {
  cards: GridCard[];
  initialStates: Record<string, State>;
  showProgress?: boolean;
}) {
  const [states, setStates] = useState(initialStates);
  const [filter, setFilter] = useState<"all" | "missing" | "have" | "want">("all");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const owned = cards.filter((c) => (states[c.id]?.have ?? 0) > 0).length;
  const wanted = cards.filter((c) => (states[c.id]?.want ?? 0) > 0).length;
  const pct = cards.length ? Math.round((owned / cards.length) * 100) : 0;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cards.filter((c) => {
      const s = states[c.id];
      if (filter === "missing" && (s?.have ?? 0) > 0) return false;
      if (filter === "have" && !(s?.have ?? 0)) return false;
      if (filter === "want" && !(s?.want ?? 0)) return false;
      return !q || c.name.toLowerCase().includes(q) || c.localId.toLowerCase() === q;
    });
  }, [cards, states, filter, query]);

  function toggle(cardId: string, list: "have" | "want") {
    const prev = states[cardId] ?? { have: 0, want: 0 };
    const on = !(prev[list] > 0);
    const next = { ...prev, [list]: on ? Math.max(prev[list], 1) : 0 };
    if (on && list === "have") next.want = 0;
    if (on && list === "want") next.have = 0;
    setStates((s) => ({ ...s, [cardId]: next }));
    setError(null);
    startTransition(async () => {
      try {
        const res = await setCardOnList(cardId, list, on);
        if (!res.ok) throw new Error(res.error);
        if (on) {
          const other = list === "have" ? "want" : "have";
          if (prev[other] > 0) await setCardOnList(cardId, other, false);
        }
      } catch (e) {
        setStates((s) => ({ ...s, [cardId]: prev }));
        setError(e instanceof Error ? e.message : "Could not save change");
      }
    });
  }

  return (
    <div className="space-y-5">
      {showProgress && (
        <div className="card p-4">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-semibold">
              {owned} / {cards.length} collected
            </span>
            <span className="text-slate-500">
              {pct}% · {wanted} on wishlist
            </span>
          </div>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-gradient-to-r from-red-500 to-amber-400 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter by name or number" className="input max-w-xs" />
        {(["all", "missing", "have", "want"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`rounded-full px-3 py-1 text-sm font-medium ${filter === f ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"}`}
          >
            {f === "all" ? "All" : f === "missing" ? "Missing" : f === "have" ? "Have" : "Want"}
          </button>
        ))}
        <span className="text-sm text-slate-500">{visible.length} cards</span>
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {visible.map((c) => {
          const s = states[c.id];
          const have = (s?.have ?? 0) > 0;
          const want = (s?.want ?? 0) > 0;
          return (
            <li key={c.id} className={`card flex flex-col gap-2 p-2 ${have ? "ring-2 ring-green-500" : want ? "ring-2 ring-amber-400" : ""}`}>
              <div className={have ? "" : "opacity-80"}>
                <CardImage src={c.image} alt={c.name} />
              </div>
              <div className="min-h-9 px-1 text-xs">
                <p className="truncate font-semibold" title={c.name}>{c.name}</p>
                <p className="truncate text-slate-500">#{c.localId}{c.setName ? ` · ${c.setName}` : ""}</p>
              </div>
              <div className="grid grid-cols-2 gap-1">
                <label className={`flex cursor-pointer items-center justify-center gap-1 rounded-md px-1 py-1 text-xs font-semibold ${have ? "bg-green-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
                  <input type="checkbox" className="sr-only" checked={have} onChange={() => toggle(c.id, "have")} aria-label={`I have ${c.name}`} />
                  {have ? "✓ Have" : "Have"}
                </label>
                <label className={`flex cursor-pointer items-center justify-center gap-1 rounded-md px-1 py-1 text-xs font-semibold ${want ? "bg-amber-400 text-slate-900" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
                  <input type="checkbox" className="sr-only" checked={want} onChange={() => toggle(c.id, "want")} aria-label={`I want ${c.name}`} />
                  {want ? "★ Want" : "Want"}
                </label>
              </div>
            </li>
          );
        })}
      </ul>
      {visible.length === 0 && <p className="py-10 text-center text-slate-500">No cards match.</p>}
    </div>
  );
}
