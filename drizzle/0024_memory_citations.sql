-- Remove derived source pointers from historical conversations once an author deletes the Moment.
CREATE TRIGGER companion_forget_source AFTER UPDATE OF deleted_at ON moments
WHEN OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL BEGIN
 UPDATE ai_dialogue_messages SET sources=(
  SELECT json_group_array(json(ref.value)) FROM json_each(ai_dialogue_messages.sources) ref
  WHERE json_extract(ref.value,'$.type')<>'moment' OR json_extract(ref.value,'$.id')<>NEW.id
 ) WHERE mode='memory_lookup' AND EXISTS(
  SELECT 1 FROM json_each(ai_dialogue_messages.sources) ref WHERE json_extract(ref.value,'$.id')=NEW.id
 );
 UPDATE idempotency SET response=json_set(response,'$.sources',json((
  SELECT json_group_array(json(ref.value)) FROM json_each(idempotency.response,'$.sources') ref
  WHERE json_extract(ref.value,'$.id')<>NEW.id
 ))) WHERE scope=NEW.author_id||':POST:/ai/dialogue' AND json_extract(response,'$.mode')='memory_lookup'
 AND EXISTS(SELECT 1 FROM json_each(response,'$.sources') ref WHERE json_extract(ref.value,'$.id')=NEW.id);
END;
