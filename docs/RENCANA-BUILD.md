# Rencana Build NGOPI — Detail Per Layer

> T0 (prefactor, issue #1): `smart-dome/cron-worker` dinyatakan arsip (src kosong,
> config KV/Telegram out-of-scope). Satu-satunya base worker =
> `iot-prototype/cloudflare/src/index.ts`, dimigrasi R2 → D1 di `project/worker/`.

Urutan build: **Worker + D1 dulu → Firmware → Cron → Frontend.**
Alasan: kontrak API ditentukan dulu, sisanya tinggal menyesuaikan.

---

## Layer 1 — Backend (Cloudflare Workers + D1) — DIBUAT PERTAMA

**Tujuan:** satu pintu data. ESP32 POST ke sini, HP baca dari sini.

**File:**
- `project/worker/src/index.ts` (base: `iot-prototype/cloudflare/src/index.ts`, migrasi R2→D1)
- `project/worker/wrangler.jsonc` (binding D1, vars, triggers)
- `project/worker/migrations/0001_init.sql`

**Schema D1 (keputusan grill):**
```sql
CREATE TABLE readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device TEXT NOT NULL,
  ts_device INTEGER,          -- waktu ukur dari ESP32 (bisa ngaco/offline)
  ts_server INTEGER NOT NULL, -- waktu terima server (sumber kebenaran laporan)
  suhu_dalam REAL NOT NULL,
  hum_dalam REAL NOT NULL,
  suhu_luar REAL DEFAULT 0,
  hum_luar REAL DEFAULT 0,
  kadar REAL NOT NULL,
  exhaust_on INTEGER NOT NULL  -- 0/1
);
CREATE INDEX idx_readings_device_ts ON readings(device, ts_server);

CREATE TABLE daily_agg (
  device TEXT NOT NULL,
  date TEXT NOT NULL,          -- YYYY-MM-DD
  n INTEGER NOT NULL,
  avg_suhu_dalam REAL, avg_hum_dalam REAL,
  avg_suhu_luar REAL, avg_hum_luar REAL,
  kadar_min REAL, kadar_max REAL, kadar_last REAL,
  exhaust_duty REAL,           -- fraksi waktu ON (0..1)
  PRIMARY KEY (device, date)
);

CREATE TABLE commands (
  device TEXT PRIMARY KEY,
  exhaust_override TEXT NOT NULL DEFAULT 'auto', -- auto|on|off
  auto_mode INTEGER NOT NULL DEFAULT 1,
  temp_max REAL NOT NULL DEFAULT 40,
  hum_max REAL NOT NULL DEFAULT 70,
  updated_at INTEGER NOT NULL
);
```

**Endpoint (tetap seperti base R2, ganti storage):**
| Method | URL | Auth | Kerja |
|---|---|---|---|
| POST | `/api/ingest` | Bearer INGEST_KEY | validasi → INSERT readings → return `{ok, ts, command}` (piggyback) |
| GET | `/api/latest/:device` | — | `ORDER BY ts_server DESC LIMIT 1` + status/prediksi |
| GET | `/api/history/:device?date=` | — | max 100 titik hari itu |
| GET/POST | `/api/command/:device` | POST perlu key | baca/tulis tabel commands |
| GET | `/dashboard?device=` | — | HTML ringan darurat |

**Validasi ingest (warisan base):** suhu −20..100, hum 0..100, kadar 0..60, exhaust boolean.

**Setup Cloudflare:**
1. `npx wrangler d1 create ngopi` → catat `database_id` ke `wrangler.jsonc`
2. `npx wrangler d1 migrations apply ngopi --local` (test) lalu `--remote`
3. `npx wrangler secret put INGEST_KEY`
4. `npx wrangler deploy` → catat URL worker

**Kriteria selesai:** `curl POST /api/ingest` → 200 + command; `GET /api/latest/dome-01` → data tadi.

---

## Layer 2 — IoT / Firmware (ESP32) — DIBUAT KEDUA

**Tujuan:** baca sensor, kontrol exhaust mandiri (tanpa internet tetap jalan), kirim ke Worker kalau ada internet.

**File:** `project/firmware/sketch.ino` (base: `smart-dome/firmware/sketch.ino`)

**Yang TIDAK berubah (sudah benar):**
- Pin: DHT22 D15, soil-moisture VP/36, exhaust relay D25/D26
- Loop 2 detik: baca → AUTO (suhu>40 ATAU hum>70 ATAU kadar>16 → ON)
- SoftAP `SmartDome-AP` (192.168.4.1) + web lokal `/`, `/api`, `/exhaust?mode=`

