# SPEC Worker — terkunci (hasil grill, revisi v6)

Base: `iot-prototype/cloudflare/src/index.ts`, migrasi R2 → D1. Selain yang disebut di sini, perilaku ikut base.

**Revisi v6 (grill 22 Okt 2026):** tanpa auth, 2 relay = 2 exhaust independen, CORS `*`,
ambang alert jadi konstanta. Keamanan (token/Cloudflare Access) disetor belakangan.

**Revisi v7 (1 Nov 2026, permintaan frontend `OrmawaBerdampak/CONTRACT-V7-REQUEST.md`, keputusan tim dikunci):**
model kadar air dihitung **worker per sesi** (bukan firmware/UI): tabel `sesi` + `model_state` + `log_events`
dan kolom `readings.kadar_model` (bursement 0005). Ingest firmware TIDAK berubah bentuk.
`GET /api/latest` membawa `model{}`; `GET /api/history` membawa `model[]` sparse;
`POST /api/sesi` + `POST /api/sesi/anchor` (baru); `GET /api/log/:device` (baru);
CSV + kolom `kadar_model`; `version` = 7. Detail aturan lihat bagian "Model kadar air v7".

## Konfig (`wrangler.jsonc`)
- name: `ngopi-smartdome` (dipertahankan)
- Database D1: `ngopi-smartdome`, binding: `DB`
- R2: DIBUANG (tidak ada binding `DATA` lagi)
- Vars: `DEVICE_DEFAULT = "dome-01"`
- Secret: **TIDAK ADA** (v6 membuka semua endpoint; INGEST_KEY dihapus dari Env, `.dev.vars`, dan .gitignore-scope helper)
- Triggers: `crons = ["0 16 * * *"]` (= 23:00 WIB)
- CORS: `Access-Control-Allow-Origin: *` + `OPTIONS` preflight 204 pada `/api/*`

## Schema (final: 0001 → 0002 → 0003 → 0004 → 0005)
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

Migrasi `0005` (v7): `readings.kadar_model REAL` (snapshot model saat ingest),
plus tabel:
```sql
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
CREATE TABLE model_state (
  device TEXT PRIMARY KEY,
  sesi_id INTEGER NOT NULL,
  kadar_sekarang REAL NOT NULL,
  ts_model_terakhir INTEGER NOT NULL,
  anchor_ts INTEGER NOT NULL,
  confidence_base REAL NOT NULL DEFAULT 1.0,
  rendah_sejak_ts INTEGER
);
CREATE TABLE log_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device TEXT NOT NULL,
  ts INTEGER NOT NULL,
  tipe TEXT NOT NULL,
  teks TEXT NOT NULL
);
```
(keduanya + index `idx_sesi_device_ts`, `idx_log_device_ts` seperti di file migrasi).

## Endpoint (semua terbuka, CORS `*`)
| Method | URL | Catatan |
|---|---|---|
| POST | `/api/ingest` | 2 kolom exhaust (`exhaust1On`, `exhaust2On`) → INSERT (+ snapshot `kadar_model`) → `{ok, ts, command, alerts[]}` piggyback; SISI worker: sesi auto-buat + langkah model + log transisi |
| GET | `/api/latest/:device` | 1 baris `ORDER BY ts_server DESC LIMIT 1` + `model {kadarSekarang, confidence, estimasiSelesaiTs}` (null bila tak ada sesi) |
| GET | `/api/history/:device?date=` | max **100 titik** + `model[]` sparse `{ts, kadarSekarang}`, `date` format YYYY-MM-DD **WIB** |
| GET | `/api/log/:device?date=` | **v7** log aktivitas {ts, tipe, teks}, max 200, terbaru dulu, `date` WIB |
| GET | `/api/command/:device` | baca perintah 2 kanal |
| POST | `/api/command/:device` | **mengganti seluruh command** (kirim KEDUA field; yang tak dikirim kembali `auto`); perubahan override tercatat di log_events |
| POST | `/api/sesi` | **v7** mulai sesi manual `{kadarAwal? default 65}` → sesi lama aktif `diganti` → `{ok, sesi, model}` |
| POST | `/api/sesi/anchor` | **v7** `{kadarTerukur}` → reset `kadarSekarang` + confidence 100% → `{ok, model}`; 404 tanpa sesi aktif |
| GET | `/api/export/:device?date=` | CSV `ts,suhuDalam,humDalam,hujan,exhaust1On,exhaust2On,kadar_model`, max 1440 baris, `date` WIB |
| GET | `/` atau `/dashboard?device=` | HTML darurat (2 kolom exhaust + kadar model), dipoll 10s |
| GET | `/api/spec`, `/api/openapi.json`, `/docs` | kontrak + Swagger |
| GET | `/iot` (alias `/docs/iot`, `/iot.html`) | halaman statis panduan konsumsi API untuk tim IoT (bukan endpoint data; tidak memengaruhi versi kontrak) |

