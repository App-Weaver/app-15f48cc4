import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { counterTrade } from "@/app/actions";
import { TradeEditor } from "@/components/TradeEditor";
import { getMatches, getTrade } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { buildCandidates, selectionOf } from "@/lib/trade-candidates";

export const metadata = { title: "Counter-offer · PokéTrade Binder" };

const errors: Record<string, string> = {
  empty: "Select at least one card to trade.",
  unavailable: "Some of those cards are no longer available for trade. Please review the selection.",
};

export default async function CounterPage({ params, searchParams }: PageProps<"/trades/[tradeId]/counter">) {
  const user = await requireUser();
  const { tradeId } = await params;
  const { error } = await searchParams;
  const result = await getTrade(tradeId, user.id);
  if (!result) notFound();
  const { trade, items } = result;
  if (trade.status !== "pending" || trade.awaiting_user_id !== user.id) redirect(`/trades/${trade.id}`);
  const isProposer = trade.proposer_id === user.id;
  const otherId = isProposer ? trade.recipient_id : trade.proposer_id;
  const otherName = isProposer ? trade.recipient_name : trade.proposer_name;
  const mine = items.filter((i) => i.from_user_id === user.id);
  const theirs = items.filter((i) => i.from_user_id !== user.id);
  const [matchGive, matchGet] = await Promise.all([getMatches(user.id, otherId), getMatches(otherId, user.id)]);
  const [give, get] = await Promise.all([buildCandidates(user.id, matchGive, mine), buildCandidates(otherId, matchGet, theirs)]);

  return (
    <div className="space-y-6">
      <Link href={`/trades/${trade.id}`} className="text-sm text-slate-500 hover:text-slate-900">← Back to trade</Link>
      <div>
        <h1 className="text-3xl font-bold">Counter-offer to {otherName}</h1>
        <p className="mt-1 text-slate-600">
          The current offer is pre-selected. Add or remove cards on either side or change quantities, then send it back.
        </p>
      </div>
      {typeof error === "string" && errors[error] && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{errors[error]}</p>
      )}
      <TradeEditor
        action={counterTrade}
        hidden={{ tradeId: trade.id }}
        partnerName={otherName}
        give={give}
        get={get}
        initialGive={selectionOf(mine)}
        initialGet={selectionOf(theirs)}
        submitLabel="Send counter-offer"
        messagePlaceholder="Could you add the reverse holo too?"
      />
    </div>
  );
}
