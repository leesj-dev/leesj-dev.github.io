CREATE TABLE views (
  id TEXT PRIMARY KEY,
  count INTEGER NOT NULL
) WITHOUT ROWID;

-- Google Analytics의 페이지별 조회수 (2022-07-01 ~ 2026-12-22)
INSERT INTO views (id, count) VALUES
  ('hwp-custom-equation', 3633),
  ('iphone-mirroring', 3391),
  ('android-automation', 2022),
  ('ios-tracking', 573),
  ('subway-live-2', 227),
  ('subway-live-3', 265),
  ('zoom-fake', 141),
  ('essay-1', 70),
  ('music', 331),
  ('pasat-q1', 220),
  ('pasat-q2', 368),
  ('pasat-q3', 157),
  ('pasat-q4', 223),
  ('pasat-q5', 129),
  ('pasat-q6', 131),
  ('pasat-q7', 134);
