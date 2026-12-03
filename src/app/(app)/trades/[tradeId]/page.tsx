import Link from "next/link";
import { notFound } from "next/navigation";
import { respondToTrade } from "@/app/actions";
import { CardImage } from "@/components/CardImage";
import { VariantBadge } from "@/components/VariantBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { getTrade, type TradeItem } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { cardImage } from "@/lib/tcg";

const errors: Record<string, string> = {
  closed: "This trade has already been closed.",
  forbidden: "You can't perform that action on this trade.",
  unavailable: "One or more cards are no longer in the owner's collection, so the trade can't be completed.",
};

export default async function TradePage({ params, searchParams }: PageProps<"/trades/[tradeId]">) {
  const user = await requireUser();
  const { tradeId } = await params;
  const { error } = await searchParams;
  const result = await getTrade(tradeId, user.id);
  if (!result) notFound();
  const { trade, items } = result;
  const isProposer = trade.proposer_id === user.id;
  const otherName = isProposer ? trade.recipient_name : trade.proposer_name;
  const mine = items.filter((i) => i.from_user_id === user.id);
  const theirs = items.filter((i) => i.from_user_id !== user.id);

  return (
    <div className="space-y-6">
      <Link href="/trades" className="text-sm text-slate-500 hover:text-slate-900">← Trades</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold">Trade with {otherName}</h1>
        <StatusBadge status={trade.status} />
      </div>
      <p className="text-sm text-slate-500">
        Proposed by {isProposer ? "you" : trade.proposer_name} on {new Date(trade.created_at).toLocaleString()}
      </p>
      {typeof error === "string" && errors[error] && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{errors[error]}</p>
      )}
      {trade.message && (
        <blockquote className="card border-l-4 border-l-red-400 p-4 text-slate-700">“{trade.message}”</blockquote>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <ItemList title="You give" items={mine} />
        <ItemList title="You get" items={theirs} />
      </div>
      {trade.status === "pending" && (
        <div className="card flex flex-wrap items-center gap-3 p-5">
          {isProposer ? (
            <>
              <p className="flex-1 text-sm text-slate-600">Waiting for {otherName} to respond.</p>
              <DecisionButton tradeId={trade.id} decision="cancel" label="Cancel trade" className="btn-secondary" />
            </>
          ) : (
            <>
              <p className="flex-1 text-sm text-slate-600">
                Accepting moves the cards between your collections and updates both want lists.
              </p>
              <DecisionButton tradeId={trade.id} decision="decline" label="Decline" className="btn-secondary" />
              <DecisionButton tradeId={trade.id} decision="accept" label="Accept trade" className="btn-primary" />
            </>
          )}
        </div>
      )}
    </div>
  );
}

function DecisionButton({ tradeId, decision, label, className }: { tradeId: string; decision: string; label: string; className: string }) {
  return (
    <form action={respondToTrade}>
      <input type="hidden" name="tradeId" value={tradeId} />
      <input type="hidden" name="decision" value={decision} />
      <button className={`btn ${className}`}>{label}</button>
    </form>
  );
}

function ItemList({ title, items }: { title: string; items: TradeItem[] }) {
  return (
    <section className="card p-5">
      <h2 className="text-lg font-semibold">{title} <span className="text-sm font-normal text-slate-500">({items.length})</span></h2>
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">Nothing.</p>
      ) : (
        <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
          {items.map((c) => (
            <li key={`${c.from_user_id}-${c.card_id}-${c.variant}`}>
              <CardImage src={cardImage(c.image_url)} alt={c.card_name} />
              <p className="mt-1 truncate text-xs font-medium">{c.card_name}</p>
              <p className="truncate text-[11px] text-slate-500">{c.set_name ?? c.set_id} #{c.local_id}</p>
              <VariantBadge variant={c.variant} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
