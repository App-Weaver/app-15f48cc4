import type { NeonQueryFunction } from "@neondatabase/serverless";
import { migrations } from "./migrations.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sql = NeonQueryFunction<any, any>;

export async function runMigrations(sql: Sql): Promise<string[]> {
  await sql.query(
    `CREATE TABLE IF NOT EXISTS app_migrations (
      id text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`,
  );
  const rows = (await sql.query(`SELECT id FROM app_migrations`)) as { id: string }[];
  const applied = new Set(rows.map((r) => r.id));
  const ran: string[] = [];
  for (const m of migrations) {
    if (applied.has(m.id)) continue;
    await sql.transaction([
      ...m.statements.map((s) => sql.query(s)),
      sql.query(`INSERT INTO app_migrations (id) VALUES ($1) ON CONFLICT (id) DO NOTHING`, [m.id]),
    ]);
    ran.push(m.id);
  }
  return ran;
}
