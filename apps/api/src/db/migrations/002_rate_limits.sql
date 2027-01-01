-- Rate limits kept in the database, because serverless instances do not share memory.
-- One row per visitor and limit; the window restarts when it has run out.
CREATE TABLE IF NOT EXISTS rate_limits (
  key          TEXT PRIMARY KEY,       -- "<limit name>:<sha-256 of ip or email>"
  window_start BIGINT NOT NULL,        -- milliseconds since 1970 (UTC)
  count        INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_limits_window ON rate_limits(window_start);
