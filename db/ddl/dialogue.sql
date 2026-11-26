CREATE TABLE IF NOT EXISTS ai_conversations (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 customer_id TEXT NOT NULL REFERENCES customers(id), model_consent INTEGER NOT NULL DEFAULT 0 CHECK(model_consent IN (0,1)),
 slots TEXT NOT NULL DEFAULT '{}', business_context TEXT NOT NULL DEFAULT '{}', handoff_task_id TEXT REFERENCES task_assignments(id),
 journey_id TEXT REFERENCES journeys(id) ON DELETE SET NULL, archived_at TEXT,
 message_count INTEGER NOT NULL DEFAULT 0 CHECK(message_count>=0), expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_conversation_owner ON ai_conversations(customer_id,expires_at);
CREATE UNIQUE INDEX IF NOT EXISTS ai_conversation_journey ON ai_conversations(customer_id,journey_id) WHERE journey_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS ai_dialogue_messages (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 conversation_id TEXT NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
 role TEXT NOT NULL CHECK(role IN ('user','assistant')), content TEXT NOT NULL, mode TEXT NOT NULL, sources TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS ai_dialogue_conversation ON ai_dialogue_messages(conversation_id,created_at);
