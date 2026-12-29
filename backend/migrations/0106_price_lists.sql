-- Additive, empty on deployment: revision 0 is the existing immutable price list.
CREATE TABLE IF NOT EXISTS price_lists (
  revision INTEGER PRIMARY KEY CHECK(revision > 0),
  config_json TEXT NOT NULL CHECK(json_valid(config_json)),
  actor_subject TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
