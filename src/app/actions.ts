"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSql, withTransaction } from "@/lib/db";
import { getProfile, type ListKind, type SuggestedCard } from "@/lib/data";
import { notify, notifyMatches, type NotificationKind } from "@/lib/notify";
import { requireUser } from "@/lib/session";
import { analyzeTradeFor, type TradeAnalysisResult } from "@/lib/trade-analysis";
import { MAX_IMPORT_LINES } from "@/lib/import-parse";
import { getCard, getSet, getVariantsForCards, setIdFromCardId } from "@/lib/tcg";
import { previewTcgplayerImport } from "@/lib/tcgplayer-import";
import { availableVariants, isValidVariantKey } from "@/lib/variants";

class UnavailableError extends Error {}

function parseList(v: unknown): ListKind {
  if (v !== "have" && v !== "want") throw new Error("Invalid list");
  return v;
}

function parseVariant(v: unknown): string {
  if (!isValidVariantKey(v)) throw new Error("Invalid variant");
  return v;
}

function parseCardId(v: unknown): string {
  if (typeof v !== "string" || !/^[\w.\-]{1,64}$/.test(v)) throw new Error("Invalid card");
  return v;
}

export async function setCardOnList(cardIdInput: string, variantInput: string, listInput: string, on: boolean) {
  const user = await requireUser();
  const cardId = parseCardId(cardIdInput);
  const variant = parseVariant(variantInput);
  const list = parseList(listInput);
  const sql = await getSql();
  if (!on) {
    await sql.query(
      `DELETE FROM collection_cards WHERE user_id = $1 AND list = $2 AND card_id = $3 AND variant = $4`,
      [user.id, list, cardId, variant],
    );
    return { ok: true };
  }
  const card = await getCard(cardId);
  if (!card) return { ok: false, error: "Card not found" };
  if (!availableVariants(card).includes(variant)) {
    return { ok: false, error: "That variant doesn't exist for this card" };
  }
  await sql.query(
    `INSERT INTO collection_cards (user_id, list, card_id, variant, card_name, set_id, set_name, local_id, image_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (user_id, list, card_id, variant) DO NOTHING`,
    [
      user.id,
      list,
      card.id,
      variant,
      card.name,
      card.set?.id ?? setIdFromCardId(card.id),
      card.set?.name ?? null,
      card.localId ?? null,
      card.image ?? null,
    ],
  );
  if (list === "have") await notifyMatches(user, [{ card_id: card.id, variant, card_name: card.name }]);
  return { ok: true };
}

export async function changeQuantity(formData: FormData) {
  const user = await requireUser();
  const cardId = parseCardId(formData.get("cardId"));
  const variant = parseVariant(formData.get("variant"));
  const list = parseList(formData.get("list"));
  const delta = Number(formData.get("delta"));
  if (![1, -1].includes(delta)) throw new Error("Invalid quantity change");
  const sql = await getSql();
  if (delta > 0) {
    await sql.query(
      `UPDATE collection_cards SET quantity = least(quantity + 1, 999), updated_at = now()
       WHERE user_id = $1 AND list = $2 AND card_id = $3 AND variant = $4`,
      [user.id, list, cardId, variant],
    );
  } else {
    await sql.query(
      `UPDATE collection_cards SET quantity = quantity - 1, updated_at = now()
       WHERE user_id = $1 AND list = $2 AND card_id = $3 AND variant = $4 AND quantity > 1`,
      [user.id, list, cardId, variant],
    );
  }
  revalidatePath("/collection");
}

export async function removeFromList(formData: FormData) {
  const user = await requireUser();
  const cardId = parseCardId(formData.get("cardId"));
  const variant = parseVariant(formData.get("variant"));
  const list = parseList(formData.get("list"));
  const sql = await getSql();
  await sql.query(
    `DELETE FROM collection_cards WHERE user_id = $1 AND list = $2 AND card_id = $3 AND variant = $4`,
    [user.id, list, cardId, variant],
  );
  revalidatePath("/collection");
}

export async function updateDisplayName(formData: FormData) {
  const user = await requireUser();
  const name = String(formData.get("displayName") ?? "").trim().slice(0, 60);
  if (name.length < 2) redirect("/profile?error=name");
  const sql = await getSql();
  await sql.query(`UPDATE profiles SET display_name = $2, updated_at = now() WHERE user_id = $1`, [
    user.id,
    name,
  ]);
  revalidatePath("/", "layout");
  redirect("/profile?saved=1");
}

