import { CardGrid } from "@/components/CardGrid";
import { getCardStates } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { cardImage, searchCards, setIdFromCardId } from "@/lib/tcg";

export const metadata = { title: "Search · PokéTrade Binder" };

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const user = await requireUser();
  const { q } = await searchParams;
  const term = typeof q === "string" ? q.trim().slice(0, 60) : "";
  const results = term ? await searchCards(term) : [];
  const states = await getCardStates(user.id, results.map((c) => c.id));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Search cards</h1>
        <p className="mt-1 text-slate-600">Find any card by name and add it to the cards you want to trade or the cards you want.</p>
      </div>
      <form className="flex max-w-xl gap-2">
        <input name="q" defaultValue={term} placeholder="e.g. Charizard, Pikachu ex, Umbreon VMAX" className="input" autoFocus />
        <button className="btn btn-primary">Search</button>
      </form>
      {term && results.length === 0 && <p className="text-slate-500">No cards found for “{term}”.</p>}
      {results.length > 0 && (
        <CardGrid
          key={term}
          initialStates={states}
          variantsUrl={`/api/catalog/variants?ids=${results.slice(0, 100).map((c) => encodeURIComponent(c.id)).join(",")}`}
          cards={results.map((c) => ({
            id: c.id,
            name: c.name,
            localId: c.localId,
            image: cardImage(c.image),
            setName: setIdFromCardId(c.id) ?? undefined,
          }))}
        />
      )}
    </div>
  );
}
