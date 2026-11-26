CREATE TABLE companion_vectors(
 id TEXT PRIMARY KEY REFERENCES moments(id) ON DELETE CASCADE,customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
 source_version INTEGER NOT NULL, model TEXT NOT NULL, embedding TEXT NOT NULL
);
CREATE INDEX companion_vectors_owner ON companion_vectors(customer_id,model);
CREATE TRIGGER companion_vector_revise AFTER UPDATE ON moments BEGIN DELETE FROM companion_vectors WHERE id=NEW.id; END;
CREATE TRIGGER companion_vector_revoke AFTER UPDATE OF memory_consent ON companion_settings WHEN NEW.memory_consent=0 BEGIN DELETE FROM companion_vectors WHERE customer_id=NEW.customer_id; END;
