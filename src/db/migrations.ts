export type Migration = { id: string; statements: string[] };

// App-owned schema. Never touches the managed neon_auth schema.
export const migrations: Migration[] = [
  {
    id: "0001_init",
    statements: [
      `CREATE TABLE IF NOT EXISTS profiles (
        user_id text PRIMARY KEY,
        email text,
        display_name text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`,
      `CREATE INDEX IF NOT EXISTS profiles_email_idx ON profiles (lower(email))`,
      `CREATE TABLE IF NOT EXISTS collection_cards (
        user_id text NOT NULL REFERENCES profiles(user_id) ON DELETE CASCADE,
        list text NOT NULL CHECK (list IN ('have', 'want')),
        card_id text NOT NULL,
        quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
        card_name text NOT NULL,
        set_id text,
        set_name text,
        local_id text,
        image_url text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, list, card_id)
      )`,
      `CREATE INDEX IF NOT EXISTS collection_cards_card_idx ON collection_cards (card_id, list)`,
      `CREATE INDEX IF NOT EXISTS collection_cards_set_idx ON collection_cards (user_id, set_id)`,
      `CREATE TABLE IF NOT EXISTS trades (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        proposer_id text NOT NULL REFERENCES profiles(user_id) ON DELETE CASCADE,
        recipient_id text NOT NULL REFERENCES profiles(user_id) ON DELETE CASCADE,
        status text NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled')),
        message text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CHECK (proposer_id <> recipient_id)
      )`,
      `CREATE INDEX IF NOT EXISTS trades_proposer_idx ON trades (proposer_id, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS trades_recipient_idx ON trades (recipient_id, created_at DESC)`,
      `CREATE TABLE IF NOT EXISTS trade_items (
        id bigserial PRIMARY KEY,
        trade_id uuid NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
        from_user_id text NOT NULL REFERENCES profiles(user_id) ON DELETE CASCADE,
        card_id text NOT NULL,
        quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
        card_name text NOT NULL,
        set_id text,
        set_name text,
        local_id text,
        image_url text,
        UNIQUE (trade_id, from_user_id, card_id)
      )`,
    ],
  },
  {
    id: "0002_card_variants",
    statements: [
      `ALTER TABLE collection_cards ADD COLUMN IF NOT EXISTS variant text NOT NULL DEFAULT 'normal'`,
      `ALTER TABLE collection_cards DROP CONSTRAINT IF EXISTS collection_cards_variant_check`,
      `ALTER TABLE collection_cards ADD CONSTRAINT collection_cards_variant_check CHECK (variant ~ '^[a-z][a-zA-Z0-9]{0,23}$')`,
      `ALTER TABLE collection_cards DROP CONSTRAINT IF EXISTS collection_cards_pkey`,
      `ALTER TABLE collection_cards ADD PRIMARY KEY (user_id, list, card_id, variant)`,
      `DROP INDEX IF EXISTS collection_cards_card_idx`,
      `CREATE INDEX IF NOT EXISTS collection_cards_card_variant_idx ON collection_cards (card_id, variant, list)`,
      `ALTER TABLE trade_items ADD COLUMN IF NOT EXISTS variant text NOT NULL DEFAULT 'normal'`,
      `ALTER TABLE trade_items DROP CONSTRAINT IF EXISTS trade_items_trade_id_from_user_id_card_id_key`,
      `ALTER TABLE trade_items DROP CONSTRAINT IF EXISTS trade_items_item_key`,
      `ALTER TABLE trade_items ADD CONSTRAINT trade_items_item_key UNIQUE (trade_id, from_user_id, card_id, variant)`,
    ],
  },
];
