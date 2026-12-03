import type { NeonQueryFunction } from "@neondatabase/serverless";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sql = NeonQueryFunction<any, any>;
type VariantLookup = (cardIds: string[]) => Promise<Record<string, string[]>>;

const ID = "0003_backfill_legacy_variants";
const BATCH = 600;

/**
 * Rows saved before variants existed were migrated as "normal" (Standard). For cards that were never
 * printed as Standard (e.g. holo-only ex / illustration rares), move them to the card's primary variant
 * so they stay selectable and match other users' variant-specific lists.
 */
export async function backfillLegacyVariants(sql: Sql, lookup: VariantLookup): Promise<number> {
  const done = (await sql.query(`SELECT 1 FROM app_migrations WHERE id = $1`, [ID])) as unknown[];
  if (done.length) return 0;

  const rows = (await sql.query(
    `SELECT card_id FROM collection_cards WHERE variant = 'normal'
     UNION SELECT card_id FROM trade_items WHERE variant = 'normal'`,
  )) as { card_id: string }[];
  const cardIds: string[] = [];
  const variants: string[] = [];
  for (let i = 0; i < rows.length; i += BATCH) {
    const known = await lookup(rows.slice(i, i + BATCH).map((r) => r.card_id));
    for (const [cardId, options] of Object.entries(known)) {
      if (options.length && !options.includes("normal")) {
        cardIds.push(cardId);
        variants.push(options[0]);
      }
    }
  }

  await sql.transaction([
    sql.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [ID]),
    sql.query(
      `INSERT INTO collection_cards
         (user_id, list, card_id, variant, quantity, card_name, set_id, set_name, local_id, image_url, created_at)
       SELECT c.user_id, c.list, c.card_id, m.variant, c.quantity, c.card_name, c.set_id, c.set_name,
              c.local_id, c.image_url, c.created_at
       FROM collection_cards c
       JOIN unnest($1::text[], $2::text[]) AS m(card_id, variant) ON m.card_id = c.card_id
       WHERE c.variant = 'normal'
       ON CONFLICT (user_id, list, card_id, variant)
       DO UPDATE SET quantity = least(collection_cards.quantity + EXCLUDED.quantity, 999), updated_at = now()`,
      [cardIds, variants],
    ),
    sql.query(
      `DELETE FROM collection_cards c USING unnest($1::text[]) AS m(card_id)
       WHERE c.card_id = m.card_id AND c.variant = 'normal'`,
      [cardIds],
    ),
    sql.query(
      `UPDATE trade_items t SET variant = m.variant
       FROM unnest($1::text[], $2::text[]) AS m(card_id, variant)
       WHERE t.card_id = m.card_id AND t.variant = 'normal'
         AND NOT EXISTS (
           SELECT 1 FROM trade_items d
           WHERE d.trade_id = t.trade_id AND d.from_user_id = t.from_user_id
             AND d.card_id = t.card_id AND d.variant = m.variant
         )`,
      [cardIds, variants],
    ),
    sql.query(`INSERT INTO app_migrations (id) VALUES ($1) ON CONFLICT (id) DO NOTHING`, [ID]),
  ]);
  return cardIds.length;
}
