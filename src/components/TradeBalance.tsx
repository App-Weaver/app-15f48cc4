import { fairness, formatUsd } from "@/lib/trade-balance";

const tones = {
  even: "bg-green-50 text-green-800 ring-green-200",
  close: "bg-amber-50 text-amber-900 ring-amber-200",
  uneven: "bg-red-50 text-red-800 ring-red-200",
};

export function TradeBalance({
  give,
  get,
  unpriced,
  children,
}: {
  give: number;
  get: number;
  unpriced: number;
  children?: React.ReactNode;
}) {
  const f = fairness(give, get);
  const max = Math.max(give, get, 0.01);
  return (
    <div className={`rounded-xl p-4 ring-1 ${tones[f.tone]}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{f.label}</p>
          <p className="text-xs opacity-80">
            You give {formatUsd(give)} · You get {formatUsd(get)}
            {f.tone !== "even" && ` · ${Math.round(f.pct * 100)}% apart`}
          </p>
        </div>
        {children}
      </div>
      <div className="mt-3 space-y-1" aria-hidden>
        <div className="h-1.5 rounded-full bg-white/70">
          <div className="h-1.5 rounded-full bg-red-400" style={{ width: `${(give / max) * 100}%` }} />
        </div>
        <div className="h-1.5 rounded-full bg-white/70">
          <div className="h-1.5 rounded-full bg-green-500" style={{ width: `${(get / max) * 100}%` }} />
        </div>
      </div>
      <p className="mt-2 text-[11px] opacity-70">
        Estimated from TCGPlayer market prices (or Cardmarket, converted from EUR) via TCGdex{unpriced > 0 && ` · ${unpriced} card${unpriced === 1 ? "" : "s"} without a price not counted`}.
      </p>
    </div>
  );
}

export function PriceTag({ price, quantity = 1 }: { price: number | null; quantity?: number }) {
  if (price === null) return <span className="text-[11px] text-slate-400">No price</span>;
  return (
    <span className="text-[11px] font-semibold text-slate-700">
      {formatUsd(price)}
      {quantity > 1 && <span className="font-normal text-slate-500"> × {quantity}</span>}
    </span>
  );
}
