# PokéTrade Binder

Track the Pokémon cards you **have** and **want**, check off cards set-by-set, and set up trades with other trainers. When two users compare lists, the app suggests which of your cards they want and which of their cards you want.

## Stack

- Next.js (App Router), Tailwind CSS
- Neon Postgres via `@neondatabase/serverless` (server-only `DATABASE_URL`)
- Neon Auth via `@neondatabase/auth` (email/password + Continue with Google)
- Card catalog from the public [TCGdex API](https://tcgdex.dev)

## Environment

All variables are server-only (see `.env.example`):

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string |
| `NEON_AUTH_BASE_URL` | Neon Auth base URL |
| `NEON_AUTH_COOKIE_SECRET` | Session cookie signing secret (32+ chars) |

## Database migrations

App-owned tables (`profiles`, `collection_cards`, `trades`, `trade_items`, `app_migrations`) are defined in `src/db/migrations.ts`. Pending migrations are applied automatically on the first database access, or manually:

```bash
DATABASE_URL=... npm run db:migrate
```

The managed `neon_auth` schema is never modified.

## Development

```bash
npm install
npm run dev
```

## Card variants

Every have/want entry is tracked per printing variant (Standard, Holo, Reverse Holo, Poké Ball, Master Ball,
Cosmos Holo, 1st Edition, Stamped, …). Available variants come from TCGdex (`/api/catalog/variants`, public
catalog data only). Trade suggestions only match identical card + variant, and accepted trades move that exact
variant. Rows created before variants existed were migrated as `Standard` (`0002_card_variants`).
