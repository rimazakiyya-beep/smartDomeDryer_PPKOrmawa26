-- 0003: hapus suhu_luar, hum_luar, kadar (readings) + kolom luar/kadar (daily_agg).
-- Sumber kadar (moisture) dan suhu luar (BMP) dibuang dari hardware.
CREATE TABLE readings_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device TEXT NOT NULL,
  ts_device INTEGER,
  ts_server INTEGER NOT NULL,
  suhu_dalam REAL NOT NULL,
  hum_dalam REAL NOT NULL,
  hujan INTEGER NOT NULL DEFAULT 0,
  exhaust_on INTEGER NOT NULL
);
INSERT INTO readings_new (id, device, ts_device, ts_server, suhu_dalam, hum_dalam, hujan, exhaust_on)
  SELECT id, device, ts_device, ts_server, suhu_dalam, hum_dalam, hujan, exhaust_on FROM readings;
DROP TABLE readings;
ALTER TABLE readings_new RENAME TO readings;
CREATE INDEX idx_readings_device_ts ON readings(device, ts_server);

CREATE TABLE daily_agg_new (
  device TEXT NOT NULL,
  date TEXT NOT NULL,
  n INTEGER NOT NULL,
  avg_suhu_dalam REAL,
  avg_hum_dalam REAL,
  exhaust_duty REAL,
  PRIMARY KEY (device, date)
);
INSERT INTO daily_agg_new (device, date, n, avg_suhu_dalam, avg_hum_dalam, exhaust_duty)
  SELECT device, date, n, avg_suhu_dalam, avg_hum_dalam, exhaust_duty FROM daily_agg;
DROP TABLE daily_agg;
ALTER TABLE daily_agg_new RENAME TO daily_agg;
