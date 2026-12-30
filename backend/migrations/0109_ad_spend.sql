-- Daily spend in CZK minor units, one total per channel and service.
CREATE TABLE ad_spend (
 day TEXT NOT NULL CHECK(day=date(day) AND length(day)=10),
 channel TEXT NOT NULL CHECK(channel IN ('google_ads','sklik')),
 service TEXT NOT NULL CHECK(service IN ('moving','clearance')),
 halere INTEGER NOT NULL CHECK(typeof(halere)='integer' AND halere BETWEEN 0 AND 1000000000),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(day,channel,service)
);
