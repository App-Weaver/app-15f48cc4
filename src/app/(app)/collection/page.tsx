import Link from "next/link";
import { changeQuantity, removeFromList } from "@/app/actions";
import { CardImage } from "@/components/CardImage";
import { VariantBadge } from "@/components/VariantBadge";
import { getCollection, type ListKind } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { cardImage } from "@/lib/tcg";

export const metadata = { title: "My lists · PokéTrade Binder" };

export default async function CollectionPage({ searchParams }: PageProps<"/collection">) {
  const user = await requireUser();
  const { list: listParam } = await searchParams;
  const list: ListKind = listParam === "want" ? "want" : "have";
  const cards = await getCollection(user.id, list);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">My lists</h1>
          <p className="mt-1 text-slate-600">Adjust quantities or remove cards. Add more from Sets, Search, or{" "}
            <Link href="/import" className="text-red-600 underline">import from TCGPlayer</Link>.
          </p>
        </div>
        <div className="flex rounded-lg bg-white p-1 ring-1 ring-slate-200">
          {(["have", "want"] as const).map((l) => (
            <Link
              key={l}
              href={`/collection?list=${l}`}
              className={`rounded-md px-4 py-1.5 text-sm font-semibold ${list === l ? "bg-slate-900 text-white" : "text-slate-600"}`}
            >
              {l === "have" ? "Cards I want to trade" : "Cards I want"}
            </Link>
          ))}
        </div>
      </div>
      {cards.length === 0 ? (
        <div className="card p-10 text-center text-slate-600">
          Nothing here yet. <Link href="/sets" className="text-red-600 underline">Browse sets</Link> or{" "}
          <Link href="/search" className="text-red-600 underline">search for cards</Link>.
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {cards.map((c) => (
            <li key={`${c.card_id}|${c.variant}`} className="card flex flex-col gap-2 p-2">
              <CardImage src={cardImage(c.image_url)} alt={c.card_name} />
              <div className="px-1 text-xs">
                <p className="truncate font-semibold" title={c.card_name}>{c.card_name}</p>
                <p className="truncate text-slate-500">#{c.local_id} · {c.set_name ?? c.set_id}</p>
                <div className="mt-1"><VariantBadge variant={c.variant} /></div>
              </div>
              <div className="flex items-center justify-between gap-1">
                <form action={changeQuantity}>
                  <input type="hidden" name="cardId" value={c.card_id} />
                  <input type="hidden" name="variant" value={c.variant} />
                  <input type="hidden" name="list" value={list} />
                  <input type="hidden" name="delta" value="-1" />
                  <button disabled={c.quantity <= 1} className="h-7 w-7 rounded-md bg-slate-100 font-bold disabled:opacity-40" aria-label="Decrease">−</button>
                </form>
                <span className="text-sm font-semibold">×{c.quantity}</span>
                <form action={changeQuantity}>
                  <input type="hidden" name="cardId" value={c.card_id} />
                  <input type="hidden" name="variant" value={c.variant} />
                  <input type="hidden" name="list" value={list} />
                  <input type="hidden" name="delta" value="1" />
                  <button className="h-7 w-7 rounded-md bg-slate-100 font-bold" aria-label="Increase">+</button>
                </form>
              </div>
              <form action={removeFromList}>
                <input type="hidden" name="cardId" value={c.card_id} />
                <input type="hidden" name="variant" value={c.variant} />
                <input type="hidden" name="list" value={list} />
                <button className="w-full rounded-md py-1 text-xs font-medium text-red-600 hover:bg-red-50">Remove</button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
