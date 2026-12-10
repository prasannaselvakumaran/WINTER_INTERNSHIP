ALTER TABLE users
  ADD COLUMN IF NOT EXISTS last_recovery_ack_date DATE;