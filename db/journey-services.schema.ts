import {sqliteTable,text,integer,uniqueIndex,index,check} from 'drizzle-orm/sqlite-core';
import {sql} from 'drizzle-orm';
import {customers} from './schema';
export const journeyServiceFavorites=sqliteTable('journey_service_favorites',{
 id:text('id').primaryKey(),created_at:text('created_at').notNull(),updated_at:text('updated_at').notNull(),version:integer('version').notNull().default(1),customer_id:text('customer_id').notNull().references(()=>customers.id),kind:text('kind').notNull(),business_id:text('business_id').notNull(),resource_snapshot:text('resource_snapshot').notNull().default('{}'),deleted_at:text('deleted_at'),
},t=>[uniqueIndex('journey_service_favorite_owner').on(t.customer_id,t.kind,t.business_id),index('journey_service_favorite_created').on(t.customer_id,t.created_at,t.id),check('journey_service_favorite_kind',sql`${t.kind} IN ('sku','tour_product')`)]);
