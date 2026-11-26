CREATE TABLE companion_media_notes(
 id TEXT PRIMARY KEY,customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
 moment_id TEXT NOT NULL REFERENCES moments(id) ON DELETE CASCADE,media_id TEXT NOT NULL REFERENCES journey_media(id) ON DELETE CASCADE,
 description TEXT NOT NULL, provenance TEXT NOT NULL, UNIQUE(customer_id,moment_id,media_id)
);
CREATE INDEX companion_media_by_moment ON companion_media_notes(moment_id);
CREATE TRIGGER companion_caption_unlink AFTER UPDATE OF media_ids,deleted_at ON moments BEGIN
 DELETE FROM companion_media_notes WHERE moment_id=NEW.id AND (NEW.deleted_at IS NOT NULL OR media_id NOT IN(SELECT value FROM json_each(NEW.media_ids)));
END;
CREATE TRIGGER companion_caption_media_delete AFTER UPDATE OF deleted_at ON journey_media WHEN NEW.deleted_at IS NOT NULL BEGIN DELETE FROM companion_media_notes WHERE media_id=NEW.id; END;

