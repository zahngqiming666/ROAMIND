CREATE TABLE model_platform_policy (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  qwen_enabled INTEGER NOT NULL CHECK (qwen_enabled IN (0, 1)),
  deepseek_enabled INTEGER NOT NULL CHECK (deepseek_enabled IN (0, 1)),
  daily_user_limit INTEGER NOT NULL CHECK (daily_user_limit BETWEEN 0 AND 100000),
  version INTEGER NOT NULL CHECK (version >= 1),
  updated_at TEXT NOT NULL
);
INSERT INTO model_platform_policy VALUES(1, 1, 1, 100, 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'));

CREATE TABLE model_request_usage (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  utc_day TEXT NOT NULL,
  provider TEXT NOT NULL CHECK(provider IN ('qwen','deepseek')),
  operation TEXT NOT NULL CHECK(operation IN ('reflection','media_index','connection','dialogue','embedding')),
  input_tokens INTEGER CHECK(input_tokens >= 0),
  output_tokens INTEGER CHECK(output_tokens >= 0)
);
CREATE INDEX model_usage_user_day ON model_request_usage(customer_id,utc_day);
CREATE INDEX model_usage_report_day ON model_request_usage(utc_day,provider,operation);
