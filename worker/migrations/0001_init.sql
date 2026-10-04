CREATE TABLE readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device TEXT NOT NULL,
  ts_device INTEGER,
  ts_server INTEGER NOT NULL,
  suhu_dalam REAL NOT NULL,
  hum_dalam REAL NOT NULL,
  suhu_luar REAL DEFAULT 0,
  hum_luar REAL DEFAULT 0,
  kadar REAL NOT NULL,
  exhaust_on INTEGER NOT NULL
);
CREATE INDEX idx_readings_device_ts ON readings(device, ts_server);

CREATE TABLE daily_agg (
  device TEXT NOT NULL,
  date TEXT NOT NULL,
  n INTEGER NOT NULL,
  avg_suhu_dalam REAL,
  avg_hum_dalam REAL,
  avg_suhu_luar REAL,
  avg_hum_luar REAL,
  kadar_min REAL,
  kadar_max REAL,
  kadar_last REAL,
  exhaust_duty REAL,
  PRIMARY KEY (device, date)
);

CREATE TABLE commands (
  device TEXT PRIMARY KEY,
  exhaust_override TEXT NOT NULL DEFAULT 'auto',
  auto_mode INTEGER NOT NULL DEFAULT 1,
  temp_max REAL NOT NULL DEFAULT 40,
  hum_max REAL NOT NULL DEFAULT 70,
  updated_at INTEGER NOT NULL
);
