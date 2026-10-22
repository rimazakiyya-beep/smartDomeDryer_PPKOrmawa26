-- 0004: dua exhaust independen (2 relay, 1 relay = 1 exhaust).
-- readings: exhaust_on -> exhaust1_on (+ exhaust2_on baru, riwayat lama = exhaust1).
-- daily_agg: exhaust_duty -> exhaust1_duty (+ exhaust2_duty baru).
-- commands: rebuild format v6 (dua override, ambang auto/temp/hum dibuang —
--   ambang alert sekarang konstanta di worker, logika auto di firmware).
CREATE TABLE readings_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device TEXT NOT NULL,
  ts_device INTEGER,
  ts_server INTEGER NOT NULL,
  suhu_dalam REAL NOT NULL,
  hum_dalam REAL NOT NULL,
  hujan INTEGER NOT NULL DEFAULT 0,
  exhaust1_on INTEGER NOT NULL,
  exhaust2_on INTEGER NOT NULL
);
INSERT INTO readings_new (id, device, ts_device, ts_server, suhu_dalam, hum_dalam, hujan, exhaust1_on, exhaust2_on)
  SELECT id, device, ts_device, ts_server, suhu_dalam, hum_dalam, hujan, exhaust_on, 0 FROM readings;
DROP TABLE readings;
ALTER TABLE readings_new RENAME TO readings;
CREATE INDEX idx_readings_device_ts ON readings(device, ts_server);

CREATE TABLE daily_agg_new (
  device TEXT NOT NULL,
  date TEXT NOT NULL,
  n INTEGER NOT NULL,
  avg_suhu_dalam REAL,
  avg_hum_dalam REAL,
  exhaust1_duty REAL,
  exhaust2_duty REAL,
  PRIMARY KEY (device, date)
);
INSERT INTO daily_agg_new (device, date, n, avg_suhu_dalam, avg_hum_dalam, exhaust1_duty, exhaust2_duty)
  SELECT device, date, n, avg_suhu_dalam, avg_hum_dalam, exhaust_duty, 0 FROM daily_agg;
DROP TABLE daily_agg;
ALTER TABLE daily_agg_new RENAME TO daily_agg;

CREATE TABLE commands_new (
  device TEXT PRIMARY KEY,
  exhaust1_override TEXT NOT NULL DEFAULT 'auto',
  exhaust2_override TEXT NOT NULL DEFAULT 'auto',
  updated_at INTEGER NOT NULL DEFAULT 0
);
INSERT INTO commands_new (device, exhaust1_override, exhaust2_override, updated_at)
  SELECT device, exhaust_override, 'auto', updated_at FROM commands;
DROP TABLE commands;
ALTER TABLE commands_new RENAME TO commands;
