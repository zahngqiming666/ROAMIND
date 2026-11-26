CREATE TABLE IF NOT EXISTS payment_intents (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 line TEXT NOT NULL CHECK(line IN ('diy','service','tour')), business_id TEXT NOT NULL, customer_id TEXT NOT NULL REFERENCES customers(id),
 amount_cents INTEGER NOT NULL CHECK(amount_cents>0), currency TEXT NOT NULL DEFAULT 'CNY', app_id TEXT NOT NULL, mch_id TEXT NOT NULL, openid TEXT NOT NULL,
 out_trade_no TEXT NOT NULL UNIQUE, status TEXT NOT NULL DEFAULT 'queued', prepay_id TEXT, provider_transaction_id TEXT UNIQUE, ledger_id TEXT, last_error TEXT,
 UNIQUE(line,business_id)
);
CREATE TABLE IF NOT EXISTS payment_refund_intents (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 payment_intent_id TEXT NOT NULL REFERENCES payment_intents(id), amount_cents INTEGER NOT NULL CHECK(amount_cents>0), out_refund_no TEXT NOT NULL UNIQUE,
 status TEXT NOT NULL DEFAULT 'queued', provider_refund_id TEXT UNIQUE, reason TEXT NOT NULL, approved_by TEXT NOT NULL REFERENCES staff(id), service_refund_id TEXT REFERENCES service_refund_records(id), last_error TEXT
);
CREATE TABLE IF NOT EXISTS payment_operations (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', attempts INTEGER NOT NULL DEFAULT 0, available_at TEXT NOT NULL, lease_until TEXT, last_error TEXT,
 UNIQUE(entity_type,entity_id,kind)
);
CREATE TABLE IF NOT EXISTS payment_receipts (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 event_id TEXT NOT NULL UNIQUE, digest TEXT NOT NULL, entity_id TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS payment_facts (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
 kind TEXT NOT NULL, provider_id TEXT NOT NULL UNIQUE, intent_id TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(amount_cents>0), ledger_id TEXT NOT NULL,
 UNIQUE(kind,intent_id)
);
CREATE INDEX IF NOT EXISTS payment_jobs_due ON payment_operations(status,available_at);

CREATE UNIQUE INDEX IF NOT EXISTS payment_refund_active_service_unique ON payment_refund_intents(service_refund_id) WHERE status <> 'closed';

