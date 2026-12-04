# PokéTrade Binder

Track the Pokémon cards you **want to trade** and the cards you **want**, check off cards set-by-set, and set up trades with other trainers. When two users compare lists, the app suggests which of your cards they want and which of their cards you want.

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
| `APP_GENERATOR_AI_URL`, `APP_GENERATOR_AI_TOKEN` | App Generator text endpoint used for the AI trade analysis (server-only; the panel shows a disabled state without them) |
| `RESEND_API_KEY`, `EMAIL_FROM` | Optional. Enables notification emails via [Resend](https://resend.com) for trainers who opt in on their profile; without them notifications are in-app only |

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

Every trade/want entry is tracked per printing variant (Standard, Holo, Reverse Holo, Poké Ball, Master Ball,
Cosmos Holo, 1st Edition, Stamped, …). Available variants come from TCGdex via the signed-in-only
`/api/catalog/variants` endpoint. Trade suggestions only match identical card + variant, and accepted trades move
that exact variant. Rows created before variants existed are migrated as `Standard` (`0002_card_variants`); on first
start a one-time backfill (`src/db/backfill-variants.ts`) moves rows for cards never printed as Standard (e.g.
holo-only ex cards) to the card's primary variant.

## Trades, prices and notifications

- **Counter-offers:** whoever's turn it is (`trades.awaiting_user_id`) can accept, decline or send a counter-offer that edits either side. Every round is stored in `trade_revisions` / `trade_revision_items` and shown as a history on the trade page. Accepting transfers the latest round's exact card + variant items.
- **Market value:** prices come from TCGdex card `pricing` (TCGPlayer market price in USD, falling back to Cardmarket converted from EUR). The trade editor shows each side's total, the gap, and an Auto-balance button.
- **Notifications:** stored in `notifications`; the header bell links to `/notifications`, and opening one marks it read. Want-list matches are sent once per trainer + card + variant (`match_alerts`).
- **AI trade analysis:** when a pending trade is waiting on you, the trade page asks the App Generator endpoint (via a Server Action, after checking the session) to summarise fairness, notable cards, risks and a recommendation. Results are cached per trade round in `trade_analyses`.
