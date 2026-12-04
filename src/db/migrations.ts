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
  {
    id: "0004_trade_revisions_notifications",
    statements: [
      `ALTER TABLE trades ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1`,
      `ALTER TABLE trades ADD COLUMN IF NOT EXISTS awaiting_user_id text REFERENCES profiles(user_id) ON DELETE CASCADE`,
      `UPDATE trades SET awaiting_user_id = recipient_id WHERE awaiting_user_id IS NULL`,
      `CREATE INDEX IF NOT EXISTS trades_awaiting_idx ON trades (awaiting_user_id) WHERE status = 'pending'`,
      `CREATE TABLE IF NOT EXISTS trade_revisions (
        id bigserial PRIMARY KEY,
        trade_id uuid NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
        revision integer NOT NULL,
        author_id text NOT NULL REFERENCES profiles(user_id) ON DELETE CASCADE,
        message text,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (trade_id, revision)
      )`,
      `CREATE TABLE IF NOT EXISTS trade_revision_items (
        revision_id bigint NOT NULL REFERENCES trade_revisions(id) ON DELETE CASCADE,
        from_user_id text NOT NULL,
        card_id text NOT NULL,
        variant text NOT NULL,
        quantity integer NOT NULL CHECK (quantity > 0),
        card_name text NOT NULL,
        set_id text,
        set_name text,
        local_id text,
        image_url text,
        PRIMARY KEY (revision_id, from_user_id, card_id, variant)
      )`,
      `INSERT INTO trade_revisions (trade_id, revision, author_id, message, created_at)
       SELECT id, 1, proposer_id, message, created_at FROM trades
       ON CONFLICT (trade_id, revision) DO NOTHING`,
      `INSERT INTO trade_revision_items
         (revision_id, from_user_id, card_id, variant, quantity, card_name, set_id, set_name, local_id, image_url)
       SELECT r.id, i.from_user_id, i.card_id, i.variant, i.quantity, i.card_name, i.set_id, i.set_name, i.local_id, i.image_url
       FROM trade_items i JOIN trade_revisions r ON r.trade_id = i.trade_id AND r.revision = 1
       ON CONFLICT DO NOTHING`,
      `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS email_notifications boolean NOT NULL DEFAULT false`,
      `CREATE TABLE IF NOT EXISTS notifications (
        id bigserial PRIMARY KEY,
        user_id text NOT NULL REFERENCES profiles(user_id) ON DELETE CASCADE,
        kind text NOT NULL CHECK (kind IN ('trade_proposed', 'trade_countered', 'trade_accepted', 'trade_declined', 'trade_cancelled', 'match')),
        title text NOT NULL,
        body text,
        link text,
        read_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      )`,
      `CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS notifications_unread_idx ON notifications (user_id) WHERE read_at IS NULL`,
      `CREATE TABLE IF NOT EXISTS match_alerts (
        user_id text NOT NULL REFERENCES profiles(user_id) ON DELETE CASCADE,
        from_user_id text NOT NULL REFERENCES profiles(user_id) ON DELETE CASCADE,
        card_id text NOT NULL,
        variant text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, from_user_id, card_id, variant)
      )`,
    ],
  },
  {
    id: "0005_trade_analyses",
    statements: [
      `CREATE TABLE IF NOT EXISTS trade_analyses (
        trade_id uuid NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
        revision integer NOT NULL,
        user_id text NOT NULL REFERENCES profiles(user_id) ON DELETE CASCADE,
        output text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (trade_id, revision, user_id)
      )`,
    ],
  },
];
