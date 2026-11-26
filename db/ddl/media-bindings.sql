CREATE TABLE IF NOT EXISTS media_bindings (
 id TEXT PRIMARY KEY,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,
 media_id TEXT NOT NULL REFERENCES private_media(id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('tour_ticket','discovery','service_case','diy_ticket')),
 business_id TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked')),
 bound_by TEXT NOT NULL REFERENCES customers(id),revoked_by TEXT REFERENCES customers(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS media_binding_business_unique ON media_bindings(media_id,kind,business_id);
CREATE INDEX IF NOT EXISTS media_binding_business ON media_bindings(kind,business_id,status);
