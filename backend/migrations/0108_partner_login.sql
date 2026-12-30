CREATE TABLE partner_logins (
 partner_id TEXT PRIMARY KEY REFERENCES partners(id),
 email TEXT NOT NULL UNIQUE COLLATE NOCASE,
 verifier TEXT,
 generation INTEGER NOT NULL DEFAULT 0,
 changed_at TEXT,
 approval_note TEXT,
 approved_by TEXT
);
CREATE TABLE partner_links (
 digest TEXT PRIMARY KEY,
 partner_id TEXT NOT NULL REFERENCES partner_logins(partner_id),
 generation INTEGER NOT NULL,
 expires INTEGER NOT NULL,
 issued_by TEXT NOT NULL
);
CREATE INDEX partner_links_owner ON partner_links(partner_id);
CREATE TABLE partner_sessions (
 digest TEXT PRIMARY KEY,
 partner_id TEXT NOT NULL REFERENCES partner_logins(partner_id),
 generation INTEGER NOT NULL,
 expires INTEGER NOT NULL
);
CREATE INDEX partner_sessions_owner ON partner_sessions(partner_id);
