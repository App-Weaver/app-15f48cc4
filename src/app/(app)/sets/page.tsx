/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { getSetProgress } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { listSets } from "@/lib/tcg";

export const metadata = { title: "Sets · PokéTrade Binder" };

export default async function SetsPage({ searchParams }: PageProps<"/sets">) {
  const user = await requireUser();
  const { q } = await searchParams;
  const term = typeof q === "string" ? q.trim().toLowerCase() : "";
  const [sets, progress] = await Promise.all([listSets(), getSetProgress(user.id)]);
  const filtered = sets
    .filter((s) => s.cardCount?.total > 0)
    .filter((s) => !term || s.name.toLowerCase().includes(term) || s.id.toLowerCase().includes(term))
    .reverse();
  const started = filtered.filter((s) => progress[s.id]?.owned);
  const rest = filtered.filter((s) => !progress[s.id]?.owned);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Sets</h1>
          <p className="mt-1 text-slate-600">Open a set to check off the cards you want to trade and the cards you want.</p>
        </div>
        <form className="flex gap-2">
          <input name="q" defaultValue={term} placeholder="Search sets…" className="input w-64" />
          <button className="btn btn-secondary">Search</button>
        </form>
      </div>
      {started.length > 0 && <SetList title="In progress" sets={started} progress={progress} />}
      <SetList title={started.length ? "All other sets" : "All sets"} sets={rest} progress={progress} />
    </div>
  );
}

function SetList({
  title,
  sets,
  progress,
}: {
  title: string;
  sets: Awaited<ReturnType<typeof listSets>>;
  progress: Record<string, { owned: number; wanted: number }>;
}) {
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">{title} ({sets.length})</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {sets.map((s) => {
          const owned = progress[s.id]?.owned ?? 0;
          const total = s.cardCount.total;
          const pct = Math.min(100, Math.round((owned / total) * 100));
          return (
            <li key={s.id}>
              <Link href={`/sets/${encodeURIComponent(s.id)}`} className="card flex items-center gap-4 p-4 hover:border-red-300">
                <div className="flex h-12 w-20 shrink-0 items-center justify-center">
                  {s.logo ? (
                    <img src={`${s.logo}.webp`} alt="" loading="lazy" className="max-h-12 max-w-20 object-contain" />
                  ) : (
                    <span className="text-xs text-slate-400">{s.id}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{s.name}</p>
                  <p className="text-xs text-slate-500">{owned} / {total} cards</p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full bg-gradient-to-r from-red-500 to-amber-400" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
