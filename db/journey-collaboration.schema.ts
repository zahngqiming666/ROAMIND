import {sqliteTable,text,uniqueIndex,index,check,integer} from 'drizzle-orm/sqlite-core';
import {sql} from 'drizzle-orm';
import {customers} from './schema';
import {journeys} from './journey.schema';
export const journeyInvitations=sqliteTable('journey_invitations',{
 id:text('id').primaryKey(),created_at:text('created_at').notNull(),updated_at:text('updated_at').notNull(),version:integer('version').notNull().default(1),
 journey_id:text('journey_id').notNull().references(()=>journeys.id),inviter_id:text('inviter_id').notNull().references(()=>customers.id),target_customer_id:text('target_customer_id').notNull().references(()=>customers.id),role:text('role').notNull(),status:text('status').notNull().default('pending'),expires_at:text('expires_at').notNull(),accepted_at:text('accepted_at'),revoked_at:text('revoked_at'),
},t=>[uniqueIndex('journey_invitation_pending_unique').on(t.journey_id,t.target_customer_id).where(sql`${t.status}='pending'`),index('journey_invitation_received').on(t.target_customer_id,t.created_at,t.id),index('journey_invitation_sent').on(t.inviter_id,t.created_at,t.id),check('journey_invitation_role',sql`${t.role} IN ('editor','viewer')`),check('journey_invitation_status',sql`${t.status} IN ('pending','accepted','declined','revoked','expired')`)]);
