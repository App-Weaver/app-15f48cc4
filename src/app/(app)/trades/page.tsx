import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { findPartners, listTrades, searchProfiles } from "@/lib/data";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Trades · PokéTrade Binder" };

export default async function TradesPage({ searchParams }: PageProps<"/trades">) {
  const user = await requireUser();
  const { q } = await searchParams;
  const term = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const [partners, trades, found] = await Promise.all([
    findPartners(user.id),
    listTrades(user.id),
    term ? searchProfiles(user.id, term) : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Trades</h1>
        <p className="mt-1 text-slate-600">Pick a trainer and we&apos;ll suggest which cards to swap.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-6">
          <h2 className="text-lg font-semibold">Best matches for you</h2>
          <p className="text-sm text-slate-500">Trainers whose lists overlap with yours.</p>
          {partners.length === 0 ? (
            <p className="mt-4 text-sm text-slate-600">No matches yet — add more cards to trade and cards you want, or search for a friend.</p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {partners.map((p) => (
                <li key={p.user_id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{p.display_name}</p>
                    <p className="text-xs text-slate-500">
                      You get {p.get_count} · You give {p.give_count}
                    </p>
                  </div>
                  <Link href={`/trades/new?with=${encodeURIComponent(p.user_id)}`} className="btn btn-primary py-1.5">
                    Set up trade
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-6">
          <h2 className="text-lg font-semibold">Find a trainer</h2>
          <p className="text-sm text-slate-500">Search by trainer name or exact email address.</p>
          <form className="mt-4 flex gap-2">
            <input name="q" defaultValue={term} placeholder="Trainer name or email" className="input" />
            <button className="btn btn-secondary">Search</button>
          </form>
          {term && (
            <ul className="mt-4 divide-y divide-slate-100">
              {found.length === 0 && <li className="py-3 text-sm text-slate-500">No trainers found.</li>}
              {found.map((p) => (
                <li key={p.user_id} className="flex items-center justify-between py-3">
                  <span className="font-medium">{p.display_name}</span>
                  <Link href={`/trades/new?with=${encodeURIComponent(p.user_id)}`} className="btn btn-secondary py-1.5">
                    Compare lists
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card p-6">
        <h2 className="text-lg font-semibold">Your trades</h2>
        {trades.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">No trades yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {trades.map((t) => {
              const incoming = t.recipient_id === user.id;
              const other = incoming ? t.proposer_name : t.recipient_name;
              const myTurn = t.status === "pending" && t.awaiting_user_id === user.id;
              return (
                <li key={t.id}>
                  <Link href={`/trades/${t.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-slate-50">
                    <div>
                      <p className="font-medium">
                        {incoming ? `From ${other}` : `To ${other}`}
                        {myTurn && (
                          <span className="ml-2 text-xs font-semibold text-red-600">Needs your response</span>
                        )}
                      </p>
                      <p className="text-xs text-slate-500">
                        {t.item_count} card{t.item_count === 1 ? "" : "s"} · {new Date(t.created_at).toLocaleDateString()}
                        {t.revision > 1 && ` · Round ${t.revision}`}
                      </p>
                    </div>
                    <StatusBadge status={t.status} />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
