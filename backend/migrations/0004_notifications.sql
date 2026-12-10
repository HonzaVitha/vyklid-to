CREATE TABLE notification_outbox (inquiry_id TEXT NOT NULL REFERENCES inquiries(id),kind TEXT NOT NULL CHECK(kind IN ('customer','operator')),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,attempts INTEGER NOT NULL DEFAULT 0,last_attempt TEXT,sent_at TEXT,PRIMARY KEY(inquiry_id,kind));
CREATE INDEX idx_notification_pending ON notification_outbox(sent_at,last_attempt);
