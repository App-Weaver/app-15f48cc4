"use client";

import { useMemo, useState } from "react";
import { CardImage } from "@/components/CardImage";
import { PriceTag, TradeBalance } from "@/components/TradeBalance";
import { VariantBadge } from "@/components/VariantBadge";
import { autoBalance, sideTotal } from "@/lib/trade-balance";

export type Candidate = {
  key: string;
  card_id: string;
  variant: string;
  card_name: string;
  set_label: string;
  image: string | null;
  max: number;
  price: number | null;
  suggested: boolean;
};

type Selection = Record<string, number>;

export function TradeEditor({
  action,
  hidden,
  partnerName,
  give,
  get,
  initialGive,
  initialGet,
  submitLabel,
  messagePlaceholder,
}: {
  action: (formData: FormData) => Promise<void>;
  hidden: Record<string, string>;
  partnerName: string;
  give: Candidate[];
  get: Candidate[];
  initialGive: Selection;
  initialGet: Selection;
  submitLabel: string;
  messagePlaceholder: string;
}) {
  const [selGive, setGive] = useState<Selection>(initialGive);
  const [selGet, setGet] = useState<Selection>(initialGet);

  const valued = (cands: Candidate[], sel: Selection) =>
    cands.filter((c) => sel[c.key]).map((c) => ({ key: c.key, price: c.price, quantity: sel[c.key] }));
  const g = useMemo(() => sideTotal(valued(give, selGive)), [give, selGive]);
  const t = useMemo(() => sideTotal(valued(get, selGet)), [get, selGet]);
  const count = Object.keys(selGive).length + Object.keys(selGet).length;

  function balance() {
    const pool = (cands: Candidate[]) => cands.filter((c) => c.suggested).map((c) => ({ key: c.key, price: c.price, max: c.max }));
    const r = autoBalance(valued(give, selGive), valued(get, selGet), { give: pool(give), get: pool(get) });
    setGive(r.give);
    setGet(r.get);
  }

  return (
    <form action={action} className="space-y-6">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {Object.entries(selGive).map(([k, q]) => (
        <input key={`g${k}`} type="hidden" name="give" value={`${k}|${q}`} />
      ))}
      {Object.entries(selGet).map(([k, q]) => (
        <input key={`t${k}`} type="hidden" name="get" value={`${k}|${q}`} />
      ))}

      <div className="sticky top-[65px] z-10">
        <TradeBalance give={g.total} get={t.total} unpriced={g.unpriced + t.unpriced}>
          <button type="button" onClick={balance} className="btn btn-secondary py-1.5" disabled={count === 0}>
            Auto-balance
          </button>
        </TradeBalance>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Side
          title="You give"
          subtitle={`Your cards for trade — suggestions are ones ${partnerName} wants`}
          cards={give}
          sel={selGive}
          setSel={setGive}
          accent="ring-red-400"
        />
        <Side
          title="You get"
          subtitle={`${partnerName}'s cards for trade — suggestions are ones you want`}
          cards={get}
          sel={selGet}
          setSel={setGet}
          accent="ring-green-500"
        />
      </div>
      <div className="card space-y-3 p-6">
        <label className="block text-sm font-medium">
          Message (optional)
          <textarea name="message" maxLength={500} rows={3} className="input mt-1" placeholder={messagePlaceholder} />
        </label>
        <button className="btn btn-primary" disabled={count === 0}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

function Side({
  title,
  subtitle,
  cards,
  sel,
  setSel,
  accent,
}: {
  title: string;
  subtitle: string;
  cards: Candidate[];
  sel: Selection;
  setSel: React.Dispatch<React.SetStateAction<Selection>>;
  accent: string;
}) {
  const [showAll, setShowAll] = useState(false);
  const primary = cards.filter((c) => c.suggested || sel[c.key]);
  const rest = cards.filter((c) => !c.suggested && !sel[c.key]);
  const shown = showAll ? [...primary, ...rest] : primary;
  const total = sideTotal(cards.filter((c) => sel[c.key]).map((c) => ({ key: c.key, price: c.price, quantity: sel[c.key] })));

  const set = (key: string, q: number) =>
    setSel((s) => {
      const next = { ...s };
      if (q <= 0) delete next[key];
      else next[key] = q;
      return next;
    });

  return (
    <section className="card p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">
          {title} <span className="text-sm font-normal text-slate-500">({Object.keys(sel).length})</span>
        </h2>
        <span className="text-sm font-semibold">{total.total.toLocaleString("en-US", { style: "currency", currency: "USD" })}</span>
      </div>
      <p className="text-sm text-slate-500">{subtitle}</p>
      {shown.length === 0 && <p className="mt-4 text-sm text-slate-500">No suggestions on this side.</p>}
      <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
        {shown.map((c) => {
          const q = sel[c.key] ?? 0;
          return (
            <li key={c.key}>
              <button
                type="button"
                aria-pressed={q > 0}
                onClick={() => set(c.key, q > 0 ? 0 : 1)}
                className={`block w-full rounded-lg p-1 text-left transition ${q > 0 ? `ring-2 ${accent}` : "opacity-50"}`}
              >
                <CardImage src={c.image} alt={c.card_name} />
              </button>
              <p className="mt-1 truncate text-xs font-medium" title={c.card_name}>{c.card_name}</p>
              <p className="truncate text-[11px] text-slate-500">{c.set_label}</p>
              <div className="flex flex-wrap items-center gap-1">
                <VariantBadge variant={c.variant} />
                <PriceTag price={c.price} />
              </div>
              {q > 0 && c.max > 1 && (
                <div className="mt-1 flex items-center gap-1 text-xs">
                  <button type="button" className="rounded border px-1.5" onClick={() => set(c.key, q - 1)} aria-label={`Fewer ${c.card_name}`}>−</button>
                  <span className="w-10 text-center">{q} / {c.max}</span>
                  <button type="button" className="rounded border px-1.5 disabled:opacity-40" disabled={q >= c.max} onClick={() => set(c.key, q + 1)} aria-label={`More ${c.card_name}`}>+</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {rest.length > 0 && (
        <button type="button" className="mt-4 text-sm text-red-600 underline" onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Show suggestions only" : `Show all ${cards.length} cards for trade`}
        </button>
      )}
    </section>
  );
}
