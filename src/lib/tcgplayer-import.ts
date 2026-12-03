import "server-only";
import { normalizeName, parseTcgplayerText, sameCardNumber, type ParseError, type ParsedLine } from "@/lib/import-parse";
import { cardImage, findCardsByName, getSet, getVariantsForCards, listSets, setIdFromCardId, type SetDetail } from "@/lib/tcg";

export type ImportMatch = {
  cardId: string;
  name: string;
  localId: string;
  setName: string;
  image: string | null;
  variants: string[];
};

export type ImportPreviewLine = ParsedLine & { match: ImportMatch | null; error?: string };
export type ImportPreview = { lines: ImportPreviewLine[]; errors: ParseError[] };

function nameMatches(a: string, b: string) {
  const x = normalizeName(a);
  const y = normalizeName(b);
  return x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `);
}

/** Resolves TCGPlayer export lines to TCGdex cards (set code + number, falling back to name search). */
export async function previewTcgplayerImport(text: string): Promise<ImportPreview> {
  const { lines, errors } = parseTcgplayerText(text);
  const allSets = await listSets();
  const setCache = new Map<string, Promise<SetDetail | null>>();
  const loadSet = (id: string) => {
    if (!setCache.has(id)) setCache.set(id, getSet(id).catch(() => null));
    return setCache.get(id)!;
  };

  const candidateCache = new Map<string, Promise<SetDetail[]>>();
  const setsFor = (code: string, total: string | null) => {
    const key = `${code}|${total}`;
    if (!candidateCache.has(key)) {
      const count = total && /^\d+$/.test(total) ? Number(total) : null;
      const ids = count === null ? [] : allSets.filter((s) => s.cardCount?.official === count).map((s) => s.id);
      candidateCache.set(
        key,
        Promise.all(ids.map(loadSet)).then((sets) =>
          sets
            .filter((s): s is SetDetail => !!s)
            .sort((a, b) => Number(b.abbreviation?.official?.toUpperCase() === code) - Number(a.abbreviation?.official?.toUpperCase() === code)),
        ),
      );
    }
    return candidateCache.get(key)!;
  };

  const resolved = await Promise.all(
    lines.map(async (l): Promise<{ set: SetDetail; cardId: string } | null> => {
      for (const set of await setsFor(l.setCode, l.setTotal)) {
        const card = set.cards.find((c) => sameCardNumber(c.localId, l.number));
        if (!card) continue;
        if (set.abbreviation?.official?.toUpperCase() === l.setCode || nameMatches(card.name, l.name)) {
          return { set, cardId: card.id };
        }
      }
      const byName = (await findCardsByName(l.name).catch(() => [])).filter(
        (c) => sameCardNumber(c.localId, l.number) && nameMatches(c.name, l.name),
      );
      const sets = await Promise.all(byName.map((c) => loadSet(setIdFromCardId(c.id) ?? "")));
      let best: { set: SetDetail; cardId: string } | null = null;
      byName.forEach((c, i) => {
        const set = sets[i];
        if (!set) return;
        if (set.abbreviation?.official?.toUpperCase() === l.setCode) best = { set, cardId: c.id };
        else best ??= { set, cardId: c.id };
      });
      return best;
    }),
  );

  const variants = await getVariantsForCards(resolved.flatMap((r) => (r ? [r.cardId] : []))).catch(
    () => ({}) as Record<string, string[]>,
  );

  return {
    errors,
    lines: lines.map((l, i) => {
      const r = resolved[i];
      if (!r) return { ...l, match: null, error: `No card #${l.number} found for set ${l.setCode}` };
      const card = r.set.cards.find((c) => c.id === r.cardId)!;
      return {
        ...l,
        match: {
          cardId: card.id,
          name: card.name,
          localId: card.localId,
          setName: r.set.name,
          image: cardImage(card.image),
          variants: variants[card.id] ?? ["normal"],
        },
      };
    }),
  };
}