export async function proposeTrade(formData: FormData) {
  const user = await requireUser();
  const partnerId = String(formData.get("partnerId") ?? "");
  if (!partnerId || partnerId === user.id) throw new Error("Invalid trading partner");
  const partner = await getProfile(partnerId);
  if (!partner) throw new Error("Trading partner not found");

  const [give, get] = await Promise.all([
    resolveSide(user.id, parseSelection(formData, "give")),
    resolveSide(partnerId, parseSelection(formData, "get")),
  ]);
  if (!give || !get) redirect(`/trades/new?with=${encodeURIComponent(partnerId)}&error=unavailable`);
  if (give.length + get.length === 0) {
    redirect(`/trades/new?with=${encodeURIComponent(partnerId)}&error=empty`);
  }
  const message = String(formData.get("message") ?? "").trim().slice(0, 500) || null;

  const tradeId = await withTransaction(async (tx) => {
    const [trade] = await tx<{ id: string }>(
      `INSERT INTO trades (proposer_id, recipient_id, message, awaiting_user_id) VALUES ($1, $2, $3, $2) RETURNING id`,
      [user.id, partnerId, message],
    );
    await writeRevision(tx, trade.id, 1, user.id, message, [
      ...give.map((c) => ({ ...c, from: user.id })),
      ...get.map((c) => ({ ...c, from: partnerId })),
    ]);
    return trade.id;
  });
  await notify([
    {
      userId: partnerId,
      kind: "trade_proposed",
      title: `${user.name} sent you a trade proposal`,
      body: tradeBody(give.length, get.length, message),
      link: `/trades/${tradeId}`,
    },
  ]);
  revalidatePath("/trades");
  redirect(`/trades/${tradeId}`);
}

