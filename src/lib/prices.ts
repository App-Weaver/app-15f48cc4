import "server-only";
import { getCard, type CardPricing, type TcgplayerPrice } from "@/lib/tcg";

/** TCGPlayer price buckets that correspond to each variant key, most specific first. */
const TCGPLAYER_KEYS: Record<string, string[]> = {
  normal: ["normal", "unlimited-normal", "unlimited"],
  holo: ["holofoil", "unlimited-holofoil"],
  reverse: ["reverse-holofoil"],
  firstEdition: ["1st-edition-holofoil", "1st-edition-normal", "1st-edition"],
  promo: ["holofoil", "normal"],
};

function bucketPrice(p: TcgplayerPrice | string | undefined): number | null {
  if (!p || typeof p !== "object") return null;
  const v = p.marketPrice ?? p.midPrice ?? p.lowPrice;
  return typeof v === "number" && v > 0 ? v : null;
}

/** Estimated USD value of one copy of a card in the given variant: TCGPlayer market price, else Cardmarket. */
export function variantPrice(pricing: CardPricing | null | undefined, variant: string): number | null {
  return tcgplayerPrice(pricing, variant) ?? cardmarketPrice(pricing, variant);
}

function tcgplayerPrice(pricing: CardPricing | null | undefined, variant: string): number | null {
  const tp = pricing?.tcgplayer;
  if (!tp) return null;
  for (const key of TCGPLAYER_KEYS[variant] ?? []) {
    const v = bucketPrice(tp[key]);
    if (v !== null) return v;
  }
  // TCGdex sometimes files a card's only printing under the other non-foil/foil bucket.
  if (variant === "normal" || variant === "holo") {
    const plain = ["normal", "holofoil", "unlimited-normal", "unlimited-holofoil"]
      .map((k) => bucketPrice(tp[k]))
      .filter((v): v is number => v !== null);
    if (plain.length === 1) return plain[0];
  }
  return null;
}

/** Cardmarket only reports EUR; convert roughly so both sources share one scale. */
const EUR_TO_USD = 1.1;

/** Cardmarket's plain/"-holo" averages, used when TCGPlayer has no price for the variant. */
function cardmarketPrice(pricing: CardPricing | null | undefined, variant: string): number | null {
  const cm = pricing?.cardmarket;
  if (!cm) return null;
  const suffix = variant === "reverse" ? "-holo" : variant === "normal" || variant === "holo" ? "" : null;
  if (suffix === null) return null;
  const v = [`trend${suffix}`, `avg30${suffix}`, `avg${suffix}`].map((k) => cm[k]).find((x) => typeof x === "number" && x > 0);
  return typeof v === "number" ? Math.round(v * EUR_TO_USD * 100) / 100 : null;
}

export const priceKey = (cardId: string, variant: string) => `${cardId}|${variant}`;

const MAX_PRICED_CARDS = 150;

/** "card_id|variant" -> USD price (null when TCGPlayer has no price for that variant). */
export async function getPrices(items: { card_id: string; variant: string }[]): Promise<Record<string, number | null>> {
  const ids = [...new Set(items.map((i) => i.card_id))].slice(0, MAX_PRICED_CARDS);
  const pricing = new Map<string, CardPricing | null>();
  for (let i = 0; i < ids.length; i += 10) {
    const batch = ids.slice(i, i + 10);
    const cards = await Promise.all(batch.map((id) => getCard(id).catch(() => null)));
    batch.forEach((id, j) => pricing.set(id, cards[j]?.pricing ?? null));
  }
  const out: Record<string, number | null> = {};
  for (const i of items) out[priceKey(i.card_id, i.variant)] = variantPrice(pricing.get(i.card_id), i.variant);
  return out;
}
