-- Additive, preserving every historical inquiry and legacy Turnstile deployments.
ALTER TABLE inquiries ADD COLUMN spam_state TEXT NOT NULL DEFAULT 'clear' CHECK(spam_state IN ('clear','review','rejected'));
ALTER TABLE inquiries ADD COLUMN spam_reasons TEXT NOT NULL DEFAULT '[]';
CREATE TABLE IF NOT EXISTS intake_guard_sessions (
 token_hash TEXT PRIMARY KEY,
 host TEXT NOT NULL,
 issued_ms INTEGER NOT NULL,
 expires_ms INTEGER NOT NULL,
 request_key TEXT
);
CREATE INDEX IF NOT EXISTS intake_guard_expiry ON intake_guard_sessions(expires_ms);
CREATE INDEX IF NOT EXISTS inquiry_spam_review ON inquiries(spam_state,created_at);
-- Guard against accidental outbox or supplier assignment through legacy code.
CREATE TRIGGER IF NOT EXISTS guard_no_mail BEFORE INSERT ON notification_outbox
 WHEN EXISTS(SELECT 1 FROM inquiries WHERE id=NEW.inquiry_id AND spam_state<>'clear')
 BEGIN SELECT RAISE(ABORT,'Inquiry awaiting review'); END;
CREATE TRIGGER IF NOT EXISTS guard_no_job BEFORE INSERT ON partner_jobs
 WHEN EXISTS(SELECT 1 FROM inquiries WHERE id=NEW.inquiry_id AND spam_state<>'clear')
 BEGIN SELECT RAISE(ABORT,'Inquiry awaiting review'); END;
-- A deliberate operator release queues notifications in the same DB transaction.
CREATE TRIGGER IF NOT EXISTS guard_release AFTER UPDATE OF spam_state ON inquiries
 WHEN OLD.spam_state='review' AND NEW.spam_state='clear'
 BEGIN
 INSERT INTO notification_outbox(inquiry_id,kind) VALUES(NEW.id,'operator') ON CONFLICT(inquiry_id,kind) DO NOTHING;
 INSERT INTO notification_outbox(inquiry_id,kind) SELECT NEW.id,'customer' WHERE NEW.email IS NOT NULL AND NEW.email<>'' ON CONFLICT(inquiry_id,kind) DO NOTHING;
 END;
