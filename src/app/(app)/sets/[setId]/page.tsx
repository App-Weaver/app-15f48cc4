/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { notFound } from "next/navigation";
import { CardGrid } from "@/components/CardGrid";
import { getCardStates } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { cardImage, getSet } from "@/lib/tcg";

export default async function SetPage({ params }: PageProps<"/sets/[setId]">) {
  const user = await requireUser();
  const { setId } = await params;
  const set = await getSet(decodeURIComponent(setId));
  if (!set) notFound();
  const states = await getCardStates(user.id, set.cards.map((c) => c.id));

  return (
    <div className="space-y-6">
      <Link href="/sets" className="text-sm text-slate-500 hover:text-slate-900">← All sets</Link>
      <div className="flex flex-wrap items-center gap-5">
        {set.logo && <img src={`${set.logo}.webp`} alt="" className="h-16 max-w-48 object-contain" />}
        <div>
          <h1 className="text-3xl font-bold">{set.name}</h1>
          <p className="text-sm text-slate-500">
            {set.serie?.name ? `${set.serie.name} · ` : ""}
            {set.releaseDate ? `Released ${set.releaseDate} · ` : ""}
            {set.cards.length} cards
          </p>
        </div>
      </div>
      <CardGrid
        showProgress
        initialStates={states}
        variantsUrl={`/api/catalog/variants?set=${encodeURIComponent(set.id)}`}
        cards={set.cards.map((c) => ({ id: c.id, name: c.name, localId: c.localId, image: cardImage(c.image) }))}
      />
    </div>
  );
}
