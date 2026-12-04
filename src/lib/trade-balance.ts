export type Valued = { key: string; price: number | null; quantity: number };

export function sideTotal(items: Valued[]) {
  let total = 0;
  let unpriced = 0;
  for (const i of items) {
    if (i.price === null) unpriced += i.quantity;
    else total += i.price * i.quantity;
  }
  return { total: Math.round(total * 100) / 100, unpriced };
}

export function formatUsd(v: number) {
  return v.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export type Fairness = { diff: number; pct: number; label: string; tone: "even" | "close" | "uneven" };

/** `diff` is give - get; positive means you give more value than you get. */
export function fairness(give: number, get: number): Fairness {
  const diff = Math.round((give - get) * 100) / 100;
  const big = Math.max(give, get);
  const pct = big > 0 ? Math.abs(diff) / big : 0;
  if (Math.abs(diff) < 0.5 || pct <= 0.05) return { diff, pct, label: "Even trade", tone: "even" };
  const who = diff > 0 ? "You give" : "You get";
  return {
    diff,
    pct,
    label: `${who} ${formatUsd(Math.abs(diff))} more`,
    tone: pct <= 0.2 ? "close" : "uneven",
  };
}

export type PoolItem = { key: string; price: number | null; max: number };

/**
 * Greedily moves the selection toward equal value, one copy at a time: either drop a copy from the
 * heavier side or add a copy of a suggested card to the lighter side, whichever gets the totals closest.
 * Stops when no single move helps. Unpriced cards are never touched and each side keeps at least one copy.
 */
export function autoBalance(
  give: Valued[],
  get: Valued[],
  pool: { give: PoolItem[]; get: PoolItem[] } = { give: [], get: [] },
): { give: Record<string, number>; get: Record<string, number> } {
  const g: Record<string, number> = Object.fromEntries(give.map((i) => [i.key, i.quantity]));
  const t: Record<string, number> = Object.fromEntries(get.map((i) => [i.key, i.quantity]));
  const price = new Map<string, number | null>();
  for (const i of [...give, ...get, ...pool.give, ...pool.get]) price.set(i.key, i.price);
  const max = { give: new Map(pool.give.map((i) => [i.key, i.max])), get: new Map(pool.get.map((i) => [i.key, i.max])) };
  const total = (sel: Record<string, number>) =>
    Object.entries(sel).reduce((n, [k, q]) => n + (price.get(k) ?? 0) * q, 0);
  const count = (sel: Record<string, number>) => Object.values(sel).reduce((n, q) => n + q, 0);

  for (let guard = 0; guard < 2000; guard++) {
    const diff = total(g) - total(t);
    const gap = Math.abs(diff);
    const [heavy, light, lightMax] = diff > 0 ? [g, t, max.get] : [t, g, max.give];
    let best: { sel: Record<string, number>; key: string; delta: number } | null = null;
    let bestGap = gap - 0.005;
    if (count(heavy) > 1) {
      for (const [k, q] of Object.entries(heavy)) {
        const p = price.get(k);
        if (!q || p == null || Math.abs(gap - p) >= bestGap) continue;
        bestGap = Math.abs(gap - p);
        best = { sel: heavy, key: k, delta: -1 };
      }
    }
    for (const [k, m] of lightMax) {
      const p = price.get(k);
      if (p == null || (light[k] ?? 0) >= m || Math.abs(gap - p) >= bestGap) continue;
      bestGap = Math.abs(gap - p);
      best = { sel: light, key: k, delta: 1 };
    }
    if (!best) break;
    const q = (best.sel[best.key] ?? 0) + best.delta;
    if (q <= 0) delete best.sel[best.key];
    else best.sel[best.key] = q;
  }
  return { give: g, get: t };
}
