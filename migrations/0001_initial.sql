CREATE TABLE site_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  data TEXT NOT NULL
);
--> statement-breakpoint

CREATE TABLE menu_items (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  image TEXT NOT NULL,
  available INTEGER NOT NULL CHECK (available IN (0, 1)),
  featured INTEGER NOT NULL CHECK (featured IN (0, 1)),
  sort_order INTEGER NOT NULL
);
--> statement-breakpoint

CREATE INDEX menu_items_sort ON menu_items (sort_order, name);
--> statement-breakpoint

CREATE TABLE order_requests (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT UNIQUE NOT NULL,
  request_hash TEXT NOT NULL,
  number TEXT UNIQUE NOT NULL,
  customer_name TEXT NOT NULL,
  contact TEXT NOT NULL,
  note TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp', 'instagram')),
  recipient TEXT NOT NULL,
  brand TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('requested', 'confirmed', 'completed', 'cancelled')),
  preview INTEGER NOT NULL CHECK (preview IN (0, 1)),
  total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
  items TEXT NOT NULL,
  created_at TEXT NOT NULL
);
--> statement-breakpoint

CREATE INDEX order_requests_created ON order_requests (created_at);
CREATE INDEX order_requests_report ON order_requests (preview, created_at);
--> statement-breakpoint

CREATE TABLE site_visits (
  session_id TEXT NOT NULL,
  bucket INTEGER NOT NULL,
  visit_date TEXT NOT NULL,
  source TEXT NOT NULL,
  PRIMARY KEY (session_id, bucket)
);
--> statement-breakpoint

CREATE INDEX site_visits_date ON site_visits (visit_date);
--> statement-breakpoint

CREATE TABLE login_attempts (
  visitor TEXT NOT NULL,
  bucket INTEGER NOT NULL,
  attempts INTEGER NOT NULL,
  PRIMARY KEY (visitor, bucket)
);
--> statement-breakpoint

CREATE INDEX login_attempts_bucket ON login_attempts (bucket);
