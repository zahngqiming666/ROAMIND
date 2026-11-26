CREATE TABLE companion_media_attempts(
 id TEXT PRIMARY KEY,customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
 media_id TEXT NOT NULL REFERENCES journey_media(id) ON DELETE CASCADE,
 moment_id TEXT NOT NULL REFERENCES moments(id) ON DELETE CASCADE,
 request_key TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(customer_id,request_key)
);
CREATE TRIGGER companion_forget_media_attempt AFTER UPDATE OF deleted_at ON moments WHEN NEW.deleted_at IS NOT NULL BEGIN DELETE FROM companion_media_attempts WHERE moment_id=NEW.id; END;

