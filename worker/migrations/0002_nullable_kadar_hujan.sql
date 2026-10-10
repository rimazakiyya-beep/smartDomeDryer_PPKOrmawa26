-- 0002: kadar boleh NULL (sim tanpa sensor moisture) + kolom hujan (raindrop DO).
CREATE TABLE readings_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device TEXT NOT NULL,
  ts_device INTEGER,
  ts_server INTEGER NOT NULL,
  suhu_dalam REAL NOT NULL,
  hum_dalam REAL NOT NULL,
  suhu_luar REAL DEFAULT 0,
  hum_luar REAL DEFAULT 0,
  kadar REAL,
  hujan INTEGER NOT NULL DEFAULT 0,
  exhaust_on INTEGER NOT NULL
);
INSERT INTO readings_new (id, device, ts_device, ts_server, suhu_dalam, hum_dalam, suhu_luar, hum_luar, kadar, exhaust_on)
  SELECT id, device, ts_device, ts_server, suhu_dalam, hum_dalam, suhu_luar, hum_luar, kadar, exhaust_on FROM readings;
DROP TABLE readings;
ALTER TABLE readings_new RENAME TO readings;
CREATE INDEX idx_readings_device_ts ON readings(device, ts_server);
