import Link from "next/link";
import { notFound } from "next/navigation";
import { respondToTrade } from "@/app/actions";
import { CardImage } from "@/components/CardImage";
import { PriceTag, TradeBalance } from "@/components/TradeBalance";
import { TradeAnalysis } from "@/components/TradeAnalysis";
import { VariantBadge } from "@/components/VariantBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { getTrade, getTradeRevisions, type TradeItem, type TradeRevision } from "@/lib/data";
import { getPrices, priceKey } from "@/lib/prices";
import { requireUser } from "@/lib/session";
import { cardImage } from "@/lib/tcg";
import { formatUsd, sideTotal } from "@/lib/trade-balance";
import { variantLabel } from "@/lib/variants";

const errors: Record<string, string> = {
  closed: "This trade has already been closed.",
  forbidden: "It's not your turn to respond to this trade.",
  unavailable: "One or more cards are no longer in the owner's collection, so the trade can't be completed.",
};

type Prices = Record<string, number | null>;

export default async function TradePage({ params, searchParams }: PageProps<"/trades/[tradeId]">) {
  const user = await requireUser();
  const { tradeId } = await params;
  const { error } = await searchParams;
  const result = await getTrade(tradeId, user.id);
  if (!result) notFound();
  const { trade, items } = result;
  const revisions = await getTradeRevisions(trade.id);
  const prices = await getPrices([...items, ...revisions.flatMap((r) => r.items)]);
  const isProposer = trade.proposer_id === user.id;
  const otherName = isProposer ? trade.recipient_name : trade.proposer_name;
  const myTurn = trade.awaiting_user_id === user.id;
  const mine = items.filter((i) => i.from_user_id === user.id);
  const theirs = items.filter((i) => i.from_user_id !== user.id);
  const value = (list: TradeItem[]) =>
    sideTotal(list.map((i) => ({ key: priceKey(i.card_id, i.variant), price: prices[priceKey(i.card_id, i.variant)] ?? null, quantity: i.quantity })));
  const g = value(mine);
  const t = value(theirs);

  return (
    <div className="space-y-6">
      <Link href="/trades" className="text-sm text-slate-500 hover:text-slate-900">← Trades</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold">Trade with {otherName}</h1>
        <StatusBadge status={trade.status} />
        {trade.revision > 1 && <span className="text-sm text-slate-500">Round {trade.revision}</span>}
      </div>
      <p className="text-sm text-slate-500">
        Proposed by {isProposer ? "you" : trade.proposer_name} on {new Date(trade.created_at).toLocaleString()}
      </p>
      {typeof error === "string" && errors[error] && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{errors[error]}</p>
      )}
      {trade.status === "pending" && myTurn && <TradeAnalysis tradeId={trade.id} revision={trade.revision} />}
      <TradeBalance give={g.total} get={t.total} unpriced={g.unpriced + t.unpriced} />
      <div className="grid gap-6 lg:grid-cols-2">
        <ItemList title="You give" items={mine} prices={prices} />
        <ItemList title="You get" items={theirs} prices={prices} />
      </div>
      {trade.status === "pending" && (
        <div className="card flex flex-wrap items-center gap-3 p-5">
          {myTurn ? (
            <>
              <p className="flex-1 text-sm text-slate-600">
                Accepting moves the cards between your collections and updates both want lists.
              </p>
              <DecisionButton tradeId={trade.id} decision="decline" label="Decline" className="btn-secondary" />
              <Link href={`/trades/${trade.id}/counter`} className="btn btn-secondary">Counter-offer</Link>
              <DecisionButton tradeId={trade.id} decision="accept" label="Accept trade" className="btn-primary" />
            </>
          ) : (
            <>
              <p className="flex-1 text-sm text-slate-600">Waiting for {otherName} to respond.</p>
              <DecisionButton tradeId={trade.id} decision="cancel" label="Cancel trade" className="btn-secondary" />
            </>
          )}
        </div>
      )}
      <History revisions={revisions} userId={user.id} prices={prices} />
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

function ItemList({ title, items, prices }: { title: string; items: TradeItem[]; prices: Prices }) {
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
              <div className="flex flex-wrap items-center gap-1">
                <VariantBadge variant={c.variant} />
                <PriceTag price={prices[priceKey(c.card_id, c.variant)] ?? null} quantity={c.quantity} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type Change = { text: string; tone: "add" | "remove" | "change" };

function diff(prev: TradeItem[], next: TradeItem[], userId: string): Change[] {
  const k = (i: TradeItem) => `${i.from_user_id}|${i.card_id}|${i.variant}`;
  const before = new Map(prev.map((i) => [k(i), i]));
  const after = new Map(next.map((i) => [k(i), i]));
  const who = (i: TradeItem) => (i.from_user_id === userId ? "from you" : "from them");
  const name = (i: TradeItem) => `${i.card_name} (${variantLabel(i.variant)})`;
  const out: Change[] = [];
  for (const [key, i] of after) {
    const old = before.get(key);
    if (!old) out.push({ tone: "add", text: `Added ${i.quantity > 1 ? `${i.quantity}× ` : ""}${name(i)} ${who(i)}` });
    else if (old.quantity !== i.quantity) out.push({ tone: "change", text: `${name(i)} ${who(i)}: ${old.quantity} → ${i.quantity}` });
  }
  for (const [key, i] of before) {
    if (!after.has(key)) out.push({ tone: "remove", text: `Removed ${name(i)} ${who(i)}` });
  }
  return out;
}

function History({ revisions, userId, prices }: { revisions: TradeRevision[]; userId: string; prices: Prices }) {
  if (revisions.length === 0) return null;
  const tones = { add: "text-green-700", remove: "text-red-700", change: "text-amber-800" };
  return (
    <section className="card p-5">
      <h2 className="text-lg font-semibold">History</h2>
      <ol className="mt-4 space-y-4 border-l-2 border-slate-200 pl-4">
        {[...revisions].reverse().map((r) => {
          const prev = revisions.find((x) => x.revision === r.revision - 1);
          const author = r.author_id === userId ? "You" : r.author_name;
          const total = (from: (i: TradeItem) => boolean) =>
            sideTotal(
              r.items.filter(from).map((i) => ({ key: priceKey(i.card_id, i.variant), price: prices[priceKey(i.card_id, i.variant)] ?? null, quantity: i.quantity })),
            ).total;
          const changes = prev ? diff(prev.items, r.items, userId) : [];
          return (
            <li key={r.id}>
              <p className="text-sm font-semibold">
                {r.revision === 1 ? `${author} proposed the trade` : `${author} sent a counter-offer`}
                <span className="ml-2 font-normal text-slate-500">
                  Round {r.revision} · {new Date(r.created_at).toLocaleString()}
                </span>
              </p>
              <p className="text-xs text-slate-500">
                You give {formatUsd(total((i) => i.from_user_id === userId))} · You get {formatUsd(total((i) => i.from_user_id !== userId))} ·{" "}
                {r.items.length} card{r.items.length === 1 ? "" : "s"}
              </p>
              {r.message && <p className="mt-1 text-sm text-slate-700">“{r.message}”</p>}
              {changes.length > 0 && (
                <ul className="mt-1 space-y-0.5 text-sm">
                  {changes.map((c, i) => (
                    <li key={i} className={tones[c.tone]}>{c.text}</li>
                  ))}
                </ul>
              )}
              {prev && changes.length === 0 && <p className="mt-1 text-sm text-slate-500">No card changes.</p>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
