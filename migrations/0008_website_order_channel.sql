CREATE TABLE order_requests_with_website (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT UNIQUE NOT NULL,
  request_hash TEXT NOT NULL,
  number TEXT UNIQUE NOT NULL,
  customer_name TEXT NOT NULL,
  contact TEXT NOT NULL,
  note TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp', 'instagram', 'website')),
  recipient TEXT NOT NULL,
  brand TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('requested', 'confirmed', 'completed', 'cancelled')),
  preview INTEGER NOT NULL CHECK (preview IN (0, 1)),
  total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
  items TEXT NOT NULL,
  created_at TEXT NOT NULL,
  fulfillment_details TEXT NOT NULL DEFAULT '{}'
);
--> statement-breakpoint

INSERT INTO order_requests_with_website (
  id, request_id, request_hash, number, customer_name, contact, note, channel,
  recipient, brand, status, preview, total_cents, items, created_at, fulfillment_details
)
SELECT
  id, request_id, request_hash, number, customer_name, contact, note, channel,
  recipient, brand, status, preview, total_cents, items, created_at, fulfillment_details
FROM order_requests;
--> statement-breakpoint

DROP TABLE order_requests;
--> statement-breakpoint

ALTER TABLE order_requests_with_website RENAME TO order_requests;
--> statement-breakpoint

CREATE INDEX order_requests_created ON order_requests (created_at);
--> statement-breakpoint

CREATE INDEX order_requests_report ON order_requests (preview, created_at);
