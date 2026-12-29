-- Additive, no activation or pre-provisioned roles. 0105 remains reserved for photos.
CREATE TABLE partner_invitations (
 partner_id TEXT PRIMARY KEY REFERENCES partners(id),
 created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 expires_at TEXT NOT NULL DEFAULT (datetime('now','+14 days')),
 first_attempt TEXT, last_attempt TEXT, provider_id TEXT,
 sent_at TEXT, verified_subject TEXT UNIQUE, verified_at TEXT,
 approved_at TEXT, approved_by TEXT, contract_evidence TEXT
);
