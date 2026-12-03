import "server-only";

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
  serie?: { id: string; name: string };
  cards: CardBrief[];
};

export type CardDetail = CardBrief & {
  rarity?: string;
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

export function cardImage(image: string | null | undefined, quality: "low" | "high" = "low") {
  return image ? `${image}/${quality}.webp` : null;
}

export function setIdFromCardId(cardId: string) {
  const i = cardId.lastIndexOf("-");
  return i > 0 ? cardId.slice(0, i) : null;
}
