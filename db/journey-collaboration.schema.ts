import {sqliteTable,text,uniqueIndex,index,check,integer} from 'drizzle-orm/sqlite-core';
import {sql} from 'drizzle-orm';
import {customers} from './schema';
import {journeys,moments} from './journey.schema';
export const journeyInvitations=sqliteTable('journey_invitations',{
 id:text('id').primaryKey(),created_at:text('created_at').notNull(),updated_at:text('updated_at').notNull(),version:integer('version').notNull().default(1),
 journey_id:text('journey_id').notNull().references(()=>journeys.id),inviter_id:text('inviter_id').notNull().references(()=>customers.id),target_customer_id:text('target_customer_id').notNull().references(()=>customers.id),role:text('role').notNull(),status:text('status').notNull().default('pending'),expires_at:text('expires_at').notNull(),accepted_at:text('accepted_at'),revoked_at:text('revoked_at'),
},t=>[uniqueIndex('journey_invitation_pending_unique').on(t.journey_id,t.target_customer_id).where(sql`${t.status}='pending'`),index('journey_invitation_received').on(t.target_customer_id,t.created_at,t.id),index('journey_invitation_sent').on(t.inviter_id,t.created_at,t.id),check('journey_invitation_role',sql`${t.role} IN ('editor','viewer')`),check('journey_invitation_status',sql`${t.status} IN ('pending','accepted','declined','revoked','expired')`)]);

const revisionColumns=()=>({
 id:text('id').primaryKey(),version:integer('version').notNull().default(1),
 created_at:text('created_at').notNull(),updated_at:text('updated_at').notNull()
});
export const journeyFolioLeaves=sqliteTable('journey_folio_leaves',{
 ...revisionColumns(),journey_id:text('journey_id').notNull().references(()=>journeys.id),
 owner_id:text('owner_id').notNull().references(()=>customers.id),moment_id:text('moment_id').notNull().references(()=>moments.id),
 title:text('title'),note:text('note'),layout:text('layout').notNull().default('ruled'),
 sticker:text('sticker').notNull().default(''),show_media:integer('show_media').notNull().default(1)
},t=>[uniqueIndex('folio_by_moment').on(t.journey_id,t.owner_id,t.moment_id)]);
export const journeyFolioGrants=sqliteTable('journey_folio_grants',{
 ...revisionColumns(),journey_id:text('journey_id').notNull().references(()=>journeys.id),
 owner_id:text('owner_id').notNull().references(()=>customers.id),editor_id:text('editor_id').notNull().references(()=>customers.id),
 member_version:integer('member_version').notNull(),active:integer('active').notNull().default(1)
},t=>[uniqueIndex('folio_by_editor').on(t.journey_id,t.owner_id,t.editor_id)]);
export const momentAnnotations=sqliteTable('moment_annotations',{
 ...revisionColumns(),customer_id:text('customer_id').notNull().references(()=>customers.id),moment_id:text('moment_id').notNull().references(()=>moments.id),
 kind:text('kind').notNull(),text:text('text').notNull()
},t=>[index('moment_annotation_reader').on(t.customer_id,t.moment_id,t.created_at,t.id),
 uniqueIndex('one_current_remark').on(t.customer_id,t.moment_id).where(sql`${t.kind}='remark'`),
 check('annotation_kind',sql`${t.kind} IN ('remark','annotation')`)]);
