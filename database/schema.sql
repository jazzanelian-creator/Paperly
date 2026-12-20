-- Paperly database schema (SQLite).
-- All money values are stored as INTEGER "bani" (1 RON = 100 bani) to avoid floating-point rounding errors.
-- All dates are stored as TEXT in UTC, format 'YYYY-MM-DD HH:MM:SS' (SQLite datetime('now')).

PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name     TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT    NOT NULL,                       -- bcrypt hash, never the plain password
  role          TEXT    NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Login sessions. The browser keeps a random token in an HttpOnly cookie;
-- the database only stores the SHA-256 hash of that token.
CREATE TABLE sessions (
  token_hash TEXT    PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT    NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE categories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT    NOT NULL UNIQUE,                  -- used in URLs, e.g. "notebooks"
  name        TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  description TEXT    NOT NULL DEFAULT ''
);

CREATE TABLE products (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  name        TEXT    NOT NULL UNIQUE COLLATE NOCASE,   -- unique name = duplicate detection
  description TEXT    NOT NULL,
  image       TEXT    NOT NULL,                         -- public path, e.g. /images/products/a4-notebook.svg
  price_bani  INTEGER NOT NULL CHECK (price_bani > 0),  -- current price, VAT included
  stock       INTEGER NOT NULL CHECK (stock >= 0),
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Every price a product has had. A new row is added when a product is created
-- and each time its price changes. Used to find the lowest price of the last 30 days.
CREATE TABLE product_price_history (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  price_bani INTEGER NOT NULL CHECK (price_bani > 0),
  changed_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE discount_codes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  code       TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  type       TEXT    NOT NULL CHECK (type IN ('percent', 'fixed')),
  value      INTEGER NOT NULL CHECK (value > 0),        -- percent: 1-100, fixed: amount in bani
  starts_at  TEXT    NOT NULL,                          -- first valid day, 'YYYY-MM-DD'
  expires_at TEXT    NOT NULL,                          -- last valid day, 'YYYY-MM-DD'
  max_uses   INTEGER CHECK (max_uses IS NULL OR max_uses > 0), -- NULL = unlimited
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  is_active  INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE orders (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  order_number    TEXT    NOT NULL UNIQUE,              -- e.g. PAP-20261220-4F9A1C
  user_id         INTEGER NOT NULL REFERENCES users(id),
  customer_name   TEXT    NOT NULL,
  phone           TEXT    NOT NULL,
  email           TEXT    NOT NULL,
  address         TEXT    NOT NULL,
  delivery_method TEXT    NOT NULL,
  payment_method  TEXT    NOT NULL,
  subtotal_bani   INTEGER NOT NULL,
  discount_code   TEXT,                                 -- code text kept for history
  discount_bani   INTEGER NOT NULL DEFAULT 0,
  shipping_bani   INTEGER NOT NULL DEFAULT 0,
  total_bani      INTEGER NOT NULL,
  status          TEXT    NOT NULL DEFAULT 'New'
                  CHECK (status IN ('New', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled')),
  created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Products of an order. Name and price are copied at purchase time so the order
-- stays correct even if the product is later edited or deleted.
CREATE TABLE order_items (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id        INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id      INTEGER REFERENCES products(id) ON DELETE SET NULL,
  product_name    TEXT    NOT NULL,
  unit_price_bani INTEGER NOT NULL,
  quantity        INTEGER NOT NULL CHECK (quantity > 0),
  line_total_bani INTEGER NOT NULL
);

CREATE INDEX idx_products_category ON products(category_id);
CREATE INDEX idx_price_history_product ON product_price_history(product_id, changed_at);
CREATE INDEX idx_orders_user ON orders(user_id);
CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_sessions_user ON sessions(user_id);
