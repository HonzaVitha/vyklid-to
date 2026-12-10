CREATE TABLE inquiries (
id TEXT PRIMARY KEY, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
request_key TEXT NOT NULL UNIQUE, service TEXT NOT NULL, postcode TEXT NOT NULL,
scope_json TEXT NOT NULL, estimate_min_czk INTEGER NOT NULL, estimate_max_czk INTEGER NOT NULL,
pricing_version TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT,
timing TEXT NOT NULL, preferred_date TEXT, note TEXT, status TEXT NOT NULL DEFAULT 'new',
attribution_json TEXT, marketing_consent INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_inquiries_created ON inquiries(created_at);
