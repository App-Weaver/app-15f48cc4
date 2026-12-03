"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { setCardOnList } from "@/app/actions";
import { CardImage } from "@/components/CardImage";
import { DEFAULT_VARIANT, sortVariants, variantLabel } from "@/lib/variants";

export type GridCard = { id: string; name: string; localId: string; image: string | null; setName?: string };
type State = { have: number; want: number };
type States = Record<string, Record<string, State>>;
type List = "have" | "want";

const EMPTY: State = { have: 0, want: 0 };

function count(byVariant: Record<string, State> | undefined, list: List) {
  return Object.values(byVariant ?? {}).filter((s) => s[list] > 0).length;
}

export function CardGrid({
  cards,
  initialStates,
  variantsUrl,
  showProgress = false,
}: {
  cards: GridCard[];
  initialStates: States;
  /** Public catalog endpoint returning `{ variants: Record<cardId, variantKey[]> }`. */
  variantsUrl?: string;
  showProgress?: boolean;
}) {
  const [states, setStates] = useState(initialStates);
  const [catalog, setCatalog] = useState<Record<string, string[]> | null>(variantsUrl ? null : {});
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<"all" | "missing" | "have" | "want">("all");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  useEffect(() => {
    if (!variantsUrl) return;
    let cancelled = false;
    fetch(variantsUrl)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((d: { variants: Record<string, string[]> }) => !cancelled && setCatalog(d.variants ?? {}))
      .catch(() => !cancelled && setCatalog({}));
    return () => {
      cancelled = true;
    };
  }, [variantsUrl]);

  function variantsFor(cardId: string): string[] {
    const known = catalog?.[cardId] ?? [DEFAULT_VARIANT];
    return sortVariants([...known, ...Object.keys(states[cardId] ?? {})]);
  }

  const owned = cards.filter((c) => count(states[c.id], "have") > 0).length;
  const wanted = cards.filter((c) => count(states[c.id], "want") > 0).length;
  const pct = cards.length ? Math.round((owned / cards.length) * 100) : 0;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cards.filter((c) => {
      const s = states[c.id];
      if (filter === "missing" && count(s, "have") > 0) return false;
      if (filter === "have" && count(s, "have") === 0) return false;
      if (filter === "want" && count(s, "want") === 0) return false;
      return !q || c.name.toLowerCase().includes(q) || c.localId.toLowerCase() === q;
    });
  }, [cards, states, filter, query]);

  function setVariantState(cardId: string, variant: string, value: State) {
    setStates((s) => ({ ...s, [cardId]: { ...s[cardId], [variant]: value } }));
  }

  function toggle(cardId: string, variant: string, list: List) {
    const prev = states[cardId]?.[variant] ?? EMPTY;
    const on = !(prev[list] > 0);
    const other: List = list === "have" ? "want" : "have";
    const next = { ...prev, [list]: on ? Math.max(prev[list], 1) : 0, ...(on ? { [other]: 0 } : {}) };
    setVariantState(cardId, variant, next);
    setError(null);
    startTransition(async () => {
      try {
        const res = await setCardOnList(cardId, variant, list, on);
        if (!res.ok) throw new Error(res.error);
        if (on && prev[other] > 0) await setCardOnList(cardId, variant, other, false);
      } catch (e) {
        setVariantState(cardId, variant, prev);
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
              {owned} / {cards.length} for trade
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
            {f === "all" ? "All" : f === "missing" ? "Not for trade" : f === "have" ? "For trade" : "Want"}
          </button>
        ))}
        <span className="text-sm text-slate-500">{visible.length} cards</span>
        {catalog === null && <span className="text-xs text-slate-400">Loading variants…</span>}
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {visible.map((c) => {
          const byVariant = states[c.id];
          const options = variantsFor(c.id);
          const variant = options.includes(selected[c.id]) ? selected[c.id] : options[0];
          const s = byVariant?.[variant] ?? EMPTY;
          const have = s.have > 0;
          const want = s.want > 0;
          const anyHave = count(byVariant, "have") > 0;
          const anyWant = count(byVariant, "want") > 0;
          const label = `${c.name} (${variantLabel(variant)})`;
          return (
            <li key={c.id} className={`card flex flex-col gap-2 p-2 ${anyHave ? "ring-2 ring-green-500" : anyWant ? "ring-2 ring-amber-400" : ""}`}>
              <div className={anyHave ? "" : "opacity-80"}>
                <CardImage src={c.image} alt={c.name} />
              </div>
              <div className="min-h-9 px-1 text-xs">
                <p className="truncate font-semibold" title={c.name}>{c.name}</p>
                <p className="truncate text-slate-500">#{c.localId}{c.setName ? ` · ${c.setName}` : ""}</p>
              </div>
              <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={`Variant of ${c.name}`}>
                {options.map((v) => {
                  const vs = byVariant?.[v] ?? EMPTY;
                  const active = v === variant;
                  const mark = vs.have > 0 ? "✓ " : vs.want > 0 ? "★ " : "";
                  const tone = vs.have > 0 ? "ring-green-500 text-green-700" : vs.want > 0 ? "ring-amber-400 text-amber-700" : "ring-slate-200 text-slate-600";
                  return (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSelected((m) => ({ ...m, [c.id]: v }))}
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${tone} ${active ? "bg-slate-900 !text-white ring-slate-900" : "bg-white hover:bg-slate-50"}`}
                    >
                      {mark}
                      {variantLabel(v)}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-1">
                <label className={`flex cursor-pointer items-center has-disabled:cursor-wait has-disabled:opacity-60 justify-center gap-1 rounded-md px-1 py-1 text-xs font-semibold ${have ? "bg-green-600 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
                  <input type="checkbox" className="sr-only" disabled={catalog === null} checked={have} onChange={() => toggle(c.id, variant, "have")} aria-label={`I want to trade ${label}`} />
                  {have ? "✓ Trade" : "Trade"}
                </label>
                <label className={`flex cursor-pointer items-center has-disabled:cursor-wait has-disabled:opacity-60 justify-center gap-1 rounded-md px-1 py-1 text-xs font-semibold ${want ? "bg-amber-400 text-slate-900" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
                  <input type="checkbox" className="sr-only" disabled={catalog === null} checked={want} onChange={() => toggle(c.id, variant, "want")} aria-label={`I want ${label}`} />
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
