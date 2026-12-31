-- The only table of the database. "run" is the checked run as JSON, "key" is the random code of the sender.
CREATE TABLE IF NOT EXISTS runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,
  day TEXT NOT NULL,
  run TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS runs_by_day ON runs (day);
