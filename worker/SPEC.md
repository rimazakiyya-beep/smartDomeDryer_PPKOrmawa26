# SPEC Worker — terkunci (hasil grill, revisi v6)

Base: `iot-prototype/cloudflare/src/index.ts`, migrasi R2 → D1. Selain yang disebut di sini, perilaku ikut base.

**Revisi v6 (grill 22 Okt 2026):** tanpa auth, 2 relay = 2 exhaust independen, CORS `*`,
ambang alert jadi konstanta. Keamanan (token/Cloudflare Access) disetor belakangan.

## Konfig (`wrangler.jsonc`)
- name: `ngopi-smartdome` (dipertahankan)
- Database D1: `ngopi-smartdome`, binding: `DB`
- R2: DIBUANG (tidak ada binding `DATA` lagi)
- Vars: `DEVICE_DEFAULT = "dome-01"`
- Secret: **TIDAK ADA** (v6 membuka semua endpoint; INGEST_KEY dihapus dari Env, `.dev.vars`, dan .gitignore-scope helper)
- Triggers: `crons = ["0 16 * * *"]` (= 23:00 WIB)
- CORS: `Access-Control-Allow-Origin: *` + `OPTIONS` preflight 204 pada `/api/*`

## Schema (final: 0001 → 0002 → 0003 → 0004)
```sql
CREATE TABLE readings (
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
CREATE INDEX idx_readings_device_ts ON readings(device, ts_server);

CREATE TABLE daily_agg (
  device TEXT NOT NULL,
  date TEXT NOT NULL,
  n INTEGER NOT NULL,
  avg_suhu_dalam REAL, avg_hum_dalam REAL,
  exhaust1_duty REAL, exhaust2_duty REAL,
  PRIMARY KEY (device, date)
);

CREATE TABLE commands (
  device TEXT PRIMARY KEY,
  exhaust1_override TEXT NOT NULL DEFAULT 'auto',
  exhaust2_override TEXT NOT NULL DEFAULT 'auto',
  updated_at INTEGER NOT NULL DEFAULT 0
);
```
Migrasi `0004`: `exhaust_on` → `exhaust1_on` (+ `exhaust2_on` = 0 untuk riwayat lama),
`exhaust_duty` → `exhaust1_duty` (+ `exhaust2_duty` = 0), dan `commands` di-rebuild
dua-kolom-override (`auto_mode`/`temp_max`/`hum_max` dibuang).

## Endpoint (semua terbuka, CORS `*`)
| Method | URL | Catatan |
|---|---|---|
| POST | `/api/ingest` | 2 kolom exhaust (`exhaust1On`, `exhaust2On`) → INSERT → `{ok, ts, command, alerts[]}` piggyback |
| GET | `/api/latest/:device` | 1 baris `ORDER BY ts_server DESC LIMIT 1` |
| GET | `/api/history/:device?date=` | max **100 titik**, `date` format YYYY-MM-DD **WIB** |
| GET | `/api/command/:device` | baca perintah 2 kanal |
| POST | `/api/command/:device` | **mengganti seluruh command** (kirim KEDUA field; yang tak dikirim kembali `auto`) |
| GET | `/api/export/:device?date=` | CSV `ts,suhuDalam,humDalam,hujan,exhaust1On,exhaust2On`, max 1440 baris, `date` WIB |
| GET | `/` atau `/dashboard?device=` | HTML darurat (2 kolom exhaust), dipoll 10s |
| GET | `/api/spec`, `/api/openapi.json`, `/docs` | kontrak + Swagger |

## Command v6
- `{exhaust1Override: auto|on|off, exhaust2Override: auto|on|off, updatedAt}` (flat)
- Device tanpa baris perintah / posted apapun → `auto/auto` (`DEFAULT_CMD`)
- Logika auto dikelola **firmware lokal** (ambang hardcoded di ESP32); server tidak menyimpan ambang

## Validasi ingest (ikut base)
- `deviceId`: string 1–32 char; suhu/hum angka bebas (ekstrem TIDAK ditolak — bahan notify/alert)
- `hujan` boolean opsional, `exhaust1On`/`exhaust2On` boolean wajib; 400 hanya bila format rusak
- Respons ingest: `{ok, ts, command, alerts[]}` — alerts ambang **konstanta** (`ALERT_THRESHOLDS`):
  `suhu_tinggi_turunkan` (suhu ≥ 30), `hum_tinggi` (hum ≥ 70), `hujan`

## Aturan WIB
- `date` harian = tanggal UTC+7: `new Date(ts + 7*3600e3).toISOString().slice(0,10)`
- Berlaku untuk: filter `?date=` di history, penutup hari cron, kolom `date` daily_agg

## Cron `scheduled()` (harian, bukan 5 menit)
1. `devices = SELECT DISTINCT device FROM readings` (+ DEVICE_DEFAULT)
2. Per device: agregat **hari WIB berjalan** → `INSERT .. ON CONFLICT UPDATE daily_agg`
   - `exhaust1_duty = AVG(exhaust1_on)`, `exhaust2_duty = AVG(exhaust2_on)`
3. `DELETE FROM readings WHERE ts_server < (now - 90 hari)`
4. `console.log` ringkas per device (observability)

## Verify sebelum lanjut firmware
- [ ] `tsc --noEmit` lolos
- [ ] `wrangler d1 migrations apply ngopi-smartdome --local` + POST/GET lokal OK (2 exhaust + CORS)
- [ ] `wrangler d1 migrations apply ngopi-smartdome --remote` → cek tabel via `wrangler d1 execute`
- [ ] `wrangler deploy` → smoke test live: ingest tanpa Bearer 200, OPTIONS 204, spec.version = 6
