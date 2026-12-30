CREATE TABLE partner_profiles (
 partner_id TEXT PRIMARY KEY REFERENCES partners(id),
 profile_json TEXT NOT NULL CHECK(json_valid(profile_json)),
 revision INTEGER NOT NULL DEFAULT 1,
 changed_by TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE partner_offer_mail (
 job_id TEXT NOT NULL REFERENCES partner_jobs(id),
 partner_id TEXT NOT NULL REFERENCES partners(id),
 revision INTEGER NOT NULL,
 sent_at TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(job_id,partner_id,revision)
);
