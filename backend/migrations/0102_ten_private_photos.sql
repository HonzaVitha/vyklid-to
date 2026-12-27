-- Rebuild the private-photo table with a wider ordinal constraint.
-- Must be explicitly reviewed and applied to an isolated D1 after a verified backup.
-- No other table or relationship changes; copy existing rows before replacing the table.
CREATE TABLE inquiry_photos_v2 (
 inquiry_id TEXT NOT NULL REFERENCES inquiries(id) ON DELETE CASCADE,
 ordinal INTEGER NOT NULL CHECK(ordinal BETWEEN 1 AND 10),
 content_b64 TEXT NOT NULL CHECK(length(content_b64) <= 300000),
 PRIMARY KEY(inquiry_id,ordinal)
);
INSERT INTO inquiry_photos_v2(inquiry_id,ordinal,content_b64)
 SELECT inquiry_id,ordinal,content_b64 FROM inquiry_photos;
DROP TABLE inquiry_photos;
ALTER TABLE inquiry_photos_v2 RENAME TO inquiry_photos;
