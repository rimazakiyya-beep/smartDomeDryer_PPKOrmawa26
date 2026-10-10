# SPEC Worker — terkunci (hasil grill)

Base: `iot-prototype/cloudflare/src/index.ts`, migrasi R2 → D1. Selain yang disebut di sini, perilaku ikut base.

## Konfig (`wrangler.jsonc`)
- name: `ngopi-smartdome` (dipertahankan)
- Database D1: `ngopi-smartdome`, binding: `DB` (`database_id` diisi setelah `d1 create`)
- R2: DIBUANG (tidak ada binding `DATA` lagi)
- Vars: `DEVICE_DEFAULT = "dome-01"`
- Secret: `INGEST_KEY` (satu kunci untuk ingest + command-POST)
- Triggers: `crons = ["0 16 * * *"]` (= 23:00 WIB)
- `nodejs_compat` + observability ikut base bila ada

## Schema (`migrations/0001_init.sql`)
```sql
CREATE TABLE readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device TEXT NOT NULL,
  ts_device INTEGER,
  ts_server INTEGER NOT NULL,
  suhu_dalam REAL NOT NULL,
  hum_dalam REAL NOT NULL,
  hujan INTEGER NOT NULL DEFAULT 0,
  exhaust_on INTEGER NOT NULL
);
CREATE INDEX idx_readings_device_ts ON readings(device, ts_server);

CREATE TABLE daily_agg (
  device TEXT NOT NULL,
  date TEXT NOT NULL,
  n INTEGER NOT NULL,
  avg_suhu_dalam REAL, avg_hum_dalam REAL,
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
```

## Endpoint
| Method | URL | Auth | Catatan |
|---|---|---|---|
| POST | `/api/ingest` | Bearer INGEST_KEY | terima semua angka → INSERT → return `{ok, ts, command, alerts[]}` piggyback |
| GET | `/api/latest/:device` | publik | 1 baris `ORDER BY ts_server DESC LIMIT 1` |
| GET | `/api/history/:device?date=` | publik | max **100 titik**, `date` format YYYY-MM-DD **WIB** |
| GET | `/api/command/:device` | publik | baca perintah |
| POST | `/api/command/:device` | Bearer INGEST_KEY | tulis perintah (sama key dengan ingest) |
| GET | `/api/export/:device?date=` | publik | CSV `ts,suhuDalam,humDalam,hujan,exhaustOn`, max 1440 baris, `date` WIB |
| GET | `/` atau `/dashboard?device=` | publik | HTML darurat dipertahankan, update teks "Workers + D1" |

## Validasi ingest (ikut base)
- `deviceId`: string 1–32 char; suhu/hum angka bebas (ekstrem TIDAK ditolak — bahan notify/alert)
- `hujan` boolean opsional, `exhaustOn` boolean; 400 hanya bila format rusak; tanpa key → 401
- Respons ingest: `{ok, ts, command, alerts[]}` — alerts: `suhu_tinggi_turunkan` (suhu ≥ tempMax),
  `hum_tinggi` (hum ≥ humMax), `hujan`; ambang ikut perintah device (default tempMax 30, humMax 70)
- Migrasi: `0002` (kadar nullable + hujan), `0003` (hapus suhu_luar/hum_luar/kadar + kolom luar/kadar daily_agg)

## Aturan WIB
- `date` harian = tanggal UTC+7: `new Date(ts + 7*3600e3).toISOString().slice(0,10)`
- Berlaku untuk: filter `?date=` di history, penutup hari cron, kolom `date` daily_agg

## Cron `scheduled()` (harian, bukan 5 menit)
1. `devices = SELECT DISTINCT device FROM readings` (+ DEVICE_DEFAULT)
2. Per device: agregat **hari WIB berjalan** → `INSERT OR REPLACE INTO daily_agg`
   - `exhaust_duty = AVG(exhaust_on)` (0/1 → fraksi waktu ON)
3. `DELETE FROM readings WHERE ts_server < (now - 90 hari)`
4. `console.log` ringkas per device (observability)

## Verify sebelum lanjut firmware
- [ ] `tsc --noEmit` lolos
- [ ] `wrangler d1 migrations apply ngopi-smartdome --local` + POST/GET lokal OK
- [ ] `wrangler deploy` → catat URL worker