**Yang ditambah/diubah:**
1. **Kirim ke cloud tiap 60 detik** (bukan tiap loop): `HTTPClient POST {WORKER_URL}/api/ingest`, header `Authorization: Bearer {INGEST_KEY}`, body JSON:
   ```json
   {"deviceId":"dome-01","suhuDalam":38.2,"humDalam":64.0,"suhuLuar":31.5,"humLuar":78.0,"kadarAir":22.4,"exhaustOn":true}
   ```
2. **Sertakan `ts_device`** = `time()` bila NTP sync, else 0/millis — server tetap pakai `ts_server`.
3. **Terapkan command piggyback:** response ingest berisi `command` → update `temp_max/hum_max/override` lokal.
4. **Poll command tiap 5 menit** (`GET /api/command/dome-01`) sebagai cadangan bila POST gagal lama.
5. **WiFi STA + AP bersamaan:** `WIFI_AP_STA` — AP lokal selalu hidup, STA coba konek ke WiFi desa bila ada.
6. **INGEST_KEY & WORKER_URL** sebagai `#define` di atas file (gampang ganti).

**Kalibrasi wajib di lapangan:** mapping ADC soil-moisture → % kadar air (sensor mentah 0–4095 tidak sama dengan %); threshold 40/70/16 hanya demo.

**Kriteria selesai:** di Wokwi/serial: POST 200 tiap 60 dtk; cabut internet → exhaust AUTO lokal tetap jalan; web AP tetap bisa dibuka.

---

## Layer 3 — Cron — DIBUAT KETIGA (bagian dari worker)

**Tujuan:** rekap harian permanen + bersih-bersih, bukan data realtime.

**Keputusan grill:** cron harian 23:00 + hapus mentah >90 hari. Cron 5 menit DIHAPUS (prediksi dihitung on-the-fly di `GET /api/latest`).

**Trigger:** `wrangler.jsonc` → `"triggers": { "crons": ["0 23 * * *"] }`

**Kerja `scheduled()`:**
1. Untuk tiap device (dari `SELECT DISTINCT device FROM readings`):
   - Hitung agregat hari ini → `INSERT OR REPLACE INTO daily_agg ...`
   - Prediksi sisa hari = `(kadar_last − 16) × 0.5` (0 bila sudah ≤16)
2. `DELETE FROM readings WHERE ts_server < (now − 90 hari)`
3. Log ringkas ke console (observability dashboard CF)

**Kriteria selesai:** `wrangler dev --test-scheduled` → tabel daily_agg terisi 1 baris; readings lama terhapus.

---

## Layer 4 — Frontend (Svelte + Tailwind + Chart.js → Pages) — DIBUAT TERAKHIR

**Tujuan:** dashboard publik yang dibaca petani & tim dari HP.

**File (baru, belum ada base):**
- `project/web/` — Svelte (Vite atau SvelteKit + adapter-cloudflare)
- Deploy: Cloudflare Pages, root dir `project/web`

**Layar & komponen:**
1. **Kartu status:** suhu dalam, hum dalam, kadar air + progress ke target ≤16%, exhaust ON/OFF (kipas animasi CSS), prediksi sisa hari
2. **Chart live:** garis suhu dalam/luar + garis target putus-putus 40 °C; garis kadar air + garis target 16%; polling `GET /api/latest` tiap 10 detik, history harian dari `/api/history`
3. **Kontrol:** tombol AUTO/ON/OFF → `POST /api/command/:device` (perlu API key — simpan di env Pages, bukan di kode)
4. **Tabel log + tombol export CSV** (format Lampiran 14: ts, suhu, hum, kadar, exhaust)

**Kriteria selesai:** buka URL Pages → angka sama dengan `/api/latest`; tombol AUTO/ON/OFF mengubah perilaku exhaust di firmware ≤5 menit berikutnya.

---

## Peta file → repo

```
project/
  README.md            (ada)
  firmware/README.md   (ada) → tambah sketch.ino, wokwi/
  worker/README.md     (ada) → tambah src/, wrangler.jsonc, migrations/, package.json, tsconfig.json
  web/README.md        (ada) → tambah aplikasi Svelte
  docs/README.md       (ada) → salin L1–L11 + .drawio dari ../docs
  .github/workflows/deploy.yml → deploy worker + pages via wrangler (butuh CLOUDFLARE_API_TOKEN)
```

## Status keputusan (hasil grill, dikunci)- [x] D1 (bukan R2/KV); tabel readings + daily_agg + commands
- [x] `ts_device` + `ts_server`, laporan pakai `ts_server`
- [x] 1 tabel readings (tanpa tabel latest; latest = query LIMIT 1)
- [x] Retensi mentah 90 hari, hapus via cron harian (tanpa arsip R2)
- [x] Cron harian 23:00; cron 5 menit dihapus
- [ ] Interval kirim firmware (usulan 60 dtk)
- [ ] Polling dashboard (usulan 10 dtk)
