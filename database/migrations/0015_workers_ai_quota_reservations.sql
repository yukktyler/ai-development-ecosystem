CREATE TABLE IF NOT EXISTS workers_ai_quota_daily_reservations (
  usage_day TEXT PRIMARY KEY CHECK(length(usage_day) = 10),
  account_plan TEXT NOT NULL CHECK(account_plan = 'free'),
  snapshot_source TEXT NOT NULL CHECK(snapshot_source = 'cloudflare_dashboard_verified'),
  snapshot_observed_at TEXT NOT NULL,
  daily_limit_neurons INTEGER NOT NULL CHECK(daily_limit_neurons = 10000),
  observed_used_neurons INTEGER NOT NULL CHECK(observed_used_neurons BETWEEN 0 AND daily_limit_neurons),
  reserved_neurons INTEGER NOT NULL DEFAULT 0 CHECK(reserved_neurons >= 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(observed_used_neurons + reserved_neurons <= daily_limit_neurons)
);
