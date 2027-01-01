-- Organisers edit events now, so remember when.
ALTER TABLE events ADD COLUMN updated_at BIGINT;
