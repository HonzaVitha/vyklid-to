CREATE TABLE partners (
 id TEXT PRIMARY KEY, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 company_name TEXT NOT NULL, company_id TEXT, email TEXT NOT NULL UNIQUE,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','suspended')),
 contract_accepted_at TEXT, services_json TEXT NOT NULL DEFAULT '[]', regions_json TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE portal_users (
 subject TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('admin','partner')),
 partner_id TEXT REFERENCES partners(id), enabled INTEGER NOT NULL DEFAULT 1,
 CHECK((role='admin' AND partner_id IS NULL) OR (role='partner' AND partner_id IS NOT NULL))
);
CREATE TABLE partner_jobs (
 id TEXT PRIMARY KEY, inquiry_id TEXT NOT NULL UNIQUE REFERENCES inquiries(id),
 status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','offered','assigned','confirm','done','archive')),
 price_czk INTEGER CHECK(price_czk>=0), fee_czk INTEGER CHECK(fee_czk>=0 AND fee_czk<=price_czk),
 partner_id TEXT REFERENCES partners(id), scheduled_at TEXT, completed_at TEXT,
 revision INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(status NOT IN ('assigned','confirm','done') OR partner_id IS NOT NULL)
);
CREATE TABLE job_offers (
 job_id TEXT NOT NULL REFERENCES partner_jobs(id), partner_id TEXT NOT NULL REFERENCES partners(id),
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','accepted','declined','closed')),
 PRIMARY KEY(job_id,partner_id)
);
CREATE TABLE job_events (
 id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES partner_jobs(id), actor_subject TEXT NOT NULL,
 event_type TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 detail_json TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE commission_invoices (
 id TEXT PRIMARY KEY, job_id TEXT NOT NULL UNIQUE REFERENCES partner_jobs(id),
 partner_id TEXT NOT NULL REFERENCES partners(id), fee_czk INTEGER NOT NULL CHECK(fee_czk>=0),
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','issued','paid','overdue','void')),
 issued_at TEXT, due_at TEXT, paid_at TEXT, invoice_number TEXT UNIQUE
);
CREATE INDEX idx_jobs_partner ON partner_jobs(partner_id,status);
CREATE INDEX idx_offers_partner ON job_offers(partner_id,status);
CREATE INDEX idx_invoices_partner ON commission_invoices(partner_id,status);
