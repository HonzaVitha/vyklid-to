ALTER TABLE inquiries ADD COLUMN payload_hash TEXT;
ALTER TABLE inquiries ADD COLUMN fingerprint TEXT;
ALTER TABLE inquiries ADD COLUMN privacy_version TEXT;
CREATE INDEX idx_inquiries_fingerprint ON inquiries(fingerprint,created_at);
CREATE TABLE intake_requests (
 request_key TEXT PRIMARY KEY,
 inquiry_id TEXT NOT NULL REFERENCES inquiries(id),
 payload_hash TEXT NOT NULL
);
CREATE TABLE intake_rate_limits (
 bucket TEXT PRIMARY KEY,
 count INTEGER NOT NULL DEFAULT 1,
 expires_at TEXT NOT NULL
);
ALTER TABLE notification_outbox ADD COLUMN next_attempt TEXT;
ALTER TABLE notification_outbox ADD COLUMN first_attempt TEXT;
ALTER TABLE notification_outbox ADD COLUMN last_error TEXT;
ALTER TABLE notification_outbox ADD COLUMN provider_id TEXT;
ALTER TABLE notification_outbox ADD COLUMN ambiguous INTEGER NOT NULL DEFAULT 0;
ALTER TABLE notification_outbox ADD COLUMN needs_review INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_notification_due ON notification_outbox(sent_at,needs_review,next_attempt);
