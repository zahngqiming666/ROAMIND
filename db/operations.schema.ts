import {sql} from 'drizzle-orm';
import {sqliteTable,text,integer,uniqueIndex,check} from 'drizzle-orm/sqlite-core';
import {tourOrders,customers,staff,suppliers,serviceSkus} from './schema';
export const tourAftercareTickets=sqliteTable('tour_aftercare_tickets',{
 id:text('id').primaryKey(),
 created_at:text('created_at').notNull(),
 updated_at:text('updated_at').notNull(),
 version:integer('version').notNull().default(1),
 order_id:text('order_id').notNull().references(()=>tourOrders.id),
 customer_id:text('customer_id').notNull().references(()=>customers.id),
 owner_id:text('owner_id').notNull().references(()=>staff.id),
 category:text('category').notNull(),
 description:text('description').notNull(),
 status:text('status').notNull().default('new'),
 responsibility:text('responsibility').notNull().default('unverified'),
 result:text('result'),
 due_at:text('due_at').notNull()
});
export const tourTicketEvidence=sqliteTable('tour_ticket_evidence',{
 id:text('id').primaryKey(),
 created_at:text('created_at').notNull(),
 updated_at:text('updated_at').notNull(),
 version:integer('version').notNull().default(1),
 ticket_id:text('ticket_id').notNull().references(()=>tourAftercareTickets.id),
 actor_id:text('actor_id').notNull().references(()=>customers.id),
 note:text('note').notNull(),
 evidence:text('evidence').notNull(),
 from_status:text('from_status'),
 to_status:text('to_status')
});
export const tourReviews=sqliteTable('tour_reviews',{
 id:text('id').primaryKey(),
 created_at:text('created_at').notNull(),
 updated_at:text('updated_at').notNull(),
 version:integer('version').notNull().default(1),
 order_id:text('order_id').notNull().unique().references(()=>tourOrders.id),
 customer_id:text('customer_id').notNull().references(()=>customers.id),
 rating:integer('rating').notNull(),
 comment:text('comment').notNull()
},t=>[check('tour_reviews_rating_check',sql`${t.rating} BETWEEN 1 AND 5`)]);
export const tourCancellationPolicies=sqliteTable('tour_cancellation_policies',{
 id:text('id').primaryKey(),
 created_at:text('created_at').notNull(),
 updated_at:text('updated_at').notNull(),
 version:integer('version').notNull().default(1),
 name:text('name').notNull(),
 public_text:text('public_text').notNull(),
 rule:text('rule').notNull(),
 evidence:text('evidence').notNull(),
 reviewed_by:text('reviewed_by').notNull().references(()=>staff.id),
 expires_at:text('expires_at').notNull(),
 status:text('status').notNull().default('active')
});
export const tourCancellationQuotes=sqliteTable('tour_cancellation_quotes',{
 id:text('id').primaryKey(),
 created_at:text('created_at').notNull(),
 updated_at:text('updated_at').notNull(),
 version:integer('version').notNull().default(1),
 order_id:text('order_id').notNull().references(()=>tourOrders.id),
 kind:text('kind').notNull(),
 status:text('status').notNull().default('proposed'),
 refund_cents:integer('refund_cents').notNull(),
 agency_cents:integer('agency_cents').notNull(),
 platform_cents:integer('platform_cents').notNull(),
 policy_snapshot:text('policy_snapshot').notNull(),
 evidence:text('evidence').notNull(),
 reason:text('reason').notNull(),
 approved_by:text('approved_by').references(()=>staff.id),
 approved_at:text('approved_at')
},t=>[check('tour_cancellation_quotes_refund_cents_check',sql`${t.refund_cents}>=0`),check('tour_cancellation_quotes_agency_cents_check',sql`${t.agency_cents}>=0`),check('tour_cancellation_quotes_platform_cents_check',sql`${t.platform_cents}>=0`),uniqueIndex('tour_quote_one_active').on(t.order_id).where(sql`${t.status} IN ('proposed','approved')`)]);
export const tourSettlements=sqliteTable('tour_settlements',{
 id:text('id').primaryKey(),
 created_at:text('created_at').notNull(),
 updated_at:text('updated_at').notNull(),
 version:integer('version').notNull().default(1),
 order_id:text('order_id').notNull().references(()=>tourOrders.id),
 quote_id:text('quote_id').notNull().references(()=>tourCancellationQuotes.id),
 kind:text('kind').notNull(),
 amount_cents:integer('amount_cents').notNull(),
 provider_reference:text('provider_reference').notNull().unique(),
 evidence:text('evidence').notNull(),
 reason:text('reason').notNull(),
 recorded_by:text('recorded_by').notNull().references(()=>staff.id)
},t=>[check('tour_settlements_amount_cents_check',sql`${t.amount_cents}>0`)]);
export const opsChannels=sqliteTable('ops_channels',{
 id:text('id').primaryKey(),
 created_at:text('created_at').notNull(),
 updated_at:text('updated_at').notNull(),
 version:integer('version').notNull().default(1),
 name:text('name').notNull(),
 source:text('source').notNull(),
 status:text('status').notNull().default('active')
},t=>[uniqueIndex('ops_channel_source_unique').on(t.source)]);
export const opsCampaignCosts=sqliteTable('ops_campaign_costs',{
 id:text('id').primaryKey(),
 created_at:text('created_at').notNull(),
 updated_at:text('updated_at').notNull(),
 version:integer('version').notNull().default(1),
 channel_id:text('channel_id').notNull().references(()=>opsChannels.id),
 campaign:text('campaign').notNull(),
 amount_cents:integer('amount_cents').notNull(),
 spent_on:text('spent_on').notNull(),
 evidence:text('evidence').notNull()
},t=>[check('ops_campaign_costs_amount_cents_check',sql`${t.amount_cents}>=0`)]);
export const opsReferrals=sqliteTable('ops_referrals',{
 id:text('id').primaryKey(),
 created_at:text('created_at').notNull(),
 updated_at:text('updated_at').notNull(),
 version:integer('version').notNull().default(1),
 channel_id:text('channel_id').notNull().references(()=>opsChannels.id),
 campaign:text('campaign').notNull(),
 target_path:text('target_path').notNull(),
 status:text('status').notNull().default('active')
});
export const opsAttributionEvents=sqliteTable('ops_attribution_events',{
 id:text('id').primaryKey(),
 created_at:text('created_at').notNull(),
 updated_at:text('updated_at').notNull(),
 version:integer('version').notNull().default(1),
 referral_id:text('referral_id').notNull().references(()=>opsReferrals.id),
 event:text('event').notNull(),
 token_hash:text('token_hash').notNull()
},t=>[uniqueIndex('ops_event_once').on(t.referral_id,t.event,t.token_hash)]);
export const opsConversions=sqliteTable('ops_conversions',{
 id:text('id').primaryKey(),
 created_at:text('created_at').notNull(),
 updated_at:text('updated_at').notNull(),
 version:integer('version').notNull().default(1),
 referral_id:text('referral_id').notNull().references(()=>opsReferrals.id),
 line:text('line').notNull(),
 business_id:text('business_id').notNull(),
 evidence:text('evidence').notNull(),
 recorded_by:text('recorded_by').notNull().references(()=>staff.id)
},t=>[uniqueIndex('ops_conversions_business_unique').on(t.line,t.business_id)]);
export const opsSupplierObservations=sqliteTable('ops_supplier_observations',{
 id:text('id').primaryKey(),
 created_at:text('created_at').notNull(),
 updated_at:text('updated_at').notNull(),
 version:integer('version').notNull().default(1),
 supplier_id:text('supplier_id').notNull().references(()=>suppliers.id),
 kind:text('kind').notNull(),
 note:text('note').notNull(),
 evidence:text('evidence').notNull(),
 status:text('status').notNull().default('observing'),
 reviewed_by:text('reviewed_by').references(()=>staff.id),
 conclusion:text('conclusion')
});
export const opsPriceObservations=sqliteTable('ops_price_observations',{
 id:text('id').primaryKey(),
 created_at:text('created_at').notNull(),
 updated_at:text('updated_at').notNull(),
 version:integer('version').notNull().default(1),
 supplier_id:text('supplier_id').notNull().references(()=>suppliers.id),
 sku_id:text('sku_id').notNull().references(()=>serviceSkus.id),
 amount_cents:integer('amount_cents').notNull(),
 observed_at:text('observed_at').notNull(),
 evidence:text('evidence').notNull(),
 recorded_by:text('recorded_by').notNull().references(()=>staff.id)
},t=>[check('ops_price_observations_amount_cents_check',sql`${t.amount_cents}>=0`)]);
