import "server-only";
import type { Candidate } from "@/components/TradeEditor";
import { getTradeableCards, type SuggestedCard } from "@/lib/data";
import { getPrices, priceKey } from "@/lib/prices";
import { cardImage } from "@/lib/tcg";

export const itemKey = (c: { card_id: string; variant: string }) => `${c.card_id}|${c.variant}`;

/** Everything `ownerId` has for trade, suggestions first, with prices for the trade editor. */
export async function buildCandidates(ownerId: string, suggested: SuggestedCard[], current: SuggestedCard[] = []) {
  const tradeable = await getTradeableCards(ownerId);
  const byKey = new Map(tradeable.map((c) => [itemKey(c), c]));
  for (const c of current) if (!byKey.has(itemKey(c))) byKey.set(itemKey(c), c);
  const flagged = new Set([...suggested, ...current].map(itemKey));
  const all = [...byKey.values()].sort((a, b) => Number(flagged.has(itemKey(b))) - Number(flagged.has(itemKey(a))));
  const prices = await getPrices(all);
  return all.map(
    (c): Candidate => ({
      key: itemKey(c),
      card_id: c.card_id,
      variant: c.variant,
      card_name: c.card_name,
      set_label: `${c.set_name ?? c.set_id ?? ""} #${c.local_id ?? ""}`,
      image: cardImage(c.image_url),
      max: Math.max(c.quantity, current.find((x) => itemKey(x) === itemKey(c))?.quantity ?? 0),
      price: prices[priceKey(c.card_id, c.variant)] ?? null,
      suggested: flagged.has(itemKey(c)),
    }),
  );
}

export const selectionOf = (items: SuggestedCard[]) => Object.fromEntries(items.map((c) => [itemKey(c), c.quantity]));
