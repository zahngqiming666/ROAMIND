ALTER TABLE ai_conversations ADD COLUMN journey_id TEXT REFERENCES journeys(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX ai_conversation_journey ON ai_conversations(customer_id,journey_id) WHERE journey_id IS NOT NULL;

ALTER TABLE ai_conversations ADD COLUMN archived_at TEXT;
