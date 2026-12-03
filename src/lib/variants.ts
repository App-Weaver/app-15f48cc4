export type VariantInfo = { key: string; label: string };

const KNOWN: VariantInfo[] = [
  { key: "normal", label: "Standard" },
  { key: "holo", label: "Holo" },
  { key: "reverse", label: "Reverse Holo" },
  { key: "firstEdition", label: "1st Edition" },
  { key: "pokeball", label: "Poké Ball" },
  { key: "masterball", label: "Master Ball" },
  { key: "cosmos", label: "Cosmos Holo" },
  { key: "stamped", label: "Stamped" },
  { key: "promo", label: "W Promo" },
];

export const DEFAULT_VARIANT = "normal";
export const VARIANT_OPTIONS = KNOWN;

const ORDER = new Map(KNOWN.map((v, i) => [v.key, i]));
const KEY_RE = /^[a-z][a-zA-Z0-9]{0,23}$/;

export function isValidVariantKey(key: unknown): key is string {
  return typeof key === "string" && KEY_RE.test(key);
}

export function variantLabel(key: string): string {
  const known = KNOWN.find((v) => v.key === key);
  if (known) return known.label;
  return key.replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
}

export function sortVariants(keys: Iterable<string>): string[] {
  return [...new Set(keys)].sort((a, b) => (ORDER.get(a) ?? 99) - (ORDER.get(b) ?? 99) || a.localeCompare(b));
}

function normalizeFoil(foil: string): string {
  const k = foil.toLowerCase().replace(/[^a-z0-9]+(.)?/g, (_, c: string | undefined) => (c ? c.toUpperCase() : ""));
  return isValidVariantKey(k) ? k : "reverse";
}

export type RawVariants = {
  variants?: Partial<Record<"normal" | "reverse" | "holo" | "firstEdition" | "wPromo", boolean>> | null;
  variants_detailed?: { type?: string | null; foil?: string | null; stamp?: string[] | null }[] | null;
};

/** Variant keys available for a card, derived from TCGdex variant data. */
export function availableVariants(card: RawVariants | null | undefined): string[] {
  const keys: string[] = [];
  for (const d of card?.variants_detailed ?? []) {
    if (d.foil) keys.push(normalizeFoil(d.foil));
    else if (d.stamp?.includes("1st-edition")) keys.push("firstEdition");
    else if (d.stamp?.length) keys.push("stamped");
    else if (d.type && isValidVariantKey(d.type)) keys.push(d.type);
  }
  const v = card?.variants;
  if (v) {
    if (v.normal) keys.push("normal");
    if (v.holo) keys.push("holo");
    if (v.reverse) keys.push("reverse");
    if (v.firstEdition) keys.push("firstEdition");
    if (v.wPromo) keys.push("promo");
  }
  return keys.length ? sortVariants(keys) : [DEFAULT_VARIANT];
}
