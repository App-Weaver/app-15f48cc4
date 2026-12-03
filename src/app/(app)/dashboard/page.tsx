import Link from "next/link";
import { findPartners, getStats } from "@/lib/data";
import { requireUser } from "@/lib/session";

export default async function DashboardPage() {
  const user = await requireUser();
  const [stats, partners] = await Promise.all([getStats(user.id), findPartners(user.id, 5)]);
  const tiles = [
    { label: "Cards I want to trade", value: stats.haves, sub: `${stats.have_variants} variants · ${stats.have_copies} copies`, href: "/collection?list=have" },
    { label: "Cards wanted", value: stats.wants, sub: "on your wishlist", href: "/collection?list=want" },
    { label: "Incoming trades", value: stats.incoming, sub: "awaiting your reply", href: "/trades" },
    { label: "Outgoing trades", value: stats.outgoing, sub: "waiting on others", href: "/trades" },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Hi, {user.name}!</h1>
        <p className="mt-1 text-slate-600">Here&apos;s what&apos;s happening with your collection.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="card p-5 hover:border-red-300">
            <p className="text-sm text-slate-500">{t.label}</p>
            <p className="mt-1 text-3xl font-bold">{t.value}</p>
            <p className="text-xs text-slate-400">{t.sub}</p>
          </Link>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card p-6 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Suggested trading partners</h2>
            <Link href="/trades" className="text-sm font-medium text-red-600 hover:underline">See all</Link>
          </div>
          {partners.length === 0 ? (
            <p className="mt-4 text-sm text-slate-600">
              No matches yet. Add more cards to your <Link className="text-red-600 underline" href="/sets">trade and want lists</Link> so we can find trainers who match.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {partners.map((p) => (
                <li key={p.user_id} className="flex items-center justify-between gap-4 py-3">
                  <div>
                    <p className="font-medium">{p.display_name}</p>
                    <p className="text-xs text-slate-500">
                      Has {p.get_count} card{p.get_count === 1 ? "" : "s"} you want · wants {p.give_count} of yours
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
        <section className="card space-y-3 p-6">
          <h2 className="text-lg font-semibold">Quick actions</h2>
          <Link href="/sets" className="btn btn-secondary w-full">Browse sets & check off cards</Link>
          <Link href="/search" className="btn btn-secondary w-full">Search for a card</Link>
          <Link href="/trades" className="btn btn-secondary w-full">Find someone to trade with</Link>
        </section>
      </div>
    </div>
  );
}
