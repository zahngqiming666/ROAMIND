CREATE TABLE IF NOT EXISTS local_accounts (
 id TEXT PRIMARY KEY, customer_id TEXT NOT NULL UNIQUE REFERENCES customers(id) ON DELETE CASCADE,
 login TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, verifier TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS companion_settings (
 id TEXT PRIMARY KEY, customer_id TEXT NOT NULL UNIQUE REFERENCES customers(id) ON DELETE CASCADE,
 memory_consent INTEGER NOT NULL DEFAULT 0, provider TEXT, model TEXT, secret TEXT
);
CREATE TABLE IF NOT EXISTS companion_aliases (
 id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
 alias TEXT NOT NULL, canonical TEXT NOT NULL, UNIQUE(customer_id,alias)
);
CREATE INDEX IF NOT EXISTS idx_companion_memory_date ON moments(author_id,local_date) WHERE deleted_at IS NULL;
CREATE VIRTUAL TABLE IF NOT EXISTS _companion_fts USING fts5(body, tokenize='trigram');
INSERT INTO _companion_fts(rowid,body)
 SELECT rowid,coalesce(text,'')||' '||coalesce(place,'')||' '||coalesce(emotion,'')||' '||coalesce(companions,'') FROM moments WHERE deleted_at IS NULL;
CREATE TRIGGER companion_index_insert AFTER INSERT ON moments WHEN NEW.deleted_at IS NULL BEGIN
 INSERT INTO _companion_fts(rowid,body) VALUES(NEW.rowid,coalesce(NEW.text,'')||' '||coalesce(NEW.place,'')||' '||coalesce(NEW.emotion,'')||' '||coalesce(NEW.companions,''));
END;
CREATE TRIGGER companion_index_update AFTER UPDATE ON moments BEGIN
 DELETE FROM _companion_fts WHERE rowid=OLD.rowid;
 INSERT INTO _companion_fts(rowid,body) SELECT NEW.rowid,coalesce(NEW.text,'')||' '||coalesce(NEW.place,'')||' '||coalesce(NEW.emotion,'')||' '||coalesce(NEW.companions,'') WHERE NEW.deleted_at IS NULL;
END;
CREATE TRIGGER companion_index_delete AFTER DELETE ON moments BEGIN DELETE FROM _companion_fts WHERE rowid=OLD.rowid; END;

