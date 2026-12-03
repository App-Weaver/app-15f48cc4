import Link from "next/link";
import { notFound } from "next/navigation";
import { proposeTrade } from "@/app/actions";
import { CardImage } from "@/components/CardImage";
import { VariantBadge } from "@/components/VariantBadge";
import { getMatches, getProfile, type SuggestedCard } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { cardImage } from "@/lib/tcg";

export const metadata = { title: "New trade · PokéTrade Binder" };

export default async function NewTradePage({ searchParams }: PageProps<"/trades/new">) {
  const user = await requireUser();
  const { with: withParam, error } = await searchParams;
  const partnerId = typeof withParam === "string" ? withParam : "";
  if (!partnerId || partnerId === user.id) notFound();
  const partner = await getProfile(partnerId);
  if (!partner) notFound();
  const [give, get] = await Promise.all([getMatches(user.id, partnerId), getMatches(partnerId, user.id)]);

  return (
    <div className="space-y-6">
      <Link href="/trades" className="text-sm text-slate-500 hover:text-slate-900">← Trades</Link>
      <div>
        <h1 className="text-3xl font-bold">Trade with {partner.display_name}</h1>
        <p className="mt-1 text-slate-600">
          Suggested cards are pre-selected. Uncheck anything you don&apos;t want to include.
        </p>
      </div>
      {error === "empty" && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Select at least one card to trade.</p>
      )}
      {give.length + get.length === 0 ? (
        <div className="card p-8 text-center text-slate-600">
          No overlap yet: {partner.display_name} doesn&apos;t have any cards on your want list, and doesn&apos;t want any of the cards you want to trade.
          Try adding more cards to your <Link href="/collection?list=want" className="text-red-600 underline">want list</Link>.
        </div>
      ) : (
        <form action={proposeTrade} className="space-y-6">
          <input type="hidden" name="partnerId" value={partnerId} />
          <div className="grid gap-6 lg:grid-cols-2">
            <Side
              title="You give"
              subtitle={`Cards you want to trade that ${partner.display_name} wants`}
              name="give"
              cards={give}
              accent="ring-red-400"
            />
            <Side
              title="You get"
              subtitle={`Cards ${partner.display_name} has that you want`}
              name="get"
              cards={get}
              accent="ring-green-500"
            />
          </div>
          <div className="card space-y-3 p-6">
            <label className="block text-sm font-medium">
              Message (optional)
              <textarea name="message" maxLength={500} rows={3} className="input mt-1" placeholder="Happy to meet up at league night!" />
            </label>
            <button className="btn btn-primary">Send trade proposal</button>
          </div>
        </form>
      )}
    </div>
  );
}

function Side({
  title,
  subtitle,
  name,
  cards,
  accent,
}: {
  title: string;
  subtitle: string;
  name: string;
  cards: SuggestedCard[];
  accent: string;
}) {
  return (
    <section className="card p-5">
      <h2 className="text-lg font-semibold">{title} <span className="text-sm font-normal text-slate-500">({cards.length})</span></h2>
      <p className="text-sm text-slate-500">{subtitle}</p>
      {cards.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">No suggestions on this side.</p>
      ) : (
        <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
          {cards.map((c) => (
            <li key={`${c.card_id}|${c.variant}`}>
              <label className="group block cursor-pointer">
                <input type="checkbox" name={name} value={`${c.card_id}|${c.variant}`} defaultChecked className="peer sr-only" />
                <div className={`rounded-lg p-1 opacity-50 ring-0 transition peer-checked:opacity-100 peer-checked:ring-2 ${accent}`}>
                  <CardImage src={cardImage(c.image_url)} alt={c.card_name} />
                </div>
                <p className="mt-1 truncate text-xs font-medium" title={c.card_name}>{c.card_name}</p>
                <p className="truncate text-[11px] text-slate-500">{c.set_name ?? c.set_id} #{c.local_id}</p>
                <VariantBadge variant={c.variant} />
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
