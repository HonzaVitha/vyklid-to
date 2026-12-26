-- Additive; the default feature flags remain disabled.
CREATE TABLE IF NOT EXISTS inquiry_photos (
 inquiry_id TEXT NOT NULL REFERENCES inquiries(id) ON DELETE CASCADE,
 ordinal INTEGER NOT NULL CHECK(ordinal BETWEEN 1 AND 2),
 content_b64 TEXT NOT NULL CHECK(length(content_b64) <= 300000),
 PRIMARY KEY(inquiry_id,ordinal)
);
CREATE TABLE IF NOT EXISTS daily_metrics (
 day TEXT NOT NULL,
 event TEXT NOT NULL CHECK(event IN ('page_view','estimate_completed','inquiry_start','generate_lead')),
 service TEXT NOT NULL CHECK(service IN ('moving','item','flat','house','cellar','clearance','process','privacy','removal','localities')),
 total INTEGER NOT NULL DEFAULT 0 CHECK(total >= 0),
 PRIMARY KEY(day,event,service)
);