export async function counterTrade(formData: FormData) {
  const user = await requireUser();
  const tradeId = String(formData.get("tradeId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(tradeId)) throw new Error("Invalid trade");
  const sql = await getSql();
  const [current] = (await sql.query(
    `SELECT proposer_id, recipient_id FROM trades WHERE id = $1 AND (proposer_id = $2 OR recipient_id = $2)`,
    [tradeId, user.id],
  )) as { proposer_id: string; recipient_id: string }[];
  if (!current) redirect("/trades");
  const otherId = current.proposer_id === user.id ? current.recipient_id : current.proposer_id;

  const [give, get] = await Promise.all([
    resolveSide(user.id, parseSelection(formData, "give")),
    resolveSide(otherId, parseSelection(formData, "get")),
  ]);
  if (!give || !get) redirect(`/trades/${tradeId}/counter?error=unavailable`);
  if (give.length + get.length === 0) redirect(`/trades/${tradeId}/counter?error=empty`);
  const message = String(formData.get("message") ?? "").trim().slice(0, 500) || null;

  const outcome = await withTransaction(async (tx) => {
    const [trade] = await tx<{ status: string; awaiting_user_id: string; revision: number }>(
      `SELECT status, awaiting_user_id, revision FROM trades WHERE id = $1 FOR UPDATE`,
      [tradeId],
    );
    if (!trade || trade.status !== "pending") return "closed";
    if (trade.awaiting_user_id !== user.id) return "forbidden";
    const revision = trade.revision + 1;
    await tx(`DELETE FROM trade_items WHERE trade_id = $1`, [tradeId]);
    await tx(
      `UPDATE trades SET revision = $2, awaiting_user_id = $3, updated_at = now() WHERE id = $1`,
      [tradeId, revision, otherId],
    );
    await writeRevision(tx, tradeId, revision, user.id, message, [
      ...give.map((c) => ({ ...c, from: user.id })),
      ...get.map((c) => ({ ...c, from: otherId })),
    ]);
    return "ok";
  });
  if (outcome !== "ok") redirect(`/trades/${tradeId}?error=${outcome}`);
  await notify([
    {
      userId: otherId,
      kind: "trade_countered",
      title: `${user.name} sent a counter-offer`,
      body: tradeBody(get.length, give.length, message),
      link: `/trades/${tradeId}`,
    },
  ]);
  revalidatePath("/trades");
  redirect(`/trades/${tradeId}`);
}

const MAX_SIDE_ITEMS = 100;

/** Reads `card|variant|qty` checkbox values for one side of a trade. */
function parseSelection(formData: FormData, name: string): Map<string, number> {
  const sel = new Map<string, number>();
  for (const raw of formData.getAll(name).map(String).slice(0, MAX_SIDE_ITEMS)) {
    const [cardId, variant, qty] = raw.split("|");
    parseCardId(cardId);
    parseVariant(variant);
    const n = qty === undefined ? 1 : Number(qty);
    if (!Number.isInteger(n) || n < 1 || n > 999) throw new Error("Invalid quantity");
    sel.set(`${cardId}|${variant}`, n);
  }
  return sel;
}

/** Checks the owner has every selected card variant for trade in the requested quantity; null if not. */
async function resolveSide(ownerId: string, sel: Map<string, number>) {
  if (sel.size === 0) return [];
  const keys = [...sel.keys()].map((k) => k.split("|"));
  const sql = await getSql();
  const rows = (await sql.query(
    `SELECT c.card_id, c.variant, c.card_name, c.set_id, c.set_name, c.local_id, c.image_url, c.quantity
     FROM collection_cards c
     JOIN unnest($2::text[], $3::text[]) AS x(card_id, variant) ON x.card_id = c.card_id AND x.variant = c.variant
     WHERE c.user_id = $1 AND c.list = 'have'`,
    [ownerId, keys.map((k) => k[0]), keys.map((k) => k[1])],
  )) as SuggestedCard[];
  if (rows.length !== sel.size) return null;
  const out: SuggestedCard[] = [];
  for (const r of rows) {
    const want = sel.get(`${r.card_id}|${r.variant}`)!;
    if (r.quantity < want) return null;
    out.push({ ...r, quantity: want });
  }
  return out;
}

type Tx = Parameters<Parameters<typeof withTransaction>[0]>[0];

async function writeRevision(
  tx: Tx,
  tradeId: string,
  revision: number,
  authorId: string,
  message: string | null,
  items: (SuggestedCard & { from: string })[],
) {
  const [rev] = await tx<{ id: string }>(
    `INSERT INTO trade_revisions (trade_id, revision, author_id, message) VALUES ($1, $2, $3, $4) RETURNING id`,
    [tradeId, revision, authorId, message],
  );
  for (const c of items) {
    const params = [c.from, c.card_id, c.variant, c.quantity, c.card_name, c.set_id, c.set_name, c.local_id, c.image_url];
    await tx(
      `INSERT INTO trade_items (trade_id, from_user_id, card_id, variant, quantity, card_name, set_id, set_name, local_id, image_url)
       VALUES ($10, $1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [...params, tradeId],
    );
    await tx(
      `INSERT INTO trade_revision_items (revision_id, from_user_id, card_id, variant, quantity, card_name, set_id, set_name, local_id, image_url)
       VALUES ($10, $1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [...params, rev.id],
    );
  }
}

function tradeBody(theyGive: number, theyGet: number, message: string | null) {
  const s = (n: number) => `${n} card${n === 1 ? "" : "s"}`;
  return `They offer ${s(theyGive)} for ${s(theyGet)} of yours.${message ? ` “${message}”` : ""}`;
}

export async function respondToTrade(formData: FormData) {
  const user = await requireUser();
  const tradeId = String(formData.get("tradeId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(tradeId)) throw new Error("Invalid trade");
  if (!["accept", "decline", "cancel"].includes(decision)) throw new Error("Invalid decision");
  let otherId = "";

  const outcome = await withTransaction(async (tx) => {
    const [trade] = await tx<{ id: string; proposer_id: string; recipient_id: string; status: string; awaiting_user_id: string }>(
      `SELECT id, proposer_id, recipient_id, status, awaiting_user_id FROM trades WHERE id = $1 FOR UPDATE`,
      [tradeId],
    );
    if (!trade || (trade.proposer_id !== user.id && trade.recipient_id !== user.id)) return "notfound";
    if (trade.status !== "pending") return "closed";
    otherId = trade.proposer_id === user.id ? trade.recipient_id : trade.proposer_id;

    if (decision === "cancel") {
      if (trade.awaiting_user_id === user.id) return "forbidden";
      await tx(`UPDATE trades SET status = 'cancelled', updated_at = now() WHERE id = $1`, [tradeId]);
      return "ok";
    }
    if (trade.awaiting_user_id !== user.id) return "forbidden";
    if (decision === "decline") {
      await tx(`UPDATE trades SET status = 'declined', updated_at = now() WHERE id = $1`, [tradeId]);
      return "ok";
    }

    const items = await tx<{
      from_user_id: string;
      card_id: string;
      variant: string;
      quantity: number;
      card_name: string;
      set_id: string | null;
      set_name: string | null;
      local_id: string | null;
      image_url: string | null;
    }>(`SELECT * FROM trade_items WHERE trade_id = $1`, [tradeId]);

    for (const item of items) {
      const to = item.from_user_id === trade.proposer_id ? trade.recipient_id : trade.proposer_id;
      const [owned] = await tx<{ quantity: number }>(
        `SELECT quantity FROM collection_cards
         WHERE user_id = $1 AND list = 'have' AND card_id = $2 AND variant = $3 FOR UPDATE`,
        [item.from_user_id, item.card_id, item.variant],
      );
      if (!owned || owned.quantity < item.quantity) throw new UnavailableError();
      if (owned.quantity === item.quantity) {
        await tx(
          `DELETE FROM collection_cards WHERE user_id = $1 AND list = 'have' AND card_id = $2 AND variant = $3`,
          [item.from_user_id, item.card_id, item.variant],
        );
      } else {
        await tx(
          `UPDATE collection_cards SET quantity = quantity - $3, updated_at = now()
           WHERE user_id = $1 AND list = 'have' AND card_id = $2 AND variant = $4`,
          [item.from_user_id, item.card_id, item.quantity, item.variant],
        );
      }
      await tx(
        `INSERT INTO collection_cards (user_id, list, card_id, variant, quantity, card_name, set_id, set_name, local_id, image_url)
         VALUES ($1, 'have', $2, $9, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (user_id, list, card_id, variant)
         DO UPDATE SET quantity = least(collection_cards.quantity + EXCLUDED.quantity, 999), updated_at = now()`,
        [to, item.card_id, item.quantity, item.card_name, item.set_id, item.set_name, item.local_id, item.image_url, item.variant],
      );
      await tx(
        `DELETE FROM collection_cards
         WHERE user_id = $1 AND list = 'want' AND card_id = $2 AND variant = $4 AND quantity <= $3`,
        [to, item.card_id, item.quantity, item.variant],
      );
      await tx(
        `UPDATE collection_cards SET quantity = quantity - $3, updated_at = now()
         WHERE user_id = $1 AND list = 'want' AND card_id = $2 AND variant = $4`,
        [to, item.card_id, item.quantity, item.variant],
      );
    }
    await tx(`UPDATE trades SET status = 'accepted', updated_at = now() WHERE id = $1`, [tradeId]);
    return "ok";
  }).catch((err) => {
    if (err instanceof UnavailableError) return "unavailable";
    throw err;
  });

  if (outcome === "ok") {
    const verb = { accept: "accepted", decline: "declined", cancel: "cancelled" }[decision]!;
    await notify([
      {
        userId: otherId,
        kind: `trade_${verb}` as NotificationKind,
        title: `${user.name} ${verb} your trade`,
        body: verb === "accepted" ? "The cards have been moved between your collections." : null,
        link: `/trades/${tradeId}`,
      },
    ]);
  }
  revalidatePath("/trades");
  revalidatePath("/collection");
  if (outcome === "notfound") redirect("/trades");
  redirect(`/trades/${tradeId}${outcome === "ok" ? "" : `?error=${outcome}`}`);
}


export async function previewImport(text: string) {
  await requireUser();
  if (typeof text !== "string" || text.length > 50_000) throw new Error("Paste is too long");
  return previewTcgplayerImport(text);
}

export type ImportItem = { cardId: string; variant: string; quantity: number };

export async function importCards(listInput: string, itemsInput: ImportItem[]) {
  const user = await requireUser();
  const list = parseList(listInput);
  if (!Array.isArray(itemsInput) || itemsInput.length === 0) return { ok: false as const, error: "Nothing to import" };
  if (itemsInput.length > MAX_IMPORT_LINES) return { ok: false as const, error: "Too many lines" };

  const merged = new Map<string, ImportItem>();
  for (const it of itemsInput) {
    const cardId = parseCardId(it?.cardId);
    const variant = parseVariant(it?.variant);
    const quantity = Number(it?.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) throw new Error("Invalid quantity");
    const key = `${cardId}|${variant}`;
    const prev = merged.get(key);
    merged.set(key, { cardId, variant, quantity: Math.min((prev?.quantity ?? 0) + quantity, 999) });
  }
  const items = [...merged.values()];

  const setIds = [...new Set(items.map((i) => setIdFromCardId(i.cardId) ?? ""))];
  const [sets, variants] = await Promise.all([
    Promise.all(setIds.map((id) => getSet(id))),
    getVariantsForCards(items.map((i) => i.cardId)),
  ]);
  const setById = new Map(sets.filter((s) => !!s).map((s) => [s.id, s]));
  const rows = items.map((i) => {
    const set = setById.get(setIdFromCardId(i.cardId) ?? "");
    const card = set?.cards.find((c) => c.id === i.cardId);
    if (!set || !card) throw new Error(`Card ${i.cardId} not found`);
    if (!(variants[i.cardId] ?? []).includes(i.variant)) {
      throw new Error(`${card.name} #${card.localId} has no ${i.variant} variant`);
    }
    return { ...i, name: card.name, setId: set.id, setName: set.name, localId: card.localId, image: card.image ?? null };
  });

  const other: ListKind = list === "have" ? "want" : "have";
  const col = <K extends keyof (typeof rows)[number]>(k: K) => rows.map((r) => r[k]);
  const sql = await getSql();
  await sql.transaction([
    sql.query(
      `INSERT INTO collection_cards (user_id, list, card_id, variant, quantity, card_name, set_id, set_name, local_id, image_url)
       SELECT $1, $2, x.card_id, x.variant, x.quantity, x.card_name, x.set_id, x.set_name, x.local_id, x.image_url
       FROM unnest($3::text[], $4::text[], $5::int[], $6::text[], $7::text[], $8::text[], $9::text[], $10::text[])
         AS x(card_id, variant, quantity, card_name, set_id, set_name, local_id, image_url)
       ON CONFLICT (user_id, list, card_id, variant)
       DO UPDATE SET quantity = least(collection_cards.quantity + EXCLUDED.quantity, 999), updated_at = now()`,
      [user.id, list, col("cardId"), col("variant"), col("quantity"), col("name"), col("setId"), col("setName"), col("localId"), col("image")],
    ),
    sql.query(
      `DELETE FROM collection_cards c USING unnest($3::text[], $4::text[]) AS x(card_id, variant)
       WHERE c.user_id = $1 AND c.list = $2 AND c.card_id = x.card_id AND c.variant = x.variant`,
      [user.id, other, col("cardId"), col("variant")],
    ),
  ]);
  if (list === "have") {
    await notifyMatches(user, rows.map((r) => ({ card_id: r.cardId, variant: r.variant, card_name: r.name })));
  }
  revalidatePath("/collection");
  revalidatePath("/dashboard");
  return { ok: true as const, imported: rows.length, copies: rows.reduce((n, r) => n + r.quantity, 0) };
}

export async function openNotification(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!/^\d{1,18}$/.test(id)) throw new Error("Invalid notification");
  const sql = await getSql();
  const [row] = (await sql.query(
    `UPDATE notifications SET read_at = coalesce(read_at, now()) WHERE id = $1 AND user_id = $2 RETURNING link`,
    [id, user.id],
  )) as { link: string | null }[];
  revalidatePath("/", "layout");
  const link = row?.link;
  redirect(link && link.startsWith("/") && !link.startsWith("//") ? link : "/notifications");
}

export async function markAllNotificationsRead() {
  const user = await requireUser();
  const sql = await getSql();
  await sql.query(`UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL`, [user.id]);
  revalidatePath("/", "layout");
}

export async function updateEmailNotifications(formData: FormData) {
  const user = await requireUser();
  const on = formData.get("emailNotifications") === "on";
  const sql = await getSql();
  await sql.query(`UPDATE profiles SET email_notifications = $2, updated_at = now() WHERE user_id = $1`, [user.id, on]);
  revalidatePath("/profile");
  redirect("/profile?saved=email");
}

export async function analyzeTrade(tradeId: string): Promise<TradeAnalysisResult> {
  const user = await requireUser();
  if (typeof tradeId !== "string" || !/^[0-9a-f-]{36}$/i.test(tradeId)) return { ok: false, reason: "not_applicable" };
  return analyzeTradeFor(user.id, tradeId);
}
