-- v7: model kadar air dihitung worker (permintaan frontend CONTRACT-V7-REQUEST.md).
-- readings.kadar_model = snapshot model (kadarSekarang) yang dipercaya worker saat ingest ts ts_server.
-- sesi = riwayat sesi pengeringan (manual / auto-buat). model_state = keadaan model aktif per device.
-- log_events = aktivitas untuk GET /api/log/:device (dedupe transisi + cooldown alert, terpisah dari readings).

ALTER TABLE readings ADD COLUMN kadar_model REAL;

CREATE TABLE sesi (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device TEXT NOT NULL,
  kadar_awal REAL NOT NULL,
  sesi_mulai_ts INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'aktif',          -- aktif | selesai | diganti
  selesai_ts INTEGER,
  initiated_by TEXT NOT NULL DEFAULT 'manual',   -- manual (tombol) | auto (ingest tanpa sesi)
  target_pct REAL NOT NULL DEFAULT 16
);
CREATE INDEX idx_sesi_device_ts ON sesi(device, sesi_mulai_ts);

CREATE TABLE model_state (
  device TEXT PRIMARY KEY,
  sesi_id INTEGER NOT NULL,
  kadar_sekarang REAL NOT NULL,
  ts_model_terakhir INTEGER NOT NULL,            -- ts ingest terakhir (basis Δt berikutnya)
  anchor_ts INTEGER NOT NULL,                    -- basis luruh confidence
  confidence_base REAL NOT NULL DEFAULT 1.0,     -- 1.0 manual/anchor, 0.5 sesi auto
  rendah_sejak_ts INTEGER                        -- mulai kadar <= target (untuk selesai otomatis 48 jam)
);

CREATE TABLE log_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device TEXT NOT NULL,
  ts INTEGER NOT NULL,
  tipe TEXT NOT NULL,                            -- sesi_mulai | sesi_auto | sesi_selesai | sesi_diganti | anchor | gap | exhaust1 | exhaust2 | hujan | suhu_tinggi | hum_tinggi | mode
  teks TEXT NOT NULL
);
CREATE INDEX idx_log_device_ts ON log_events(device, ts);
