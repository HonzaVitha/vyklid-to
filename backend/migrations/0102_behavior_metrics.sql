-- Additive, independent of legacy v2 aggregates. No personal identifiers or free text.
CREATE TABLE IF NOT EXISTS daily_behavior_metrics (
 day TEXT NOT NULL,
 event TEXT NOT NULL CHECK(event IN ('page_view','service_click','estimate_start','estimate_completed','inquiry_start','submit_attempt','validation_error','submit_error','generate_lead','scroll_50','scroll_90','engaged_30')),
 service TEXT NOT NULL CHECK(service IN ('hub','moving','clearance','process','privacy','localities')),
 source TEXT NOT NULL CHECK(source IN ('direct','google','seznam','bing','ai','advitha','magazine','social','paid','other')),
 region TEXT NOT NULL CHECK(region IN ('prague','south_bohemia','other','unknown')),
 screen TEXT NOT NULL CHECK(screen IN ('narrow','wide','unknown')),
 mode TEXT NOT NULL CHECK(mode IN ('live','qa')),
 total INTEGER NOT NULL DEFAULT 0 CHECK(total>=0),
 PRIMARY KEY(day,event,service,source,region,screen,mode)
);
CREATE TABLE IF NOT EXISTS weekly_behavior_reports (
 week_end TEXT PRIMARY KEY,
 report_json TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
