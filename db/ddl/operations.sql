CREATE TABLE IF NOT EXISTS tour_aftercare_tickets (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 order_id TEXT NOT NULL REFERENCES tour_orders(id), customer_id TEXT NOT NULL REFERENCES customers(id), owner_id TEXT NOT NULL REFERENCES staff(id),
 category TEXT NOT NULL, description TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', responsibility TEXT NOT NULL DEFAULT 'unverified', result TEXT, due_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tour_ticket_evidence (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 ticket_id TEXT NOT NULL REFERENCES tour_aftercare_tickets(id), actor_id TEXT NOT NULL REFERENCES customers(id), note TEXT NOT NULL, evidence TEXT NOT NULL, from_status TEXT, to_status TEXT
);
CREATE TABLE IF NOT EXISTS tour_reviews (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 order_id TEXT NOT NULL UNIQUE REFERENCES tour_orders(id), customer_id TEXT NOT NULL REFERENCES customers(id), rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5), comment TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tour_cancellation_policies (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 name TEXT NOT NULL, public_text TEXT NOT NULL, rule TEXT NOT NULL, evidence TEXT NOT NULL, reviewed_by TEXT NOT NULL REFERENCES staff(id), expires_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active'
);
CREATE TABLE IF NOT EXISTS tour_cancellation_quotes (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 order_id TEXT NOT NULL REFERENCES tour_orders(id), kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'proposed', refund_cents INTEGER NOT NULL CHECK(refund_cents>=0),
 agency_cents INTEGER NOT NULL CHECK(agency_cents>=0), platform_cents INTEGER NOT NULL CHECK(platform_cents>=0), policy_snapshot TEXT NOT NULL,
 evidence TEXT NOT NULL, reason TEXT NOT NULL, approved_by TEXT REFERENCES staff(id), approved_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS tour_quote_one_active ON tour_cancellation_quotes(order_id) WHERE status IN ('proposed','approved');
CREATE TABLE IF NOT EXISTS tour_settlements (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 order_id TEXT NOT NULL REFERENCES tour_orders(id), quote_id TEXT NOT NULL REFERENCES tour_cancellation_quotes(id), kind TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(amount_cents>0),
 provider_reference TEXT NOT NULL UNIQUE, evidence TEXT NOT NULL, reason TEXT NOT NULL, recorded_by TEXT NOT NULL REFERENCES staff(id)
);
CREATE TABLE IF NOT EXISTS ops_channels (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 name TEXT NOT NULL, source TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active'
);
CREATE TABLE IF NOT EXISTS ops_campaign_costs (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 channel_id TEXT NOT NULL REFERENCES ops_channels(id), campaign TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(amount_cents>=0), spent_on TEXT NOT NULL, evidence TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ops_referrals (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 channel_id TEXT NOT NULL REFERENCES ops_channels(id), campaign TEXT NOT NULL, target_path TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active'
);
CREATE TABLE IF NOT EXISTS ops_attribution_events (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 referral_id TEXT NOT NULL REFERENCES ops_referrals(id), event TEXT NOT NULL, token_hash TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ops_event_once ON ops_attribution_events(referral_id,event,token_hash);
CREATE TABLE IF NOT EXISTS ops_conversions (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 referral_id TEXT NOT NULL REFERENCES ops_referrals(id), line TEXT NOT NULL, business_id TEXT NOT NULL, evidence TEXT NOT NULL, recorded_by TEXT NOT NULL REFERENCES staff(id),
 UNIQUE(line,business_id)
);
CREATE TABLE IF NOT EXISTS ops_supplier_observations (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 supplier_id TEXT NOT NULL REFERENCES suppliers(id), kind TEXT NOT NULL, note TEXT NOT NULL, evidence TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'observing',
 reviewed_by TEXT REFERENCES staff(id), conclusion TEXT
);
CREATE TABLE IF NOT EXISTS ops_price_observations (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 supplier_id TEXT NOT NULL REFERENCES suppliers(id), sku_id TEXT NOT NULL REFERENCES service_skus(id), amount_cents INTEGER NOT NULL CHECK(amount_cents>=0),
 observed_at TEXT NOT NULL, evidence TEXT NOT NULL, recorded_by TEXT NOT NULL REFERENCES staff(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS ops_channel_source_unique ON ops_channels(source);
