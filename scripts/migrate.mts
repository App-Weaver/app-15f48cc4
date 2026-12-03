// Usage: DATABASE_URL=... npm run db:migrate
import { neon } from "@neondatabase/serverless";
import { runMigrations } from "../src/db/migrate.ts";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}
const ran = await runMigrations(neon(url));
console.log(ran.length ? `Applied: ${ran.join(", ")}` : "Database is up to date.");
