import "server-only";
import { getSql } from "@/lib/db";

export type ListKind = "have" | "want";

export type CollectionCard = {
  card_id: string;
  variant: string;
  list: ListKind;
  quantity: number;
  card_name: string;
  set_id: string | null;
  set_name: string | null;
  local_id: string | null;
  image_url: string | null;
};

export type CardState = { have: number; want: number };
/** card_id -> variant -> state */
export type CardStates = Record<string, Record<string, CardState>>;

export type Partner = {
  user_id: string;
  display_name: string;
  give_count: number;
  get_count: number;
};

export type SuggestedCard = {
  card_id: string;
  variant: string;
  card_name: string;
  set_id: string | null;
  set_name: string | null;
  local_id: string | null;
  image_url: string | null;
  quantity: number;
};

export type TradeSummary = {
  id: string;
  status: "pending" | "accepted" | "declined" | "cancelled";
  proposer_id: string;
  recipient_id: string;
  proposer_name: string;
  recipient_name: string;
  message: string | null;
  created_at: string;
  item_count: number;
  revision: number;
  awaiting_user_id: string | null;
};

export type TradeItem = SuggestedCard & { from_user_id: string };

async function q<T>(text: string, params: unknown[] = []): Promise<T[]> {
  const sql = await getSql();
  return (await sql.query(text, params)) as T[];
}

export async function getCardStates(userId: string, cardIds: string[]) {
  const states: CardStates = {};
  if (cardIds.length === 0) return states;
  const rows = await q<{ card_id: string; variant: string; list: ListKind; quantity: number }>(
    `SELECT card_id, variant, list, quantity FROM collection_cards
     WHERE user_id = $1 AND card_id = ANY($2::text[])`,
    [userId, cardIds],
  );
  for (const r of rows) {
    states[r.card_id] ??= {};
    states[r.card_id][r.variant] ??= { have: 0, want: 0 };
    states[r.card_id][r.variant][r.list] = r.quantity;
  }
  return states;
}

export async function getSetProgress(userId: string) {
  const rows = await q<{ set_id: string; owned: number; wanted: number }>(
    `SELECT set_id,
            count(DISTINCT card_id) FILTER (WHERE list = 'have')::int AS owned,
            count(DISTINCT card_id) FILTER (WHERE list = 'want')::int AS wanted
     FROM collection_cards WHERE user_id = $1 AND set_id IS NOT NULL
     GROUP BY set_id`,
    [userId],
  );
  return Object.fromEntries(rows.map((r) => [r.set_id, r]));
}

export async function getCollection(userId: string, list: ListKind) {
  return q<CollectionCard>(
    `SELECT card_id, variant, list, quantity, card_name, set_id, set_name, local_id, image_url
     FROM collection_cards WHERE user_id = $1 AND list = $2
     ORDER BY set_name NULLS LAST, set_id, local_id, card_name, variant`,
    [userId, list],
  );
}

export async function getStats(userId: string) {
  const [row] = await q<{ haves: number; have_variants: number; have_copies: number; wants: number; incoming: number; outgoing: number }>(
    `SELECT
       (SELECT count(DISTINCT card_id)::int FROM collection_cards WHERE user_id = $1 AND list = 'have') AS haves,
       (SELECT count(*)::int FROM collection_cards WHERE user_id = $1 AND list = 'have') AS have_variants,
       (SELECT coalesce(sum(quantity), 0)::int FROM collection_cards WHERE user_id = $1 AND list = 'have') AS have_copies,
       (SELECT count(*)::int FROM collection_cards WHERE user_id = $1 AND list = 'want') AS wants,
       (SELECT count(*)::int FROM trades WHERE awaiting_user_id = $1 AND status = 'pending') AS incoming,
       (SELECT count(*)::int FROM trades
          WHERE (proposer_id = $1 OR recipient_id = $1) AND awaiting_user_id <> $1 AND status = 'pending') AS outgoing`,
    [userId],
  );
  return row;
}

