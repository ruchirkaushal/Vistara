-- Every table VISTARA keeps. The same file runs on PostgreSQL and SQLite.
-- Times are milliseconds since 1970 (UTC) in BIGINT columns. Money is whole rupees.

-- ---------- accounts ----------
CREATE TABLE IF NOT EXISTS users (
  id             TEXT PRIMARY KEY,
  email          TEXT UNIQUE,                   -- lower case; empty for phone-only accounts
  password_hash  TEXT,                          -- scrypt; empty when the person logs in by code, Google or Apple
  first_name     TEXT NOT NULL,
  last_name      TEXT NOT NULL,
  phone          TEXT,
  role           TEXT NOT NULL DEFAULT 'customer', -- 'customer' or 'admin'
  email_verified INTEGER NOT NULL DEFAULT 0,
  phone_verified INTEGER NOT NULL DEFAULT 0,
  created_at     BIGINT NOT NULL,
  updated_at     BIGINT NOT NULL
);

-- one proven phone number belongs to one account
CREATE UNIQUE INDEX IF NOT EXISTS users_phone ON users(phone) WHERE phone_verified = 1;

-- the 6-digit login code waiting for one email or phone number (only its hash is kept)
CREATE TABLE IF NOT EXISTS otp_codes (
  target     TEXT PRIMARY KEY,
  code_hash  TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  sent_at    BIGINT NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0
);

-- one row per signed-in browser; the cookie holds a random token, we keep only its SHA-256
CREATE TABLE IF NOT EXISTS sessions (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   BIGINT NOT NULL,
  expires_at   BIGINT NOT NULL,
  last_seen_at BIGINT NOT NULL,
  user_agent   TEXT,
  ip           TEXT
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

-- one-time links for "verify your email" and "reset your password" (SHA-256 of the token)
CREATE TABLE IF NOT EXISTS auth_tokens (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose    TEXT NOT NULL,                     -- 'verify_email' or 'reset_password'
  expires_at BIGINT NOT NULL,
  used_at    BIGINT,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_tokens_user ON auth_tokens(user_id);

-- ---------- venues and events ----------
CREATE TABLE IF NOT EXISTS venues (
  id       TEXT PRIMARY KEY,
  name     TEXT NOT NULL,
  city     TEXT NOT NULL,
  entrance TEXT NOT NULL,
  viewer   TEXT NOT NULL                        -- 3D file in the website's /venues folder
);

-- a block or stand of seats. rows_json: [{"l":"A","p":2500,"s":[[1,20],[24,40]]}]
CREATE TABLE IF NOT EXISTS sections (
  venue_id  TEXT NOT NULL REFERENCES venues(id),
  code      TEXT NOT NULL,
  name      TEXT NOT NULL,
  grp       TEXT NOT NULL,
  seats     INTEGER NOT NULL,
  min_price INTEGER NOT NULL,
  max_price INTEGER NOT NULL,
  sort      INTEGER NOT NULL,
  rows_json TEXT NOT NULL,
  PRIMARY KEY (venue_id, code)
);

CREATE TABLE IF NOT EXISTS events (
  id           TEXT PRIMARY KEY,
  category     TEXT NOT NULL,                   -- 'football', 'cricket', 'motorsport', 'concert'
  competition  TEXT NOT NULL,
  title        TEXT NOT NULL,
  subtitle     TEXT,
  venue_id     TEXT NOT NULL REFERENCES venues(id),
  starts_at    BIGINT NOT NULL,
  price_factor REAL NOT NULL DEFAULT 1,         -- seat price = venue price x this
  presold_pct  INTEGER NOT NULL DEFAULT 0,      -- share of seats sold elsewhere (demo data)
  status       TEXT NOT NULL DEFAULT 'on_sale', -- 'on_sale', 'cancelled' or 'completed'
  created_at   BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_start ON events(starts_at);

-- ---------- booking ----------
CREATE TABLE IF NOT EXISTS holds (
  id           TEXT PRIMARY KEY,
  user_id      TEXT REFERENCES users(id) ON DELETE SET NULL,
  event_id     TEXT NOT NULL REFERENCES events(id),
  section_code TEXT NOT NULL,
  seats_json   TEXT NOT NULL,                   -- [{"label":"C-12","price":2500}]
  status       TEXT NOT NULL DEFAULT 'active',  -- 'active', 'converted' or 'released'
  expires_at   BIGINT NOT NULL,
  created_at   BIGINT NOT NULL
);

-- One row per taken seat. The primary key makes it impossible to sell a seat twice.
CREATE TABLE IF NOT EXISTS seat_locks (
  event_id     TEXT NOT NULL,
  section_code TEXT NOT NULL,
  seat_label   TEXT NOT NULL,
  hold_id      TEXT,
  order_id     TEXT,
  expires_at   BIGINT,
  PRIMARY KEY (event_id, section_code, seat_label)
);
CREATE INDEX IF NOT EXISTS seat_locks_hold ON seat_locks(hold_id);
CREATE INDEX IF NOT EXISTS seat_locks_order ON seat_locks(order_id);

CREATE TABLE IF NOT EXISTS orders (
  id               TEXT PRIMARY KEY,
  order_no         TEXT NOT NULL UNIQUE,
  user_id          TEXT REFERENCES users(id) ON DELETE SET NULL,
  hold_id          TEXT,
  event_id         TEXT NOT NULL REFERENCES events(id),
  section_code     TEXT NOT NULL,
  first_name       TEXT NOT NULL,
  last_name        TEXT NOT NULL,
  email            TEXT NOT NULL,
  phone            TEXT NOT NULL,
  country          TEXT NOT NULL,
  seats_subtotal   INTEGER NOT NULL,
  booking_fee      INTEGER NOT NULL,
  discount         INTEGER NOT NULL DEFAULT 0,
  coupon           TEXT,
  total            INTEGER NOT NULL,
  status           TEXT NOT NULL DEFAULT 'paid',
  payment_provider TEXT,
  payment_ref      TEXT,
  card_last4       TEXT,
  created_at       BIGINT NOT NULL,
  refunded_at      BIGINT
);
CREATE INDEX IF NOT EXISTS orders_email ON orders(email);
CREATE INDEX IF NOT EXISTS orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS orders_event ON orders(event_id);

-- one ticket per seat, each with its own code for the QR scan at the gate
CREATE TABLE IF NOT EXISTS tickets (
  id         TEXT PRIMARY KEY,
  order_id   TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  event_id   TEXT NOT NULL,
  seat_label TEXT NOT NULL,
  price      INTEGER NOT NULL,
  code       TEXT NOT NULL UNIQUE,
  status     TEXT NOT NULL DEFAULT 'valid',     -- 'valid', 'used' or 'refunded'
  scanned_at BIGINT
);
CREATE INDEX IF NOT EXISTS tickets_order ON tickets(order_id);

CREATE TABLE IF NOT EXISTS reminders (
  id         TEXT PRIMARY KEY,
  email      TEXT NOT NULL UNIQUE,
  created_at BIGINT NOT NULL
);
