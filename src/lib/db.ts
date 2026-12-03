import "server-only";
import { neon, Pool, type NeonQueryFunction } from "@neondatabase/serverless";
import { backfillLegacyVariants } from "@/db/backfill-variants";
import { runMigrations } from "@/db/migrate";
import { getVariantsForCards } from "@/lib/tcg";

let client: NeonQueryFunction<false, false> | undefined;
let migrated: Promise<unknown> | undefined;

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured.");
  return url;
}

function raw(): NeonQueryFunction<false, false> {
  if (!client) client = neon(databaseUrl());
  return client;
}

async function ready() {
  if (!migrated) {
    migrated = runMigrations(raw()).then(
      () =>
        backfillLegacyVariants(raw(), getVariantsForCards).catch((err) =>
          console.error("Legacy variant backfill failed; will retry on next start", err),
        ),
      (err) => {
        migrated = undefined;
        throw err;
      },
    );
  }
  await migrated;
}

export async function getSql() {
  await ready();
  return raw();
}

export async function withTransaction<T>(
  fn: (q: <R = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<R[]>) => Promise<T>,
): Promise<T> {
  await ready();
  const pool = new Pool({ connectionString: databaseUrl() });
  const conn = await pool.connect();
  try {
    await conn.query("BEGIN");
    const result = await fn(async (text, params) => (await conn.query(text, params)).rows);
    await conn.query("COMMIT");
    return result;
  } catch (err) {
    await conn.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}
