import Link from "next/link";
import { notFound } from "next/navigation";
import { proposeTrade } from "@/app/actions";
import { TradeEditor } from "@/components/TradeEditor";
import { getMatches, getProfile } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { buildCandidates, selectionOf } from "@/lib/trade-candidates";

export const metadata = { title: "New trade · PokéTrade Binder" };

const errors: Record<string, string> = {
  empty: "Select at least one card to trade.",
  unavailable: "Some of those cards are no longer available for trade. Please review the selection.",
};

export default async function NewTradePage({ searchParams }: PageProps<"/trades/new">) {
  const user = await requireUser();
  const { with: withParam, error } = await searchParams;
  const partnerId = typeof withParam === "string" ? withParam : "";
  if (!partnerId || partnerId === user.id) notFound();
  const partner = await getProfile(partnerId);
  if (!partner) notFound();
  const [matchGive, matchGet] = await Promise.all([getMatches(user.id, partnerId), getMatches(partnerId, user.id)]);
  const [give, get] = await Promise.all([buildCandidates(user.id, matchGive), buildCandidates(partnerId, matchGet)]);

  return (
    <div className="space-y-6">
      <Link href="/trades" className="text-sm text-slate-500 hover:text-slate-900">← Trades</Link>
      <div>
        <h1 className="text-3xl font-bold">Trade with {partner.display_name}</h1>
        <p className="mt-1 text-slate-600">
          Suggested cards are pre-selected. Tap a card to add or remove it, adjust quantities, or auto-balance by value.
        </p>
      </div>
      {typeof error === "string" && errors[error] && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{errors[error]}</p>
      )}
      {give.length + get.length === 0 ? (
        <div className="card p-8 text-center text-slate-600">
          Neither of you has any cards for trade yet. Add cards to your{" "}
          <Link href="/collection?list=have" className="text-red-600 underline">trade list</Link> or{" "}
          <Link href="/collection?list=want" className="text-red-600 underline">want list</Link>.
        </div>
      ) : (
        <>
          {matchGive.length + matchGet.length === 0 && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              No overlap yet: {partner.display_name} doesn&apos;t have any cards on your want list, and doesn&apos;t want any of the cards you want to trade.
              You can still pick cards from either side below.
            </p>
          )}
          <TradeEditor
            action={proposeTrade}
            hidden={{ partnerId }}
            partnerName={partner.display_name}
            give={give}
            get={get}
            initialGive={selectionOf(matchGive)}
            initialGet={selectionOf(matchGet)}
            submitLabel="Send trade proposal"
            messagePlaceholder="Happy to meet up at league night!"
          />
        </>
      )}
    </div>
  );
}