## Command v6
- `{exhaust1Override: auto|on|off, exhaust2Override: auto|on|off, updatedAt}` (flat)
- Device tanpa baris perintah / posted apapun → `auto/auto` (`DEFAULT_CMD`)
- Logika auto dikelola **firmware lokal** (ambang hardcoded di ESP32); server tidak menyimpan ambang

## Model kadar air v7 (`model.ts` + `sesi.ts`, konstanta `MODEL` di `contract.ts`)
Tiap ingest ( satu langkah eksak, Δt real di-*cap* 1 jam ):
```
Δt   = min((ts − tsModelTerakhir)/3600, 1)      // jam; gap > 1 jam → Δt = 1 + 1 log 'gap'
M_eq = clamp(8 + 0.15 × (humDalam − 30), 8, 20)
k    = k25 × 2^((suhuDalam − 25) / 12)          // k25 = 0.008 /jam (kalibrasi uji riil menyusul)
kadarSekarang = M_eq + (kadarSekarang − M_eq) × exp(−k × Δt)
```
- **Sesi**: ingest tanpa sesi aktif → **auto-buat** (`kadarAwal` 65, `base` 0.5, 1 log `sesi_mulai`).
  `POST /api/sesi` manual (`base` 1.0) menandai sesi lama `diganti`.
  Sesi `selesai` otomatis bila `kadarSekarang ≤ 16` **bertahan 48 jam** (track `rendah_sejak_ts`).
- **confidence** = `base × (1 − min(1, (now − anchorTs)/7×24 jam))`; anchor manual (`POST /api/sesi/anchor`)
  reset `kadarSekarang` = angka ukur, `anchorTs` = now, kembali `base` 1.0.
- **estimasiSelesaiTs** = proyeksi tembus 16% pakai **rata-rata kondisi 24 jam terakhir**
  (`AVG(suhu_dalam)/AVG(hum_dalam)`); `null` bila `M_eq ≥ 16` (RH terlalu tinggi).
- **Snapshot**: `readings.kadar_model` disimpan saat ingest → `model[]` history sparse
  (pasangan `{ts, kadarSekarang}`, hanya yang dalam sesi; sisa null/absen).
- **Log aktivitas** (`log_events`): sesi mulai/diganti/selesai, anchor, gap, exhaust menyala/mati,
  hujan mulai/berhenti, alert suhu/RH — dedupe **transisi** + cooldown 5 menit per `tipe`;
  perubahan perintah mode juga tercatat. Retensi ikut cron 90 hari.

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
3. `DELETE FROM readings WHERE ts_server < (now - 90 hari)` + `DELETE FROM log_events WHERE ts < (now - 90 hari)`
4. `console.log` ringkas per device (observability)

## Verify sebelum lanjut firmware
- [ ] `tsc --noEmit` lolos
- [ ] `wrangler d1 migrations apply ngopi-smartdome --local` + POST/GET lokal OK (2 exhaust + CORS)
- [ ] `wrangler d1 migrations apply ngopi-smartdome --remote` → cek tabel via `wrangler d1 execute`
- [ ] `wrangler deploy` → smoke test live: ingest tanpa Bearer 200, OPTIONS 204, spec.version = 7
