-- Additive, isolated marketing administration. Existing inquiry emails are read, never opted in.
CREATE TABLE lead_email_contacts (
 id TEXT PRIMARY KEY,
 email TEXT NOT NULL CHECK(email=lower(trim(email)) AND length(email) BETWEEN 3 AND 254),
 service TEXT NOT NULL CHECK(service IN ('moving','clearance')),
 language TEXT NOT NULL CHECK(language IN ('cs','en')),
 source TEXT NOT NULL CHECK(source IN ('popup','calculator')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 review_state TEXT NOT NULL DEFAULT 'review' CHECK(review_state IN ('review','clear','rejected')),
 verified_at TEXT,
 consent_confirmed_at TEXT,
 consent_version TEXT,
 consent_revoked_at TEXT,
 voucher_issued_at TEXT,
 voucher_redeemed_at TEXT,
 UNIQUE(email,service),
 CHECK(consent_confirmed_at IS NULL OR (verified_at IS NOT NULL AND consent_version IS NOT NULL))
);
CREATE TABLE lead_email_suppressions (
 email TEXT PRIMARY KEY,
 reason TEXT NOT NULL CHECK(reason IN ('unsubscribe','bounce','complaint','manual')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 actor_subject TEXT NOT NULL
);
CREATE TABLE lead_campaign_drafts (
 id TEXT PRIMARY KEY,
 title TEXT NOT NULL,
 service TEXT NOT NULL CHECK(service IN ('moving','clearance')),
 language TEXT NOT NULL CHECK(language IN ('cs','en')),
 state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','ready','paused')),
 steps_json TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_by TEXT NOT NULL
);
CREATE INDEX idx_lead_email_segment ON lead_email_contacts(service,language,review_state);
CREATE INDEX idx_inquiry_marketing_email ON inquiries(email,spam_state);

-- Requested voucher fulfillment; no marketing delivery.
ALTER TABLE lead_email_contacts ADD COLUMN consent_requested INTEGER NOT NULL DEFAULT 0 CHECK(consent_requested IN (0,1));
ALTER TABLE lead_email_contacts ADD COLUMN voucher_inquiry_id TEXT;
ALTER TABLE lead_email_contacts ADD COLUMN is_test INTEGER NOT NULL DEFAULT 0 CHECK(is_test IN (0,1));
CREATE UNIQUE INDEX idx_lead_one_redemption ON lead_email_contacts(email) WHERE voucher_inquiry_id IS NOT NULL;
CREATE TABLE lead_voucher_outbox (
 lead_id TEXT PRIMARY KEY REFERENCES lead_email_contacts(id) ON DELETE CASCADE,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 sent_at TEXT,
 provider_id TEXT,
 attempts INTEGER NOT NULL DEFAULT 0,
 last_attempt TEXT,
 next_attempt TEXT,
 needs_review INTEGER NOT NULL DEFAULT 0
);
