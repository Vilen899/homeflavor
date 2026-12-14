CREATE TABLE IF NOT EXISTS kitchen_mail_queue (order_id TEXT PRIMARY KEY, attempts INTEGER NOT NULL DEFAULT 0, next_try INTEGER NOT NULL DEFAULT 0, sent_at INTEGER, last_error TEXT);
CREATE TRIGGER IF NOT EXISTS kitchen_mail_on_order AFTER INSERT ON order_requests WHEN NEW.channel='website' AND NEW.preview=0 BEGIN INSERT OR IGNORE INTO kitchen_mail_queue(order_id) VALUES(NEW.id); END;
