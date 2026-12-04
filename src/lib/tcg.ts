import "server-only";
import { availableVariants, type RawVariants } from "@/lib/variants";

const API = "https://api.tcgdex.net/v2/en";
const DAY = 60 * 60 * 24;

export type SetSummary = {
  id: string;
  name: string;
  logo?: string;
  symbol?: string;
  cardCount: { total: number; official: number };
};

export type CardBrief = { id: string; localId: string; name: string; image?: string };

export type SetDetail = SetSummary & {
  releaseDate?: string;
  abbreviation?: { official?: string };
  serie?: { id: string; name: string };
  cards: CardBrief[];
};

export type TcgplayerPrice = { marketPrice?: number | null; midPrice?: number | null; lowPrice?: number | null };

export type CardPricing = {
  tcgplayer?: ({ unit?: string; updated?: string } & Record<string, TcgplayerPrice | string | undefined>) | null;
  cardmarket?: Record<string, number | string | null> | null;
};

export type CardDetail = CardBrief & RawVariants & {
  rarity?: string;
  pricing?: CardPricing | null;
  set: { id: string; name: string; logo?: string };
};

async function get<T>(path: string): Promise<T | null> {
  const res = await fetch(`${API}${path}`, { next: { revalidate: DAY } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Card database request failed (${res.status})`);
  return (await res.json()) as T;
}

export async function listSets(): Promise<SetSummary[]> {
  return (await get<SetSummary[]>("/sets")) ?? [];
}

export async function getSet(id: string): Promise<SetDetail | null> {
  if (!/^[\w.\-]+$/.test(id)) return null;
  return get<SetDetail>(`/sets/${encodeURIComponent(id)}`);
}

export async function getCard(id: string): Promise<CardDetail | null> {
  if (!/^[\w.\-]+$/.test(id)) return null;
  return get<CardDetail>(`/cards/${encodeURIComponent(id)}`);
}

export async function searchCards(name: string): Promise<CardBrief[]> {
  const q = name.trim();
  if (q.length < 2) return [];
  const params = new URLSearchParams({ name: q, "pagination:itemsPerPage": "60" });
  return (await get<CardBrief[]>(`/cards?${params}`)) ?? [];
}

export async function findCardsByName(name: string): Promise<CardBrief[]> {
  const q = name.trim();
  if (q.length < 2) return [];
  const params = new URLSearchParams({ name: q, "pagination:itemsPerPage": "250" });
  return (await get<CardBrief[]>(`/cards?${params}`)) ?? [];
}

export function cardImage(image: string | null | undefined, quality: "low" | "high" = "low") {
  return image ? `${image}/${quality}.webp` : null;
}

export function setIdFromCardId(cardId: string) {
  const i = cardId.lastIndexOf("-");
  return i > 0 ? cardId.slice(0, i) : null;
}

const GRAPHQL = "https://api.tcgdex.net/v2/graphql";
const ID_RE = /^[\w.\-]{1,64}$/;

/** Available variant keys for many cards in a single batched request. */
export async function getVariantsForCards(ids: string[]): Promise<Record<string, string[]>> {
  const unique = [...new Set(ids)].filter((id) => ID_RE.test(id)).slice(0, 600);
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += 120) chunks.push(unique.slice(i, i + 120));
  const results = await Promise.all(chunks.map(fetchVariantChunk));
  return Object.assign({}, ...results);
}

async function fetchVariantChunk(unique: string[]): Promise<Record<string, string[]>> {
  const query = `{ ${unique
    .map((id, i) => `c${i}: card(id: ${JSON.stringify(id)}) { id variants { normal reverse holo firstEdition wPromo } variants_detailed { type foil stamp } }`)
    .join(" ")} }`;
  const res = await fetch(GRAPHQL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query }),
    next: { revalidate: DAY },
  });
  if (!res.ok) throw new Error(`Card database request failed (${res.status})`);
  const json = (await res.json()) as { data?: Record<string, (RawVariants & { id: string }) | null> };
  const out: Record<string, string[]> = {};
  for (const card of Object.values(json.data ?? {})) {
    if (card?.id) out[card.id] = availableVariants(card);
  }
  return out;
}
