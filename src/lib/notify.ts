import "server-only";
import { headers } from "next/headers";
import { after } from "next/server";
import { getSql } from "@/lib/db";
import { variantLabel } from "@/lib/variants";

export type NotificationKind =
  | "trade_proposed"
  | "trade_countered"
  | "trade_accepted"
  | "trade_declined"
  | "trade_cancelled"
  | "match";

export type NewNotification = { userId: string; kind: NotificationKind; title: string; body?: string | null; link: string };

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

async function siteOrigin(): Promise<string | null> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return null;
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

async function sendEmail(to: string, n: NewNotification, origin: string | null) {
  const url = origin ? `${origin}${n.link}` : null;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [to],
      subject: n.title,
      text: [n.title, n.body, url].filter(Boolean).join("\n\n"),
      html: `<p><strong>${escapeHtml(n.title)}</strong></p>${n.body ? `<p>${escapeHtml(n.body)}</p>` : ""}${
        url ? `<p><a href="${escapeHtml(url)}">Open PokéTrade Binder</a></p>` : ""
      }<p style="color:#64748b;font-size:12px">You can turn these emails off on your profile page.</p>`,
    }),
  });
  if (!res.ok) throw new Error(`Email send failed (${res.status})`);
}

/** Stores in-app notifications and, for users who opted in, emails them after the response is sent. */
export async function notify(items: NewNotification[]) {
  if (items.length === 0) return;
  const sql = await getSql();
  const rows = (await sql.query(
    `WITH ins AS (
       INSERT INTO notifications (user_id, kind, title, body, link)
       SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[])
       RETURNING user_id
     )
     SELECT DISTINCT p.user_id, p.email FROM ins JOIN profiles p ON p.user_id = ins.user_id
     WHERE p.email_notifications AND p.email IS NOT NULL`,
    [
      items.map((i) => i.userId),
      items.map((i) => i.kind),
      items.map((i) => i.title),
      items.map((i) => i.body ?? null),
      items.map((i) => i.link),
    ],
  )) as { user_id: string; email: string }[];
  if (rows.length === 0 || !emailConfigured()) return;
  const emails = new Map(rows.map((r) => [r.user_id, r.email]));
  const origin = await siteOrigin();
  after(async () => {
    await Promise.all(
      items
        .filter((i) => emails.has(i.userId))
        .map((i) => sendEmail(emails.get(i.userId)!, i, origin).catch((err) => console.error("Notification email failed", err))),
    );
  });
}

type MatchCard = { card_id: string; variant: string; card_name: string };

/** Tells trainers who want these exact card variants that `from` now has them for trade (once per card variant). */
export async function notifyMatches(from: { id: string; name: string }, cards: MatchCard[]) {
  if (cards.length === 0) return;
  const sql = await getSql();
  const fresh = (await sql.query(
    `INSERT INTO match_alerts (user_id, from_user_id, card_id, variant)
     SELECT DISTINCT w.user_id, $1, w.card_id, w.variant
     FROM collection_cards w
     JOIN unnest($2::text[], $3::text[]) AS x(card_id, variant) ON x.card_id = w.card_id AND x.variant = w.variant
     WHERE w.list = 'want' AND w.user_id <> $1
     ON CONFLICT DO NOTHING
     RETURNING user_id, card_id, variant`,
    [from.id, cards.map((c) => c.card_id), cards.map((c) => c.variant)],
  )) as { user_id: string; card_id: string; variant: string }[];
  if (fresh.length === 0) return;
  const names = new Map(cards.map((c) => [`${c.card_id}|${c.variant}`, `${c.card_name} (${variantLabel(c.variant)})`]));
  const byUser = new Map<string, string[]>();
  for (const r of fresh) byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), names.get(`${r.card_id}|${r.variant}`) ?? r.card_id]);
  await notify(
    [...byUser].map(([userId, list]) => ({
      userId,
      kind: "match" as const,
      title:
        list.length === 1
          ? `${from.name} has ${list[0]} for trade`
          : `${from.name} has ${list.length} cards you want for trade`,
      body: list.length === 1 ? "It's on your want list." : `${list.slice(0, 5).join(", ")}${list.length > 5 ? ", …" : ""}`,
      link: `/trades/new?with=${encodeURIComponent(from.id)}`,
    })),
  );
}
