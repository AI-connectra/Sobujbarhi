ALTER TABLE products ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '{}',
 ADD COLUMN IF NOT EXISTS cost integer NOT NULL DEFAULT 0 CHECK(cost>=0),
 ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS uid text, ADD COLUMN IF NOT EXISTS token text UNIQUE,
 ADD COLUMN IF NOT EXISTS paid text NOT NULL DEFAULT 'Unverified', ADD COLUMN IF NOT EXISTS shipping_cost int NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS ref text UNIQUE, ADD COLUMN IF NOT EXISTS extra jsonb NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS order_owner ON orders(uid,created_at DESC);
CREATE INDEX IF NOT EXISTS order_status ON orders(status,paid);
CREATE TABLE IF NOT EXISTS members(
 id text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE, role text NOT NULL DEFAULT 'Customer',
 points int NOT NULL DEFAULT 0 CHECK(points>=0), code text UNIQUE DEFAULT upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),
 referred_by text, phone text, sms boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS entries(
 id text PRIMARY KEY DEFAULT gen_random_uuid()::text, kind text NOT NULL, uid text, data jsonb NOT NULL,
 created timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS entries_kind ON entries(kind,created DESC);
CREATE INDEX IF NOT EXISTS entries_user ON entries(uid,kind);
CREATE UNIQUE INDEX IF NOT EXISTS verified_review ON entries(uid,(data->>'product')) WHERE kind='review';
CREATE UNIQUE INDEX IF NOT EXISTS unique_coupon ON entries((data->>'code')) WHERE kind='coupon';
CREATE UNIQUE INDEX IF NOT EXISTS one_claim ON entries((data->>'order')) WHERE kind='claim';
CREATE TABLE IF NOT EXISTS photos(id text PRIMARY KEY DEFAULT gen_random_uuid()::text,uid text NOT NULL,public boolean NOT NULL, bytes bytea, url text,created timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS limits(k text PRIMARY KEY,n int NOT NULL,expires timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS messages(id text PRIMARY KEY DEFAULT gen_random_uuid()::text, uid text, phone text,body text NOT NULL, state text DEFAULT 'Queued',created timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS job_runs(k text PRIMARY KEY,created timestamptz DEFAULT now());
INSERT INTO store_settings(id) VALUES(1) ON CONFLICT DO NOTHING;
INSERT INTO entries(kind,data) SELECT 'coupon',jsonb_build_object('code',upper(promo_code),'percent',promo_discount,'enabled',true,'banner','Welcome to Verdant Root','end','','start','') FROM store_settings WHERE promo_discount>0 ON CONFLICT DO NOTHING;
UPDATE products SET details=jsonb_build_object('light',case id when 'p-101' then 'Bright indirect' when 'p-102' then 'Low' when 'p-103' then 'Full sun' else '' end,'size',case id when 'p-101' then 'Medium' else 'Small' end,'effort',case id when 'p-103' then 'Moderate' else 'Easy' end) WHERE details='{}';
