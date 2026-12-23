-- Verdant Root v2 — Neon PostgreSQL Schema

CREATE TABLE IF NOT EXISTS store_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  store_name TEXT NOT NULL DEFAULT 'Verdant Root',
  inside_city_fee INTEGER NOT NULL DEFAULT 70,
  outside_city_fee INTEGER NOT NULL DEFAULT 130,
  free_delivery_threshold INTEGER NOT NULL DEFAULT 1500,
  promo_code TEXT NOT NULL DEFAULT 'GREEN10',
  promo_discount INTEGER NOT NULL DEFAULT 10,
  bkash_number TEXT NOT NULL DEFAULT '01700-000000',
  nagad_number TEXT NOT NULL DEFAULT '01800-000000',
  whatsapp_number TEXT NOT NULL DEFAULT '8801700000000',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  unit TEXT NOT NULL,
  tag TEXT NOT NULL DEFAULT '',
  care TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '/images/monstera.jpg',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_date DATE NOT NULL DEFAULT CURRENT_DATE,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  delivery_zone TEXT NOT NULL DEFAULT 'Inside City',
  payment_method TEXT NOT NULL DEFAULT 'Cash on Delivery',
  payment_trx_id TEXT NOT NULL DEFAULT '',
  payment_sender TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Pending',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal INTEGER NOT NULL DEFAULT 0,
  discount INTEGER NOT NULL DEFAULT 0,
  delivery_fee INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
