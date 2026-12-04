ALTER TABLE menu_items ADD COLUMN price_pending INTEGER NOT NULL DEFAULT 0 CHECK (price_pending IN (0, 1));
--> statement-breakpoint

ALTER TABLE menu_items ADD COLUMN included TEXT NOT NULL DEFAULT '';
