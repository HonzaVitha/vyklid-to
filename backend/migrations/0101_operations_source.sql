-- Additive, no customer data exported or rewritten.
CREATE TABLE IF NOT EXISTS inquiry_review_events (
 id TEXT PRIMARY KEY,
 inquiry_id TEXT NOT NULL REFERENCES inquiries(id),
 actor_subject TEXT NOT NULL,
 decision TEXT NOT NULL CHECK(decision IN ('clear','rejected')),
 evidence TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS daily_source_metrics (
 day TEXT NOT NULL,
 event TEXT NOT NULL CHECK(event IN ('page_view','estimate_completed','inquiry_start','generate_lead')),
 service TEXT NOT NULL CHECK(service IN ('moving','item','flat','house','cellar','clearance','process','privacy','removal','localities')),
 source TEXT NOT NULL CHECK(source IN ('direct','google','seznam','bing','ai','advitha','magazine','social','paid','other')),
 total INTEGER NOT NULL DEFAULT 0 CHECK(total>=0),
 PRIMARY KEY(day,event,service,source)
);