export async function findPartners(userId: string, limit = 20) {
  return q<Partner>(
    `WITH give AS (
       SELECT w.user_id, count(*)::int AS c
       FROM collection_cards h
       JOIN collection_cards w ON w.card_id = h.card_id AND w.variant = h.variant AND w.list = 'want'
       WHERE h.user_id = $1 AND h.list = 'have' AND w.user_id <> $1
       GROUP BY w.user_id
     ), get AS (
       SELECT h.user_id, count(*)::int AS c
       FROM collection_cards w
       JOIN collection_cards h ON h.card_id = w.card_id AND h.variant = w.variant AND h.list = 'have'
       WHERE w.user_id = $1 AND w.list = 'want' AND h.user_id <> $1
       GROUP BY h.user_id
     )
     SELECT p.user_id, p.display_name,
            coalesce(give.c, 0) AS give_count, coalesce(get.c, 0) AS get_count
     FROM profiles p
     LEFT JOIN give ON give.user_id = p.user_id
     LEFT JOIN get ON get.user_id = p.user_id
     WHERE p.user_id <> $1 AND (give.c > 0 OR get.c > 0)
     ORDER BY least(coalesce(give.c, 0), coalesce(get.c, 0)) DESC,
              coalesce(give.c, 0) + coalesce(get.c, 0) DESC, p.display_name
     LIMIT $2`,
    [userId, limit],
  );
}

export async function searchProfiles(userId: string, term: string) {
  const t = term.trim();
  if (t.length < 2) return [];
  return q<{ user_id: string; display_name: string }>(
    `SELECT user_id, display_name FROM profiles
     WHERE user_id <> $1 AND (display_name ILIKE '%' || $2 || '%' OR lower(email) = lower($3))
     ORDER BY display_name LIMIT 20`,
    [userId, t.replace(/[%_\\]/g, (c) => `\\${c}`), t],
  );
}

export async function getProfile(userId: string) {
  const [row] = await q<{ user_id: string; display_name: string }>(
    `SELECT user_id, display_name FROM profiles WHERE user_id = $1`,
    [userId],
  );
  return row ?? null;
}

/** Cards `fromId` has that `toId` wants. */
export async function getMatches(fromId: string, toId: string) {
  return q<SuggestedCard>(
    `SELECT h.card_id, h.variant, h.card_name, h.set_id, h.set_name, h.local_id, h.image_url,
            least(h.quantity, w.quantity)::int AS quantity
     FROM collection_cards h
     JOIN collection_cards w ON w.card_id = h.card_id AND w.variant = h.variant
       AND w.list = 'want' AND w.user_id = $2
     WHERE h.user_id = $1 AND h.list = 'have'
     ORDER BY h.set_name NULLS LAST, h.local_id, h.card_name, h.variant`,
    [fromId, toId],
  );
}

export async function listTrades(userId: string) {
  return q<TradeSummary>(
    `SELECT t.id, t.status, t.proposer_id, t.recipient_id, t.message, t.created_at, t.revision, t.awaiting_user_id,
            pp.display_name AS proposer_name, rp.display_name AS recipient_name,
            (SELECT count(*)::int FROM trade_items i WHERE i.trade_id = t.id) AS item_count
     FROM trades t
     JOIN profiles pp ON pp.user_id = t.proposer_id
     JOIN profiles rp ON rp.user_id = t.recipient_id
     WHERE t.proposer_id = $1 OR t.recipient_id = $1
     ORDER BY (t.status = 'pending' AND t.awaiting_user_id = $1) DESC, (t.status = 'pending') DESC, t.updated_at DESC
     LIMIT 100`,
    [userId],
  );
}

