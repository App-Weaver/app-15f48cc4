"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSql, withTransaction } from "@/lib/db";
import { getMatches, getProfile, type ListKind } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { getCard, setIdFromCardId } from "@/lib/tcg";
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

  const giveIds = new Set(formData.getAll("give").map(String));
  const getIds = new Set(formData.getAll("get").map(String));
  const [canGive, canGet] = await Promise.all([getMatches(user.id, partnerId), getMatches(partnerId, user.id)]);
  const give = canGive.filter((c) => giveIds.has(`${c.card_id}|${c.variant}`));
  const get = canGet.filter((c) => getIds.has(`${c.card_id}|${c.variant}`));
  if (give.length + get.length === 0) {
    redirect(`/trades/new?with=${encodeURIComponent(partnerId)}&error=empty`);
  }
  const message = String(formData.get("message") ?? "").trim().slice(0, 500) || null;

  const tradeId = await withTransaction(async (tx) => {
    const [trade] = await tx<{ id: string }>(
      `INSERT INTO trades (proposer_id, recipient_id, message) VALUES ($1, $2, $3) RETURNING id`,
      [user.id, partnerId, message],
    );
    const items = [
      ...give.map((c) => ({ ...c, from: user.id })),
      ...get.map((c) => ({ ...c, from: partnerId })),
    ];
    for (const c of items) {
      await tx(
        `INSERT INTO trade_items (trade_id, from_user_id, card_id, variant, quantity, card_name, set_id, set_name, local_id, image_url)
         VALUES ($1, $2, $3, $4, 1, $5, $6, $7, $8, $9)`,
        [trade.id, c.from, c.card_id, c.variant, c.card_name, c.set_id, c.set_name, c.local_id, c.image_url],
      );
    }
    return trade.id;
  });
  revalidatePath("/trades");
  redirect(`/trades/${tradeId}`);
}

export async function respondToTrade(formData: FormData) {
  const user = await requireUser();
  const tradeId = String(formData.get("tradeId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(tradeId)) throw new Error("Invalid trade");
  if (!["accept", "decline", "cancel"].includes(decision)) throw new Error("Invalid decision");

  const outcome = await withTransaction(async (tx) => {
    const [trade] = await tx<{ id: string; proposer_id: string; recipient_id: string; status: string }>(
      `SELECT id, proposer_id, recipient_id, status FROM trades WHERE id = $1 FOR UPDATE`,
      [tradeId],
    );
    if (!trade || (trade.proposer_id !== user.id && trade.recipient_id !== user.id)) return "notfound";
    if (trade.status !== "pending") return "closed";

    if (decision === "cancel") {
      if (trade.proposer_id !== user.id) return "forbidden";
      await tx(`UPDATE trades SET status = 'cancelled', updated_at = now() WHERE id = $1`, [tradeId]);
      return "ok";
    }
    if (trade.recipient_id !== user.id) return "forbidden";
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

  revalidatePath("/trades");
  revalidatePath("/collection");
  if (outcome === "notfound") redirect("/trades");
  redirect(`/trades/${tradeId}${outcome === "ok" ? "" : `?error=${outcome}`}`);
}

