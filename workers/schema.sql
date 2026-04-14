CREATE TABLE IF NOT EXISTS users (
  user_id        TEXT PRIMARY KEY,
  auth_token     TEXT,
  display_name   TEXT,
  timezone       TEXT NOT NULL DEFAULT 'Asia/Seoul',
  alert_hour_local INTEGER NOT NULL DEFAULT 9,
  checkin_window_hours INTEGER NOT NULL DEFAULT 48,
  emergency_emails TEXT NOT NULL DEFAULT '[]',
  emergency_phones TEXT NOT NULL DEFAULT '[]',
  alert_message  TEXT,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  last_check_in_at TEXT,
  pending_alert  TEXT,
  expo_push_token TEXT,
  push_reminders_sent TEXT NOT NULL DEFAULT '[]',
  google_id      TEXT,
  apple_id       TEXT,
  phone          TEXT,
  email          TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_id ON users(google_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_apple_id ON users(apple_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone ON users(phone);

CREATE TABLE IF NOT EXISTS phone_verification (
  phone      TEXT PRIMARY KEY,
  code       TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alert_history (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  alert_id         TEXT NOT NULL,
  user_id          TEXT NOT NULL,
  trigger_at       TEXT NOT NULL,
  send_at          TEXT NOT NULL,
  processed_at     TEXT NOT NULL,
  status           TEXT NOT NULL,
  reason           TEXT,
  recipients       TEXT NOT NULL DEFAULT '[]',
  provider         TEXT NOT NULL,
  provider_message_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_alert_history_user_id      ON alert_history(user_id);
CREATE INDEX IF NOT EXISTS idx_alert_history_processed_at ON alert_history(processed_at DESC);
CREATE INDEX IF NOT EXISTS idx_alert_history_status       ON alert_history(status);