export async function getTrade(tradeId: string, userId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(tradeId)) return null;
  const [trade] = await q<TradeSummary>(
    `SELECT t.id, t.status, t.proposer_id, t.recipient_id, t.message, t.created_at, t.revision, t.awaiting_user_id,
            pp.display_name AS proposer_name, rp.display_name AS recipient_name, 0 AS item_count
     FROM trades t
     JOIN profiles pp ON pp.user_id = t.proposer_id
     JOIN profiles rp ON rp.user_id = t.recipient_id
     WHERE t.id = $1 AND (t.proposer_id = $2 OR t.recipient_id = $2)`,
    [tradeId, userId],
  );
  if (!trade) return null;
  const items = await q<TradeItem>(
    `SELECT from_user_id, card_id, variant, card_name, set_id, set_name, local_id, image_url, quantity
     FROM trade_items WHERE trade_id = $1 ORDER BY set_name NULLS LAST, local_id, card_name, variant`,
    [tradeId],
  );
  return { trade, items };
}

export type TradeRevision = {
  id: string;
  revision: number;
  author_id: string;
  author_name: string;
  message: string | null;
  created_at: string;
  items: TradeItem[];
};

export async function getTradeRevisions(tradeId: string): Promise<TradeRevision[]> {
  const revs = await q<Omit<TradeRevision, "items">>(
    `SELECT r.id::text, r.revision, r.author_id, p.display_name AS author_name, r.message, r.created_at
     FROM trade_revisions r JOIN profiles p ON p.user_id = r.author_id
     WHERE r.trade_id = $1 ORDER BY r.revision`,
    [tradeId],
  );
  if (revs.length === 0) return [];
  const items = await q<TradeItem & { revision_id: string }>(
    `SELECT revision_id::text, from_user_id, card_id, variant, card_name, set_id, set_name, local_id, image_url, quantity
     FROM trade_revision_items WHERE revision_id = ANY($1::bigint[])
     ORDER BY set_name NULLS LAST, local_id, card_name, variant`,
    [revs.map((r) => r.id)],
  );
  return revs.map((r) => ({ ...r, items: items.filter((i) => i.revision_id === r.id) }));
}

/** A user's full "for trade" list, as trade candidates (quantity = copies they have). */
export async function getTradeableCards(userId: string, limit = 400) {
  return q<SuggestedCard>(
    `SELECT card_id, variant, card_name, set_id, set_name, local_id, image_url, quantity
     FROM collection_cards WHERE user_id = $1 AND list = 'have'
     ORDER BY set_name NULLS LAST, local_id, card_name, variant LIMIT $2`,
    [userId, limit],
  );
}

export type Notification = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export async function listNotifications(userId: string) {
  return q<Notification>(
    `SELECT id::text, kind, title, body, link, read_at, created_at FROM notifications
     WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100`,
    [userId],
  );
}

export async function unreadNotificationCount(userId: string) {
  const [row] = await q<{ n: number }>(
    `SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL`,
    [userId],
  );
  return row?.n ?? 0;
}

export type NotificationState = { unread: number; latestId: number; fresh: Notification[] };

/** Unread count, newest notification id, and up to 5 notifications newer than `afterId`. */
export async function notificationState(userId: string, afterId: number): Promise<NotificationState> {
  const [counts] = await q<{ unread: number; latest: string | null }>(
    `SELECT count(*) FILTER (WHERE read_at IS NULL)::int AS unread, max(id)::text AS latest
     FROM notifications WHERE user_id = $1`,
    [userId],
  );
  const latestId = Number(counts?.latest ?? 0);
  const fresh =
    latestId > afterId
      ? await q<Notification>(
          `SELECT id::text, kind, title, body, link, read_at, created_at FROM notifications
           WHERE user_id = $1 AND id > $2 ORDER BY id DESC LIMIT 5`,
          [userId, afterId],
        )
      : [];
  return { unread: counts?.unread ?? 0, latestId, fresh };
}

export async function getEmailNotifications(userId: string) {
  const [row] = await q<{ email_notifications: boolean }>(
    `SELECT email_notifications FROM profiles WHERE user_id = $1`,
    [userId],
  );
  return row?.email_notifications ?? false;
}
