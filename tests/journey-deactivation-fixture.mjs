import {Context} from '../server/core.js';
import {deactivateJourneyCollaboration} from '../server/journey-collaboration.js';
// Administrative withdrawal remains a privacy boundary separate from the
// customer-facing, cancellable 15-day account deletion flow.
export async function deactivateForTest(f,persona='traveler'){
 const customer=(await f.call('/me','GET',{},persona)).customer,c=new Context(new Request('http://deactivation-fixture'),f.env);c.user=customer;
 await deactivateJourneyCollaboration(c);c.update('customers',customer,{status:'deactivated'});await c.commit();
}
