ALTER TABLE companion_turns ADD COLUMN input_hash TEXT;
ALTER TABLE companion_turns ADD COLUMN reply_id TEXT REFERENCES ai_dialogue_messages(id) ON DELETE CASCADE;
ALTER TABLE companion_turns ADD COLUMN started_at INTEGER NOT NULL DEFAULT 0;

