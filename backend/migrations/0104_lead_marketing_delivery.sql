-- Additive, no enrollment or backfill. Each step is claimed once; immutable mail snapshot
-- preserves provider idempotency even if an administrator edits the campaign.
CREATE TABLE lead_marketing_outbox (
 lead_id TEXT NOT NULL REFERENCES lead_email_contacts(id) ON DELETE CASCADE,
 day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 13),
 campaign_id TEXT NOT NULL,
 campaign_revision INTEGER NOT NULL,
 payload_json TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 last_attempt TEXT,
 attempts INTEGER NOT NULL DEFAULT 0,
 sent_at TEXT,
 provider_id TEXT,
 needs_review INTEGER NOT NULL DEFAULT 0 CHECK(needs_review IN (0,1)),
 cancelled_at TEXT,
 PRIMARY KEY(lead_id,day)
);
CREATE INDEX idx_lead_marketing_outbox_sent ON lead_marketing_outbox(sent_at);
CREATE TABLE lead_marketing_runs (
 hour TEXT PRIMARY KEY,
 checked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 candidates INTEGER NOT NULL DEFAULT 0,
 accepted INTEGER NOT NULL DEFAULT 0,
 reviewed INTEGER NOT NULL DEFAULT 0
);
