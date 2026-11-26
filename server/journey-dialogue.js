// Journey chats are private to their author, even on a shared journey.
import {now} from './core.js';
export function createJourneyConversation(c,journey){
 c.add("UPDATE ai_conversations SET archived_at=?,expires_at='9999-12-31T23:59:59.999Z' WHERE customer_id=? AND journey_id IS NULL AND archived_at IS NULL AND expires_at>?",now(),c.user.id,now());
 return c.insert('ai_conversations',{customer_id:c.user.id,journey_id:journey.id,model_consent:0,slots:'{}',business_context:'{}',message_count:0,expires_at:'9999-12-31T23:59:59.999Z'});
}
