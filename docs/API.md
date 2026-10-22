# API NGOPI Smart Dome Dryer — Panduan Umum

Dokumen ini menjelaskan jalur data alat → server → HP dengan bahasa sehari-hari.
Versi kontrak: **v6**. Untuk detail teknis ringkas (frontend), lihat `API-CONTRACT-FRONTEND.md`.
Untuk kontrak mesin-baca, buka `GET /api/spec`.

**Alamat server:** `https://ngopi-smartdome.oxelmour.workers.dev`
**Alat:** `dome-01` (satu-satunya alat saat ini)

## Cara kerja dalam 1 paragraf

Alat di kebun (ESP32) mengukur suhu dan kelembapan dalam dome plus status hujan,
lalu **mengirim** data ke server tiap 60 detik. Server **menyimpan** dan **menampilkan**
data lewat HP. Dari HP, petani bisa **memerintah dua exhaust** (kipas) menyala/mati/otomatis,
satu relay = satu exhaust; perintah itu **ditempel gratis** di jawaban tiap kirim data
alat (*piggyback*), jadi ≤60 detik sampai ke alat. Semua endpoint terbuka **tanpa kunci**
(v6 memilih sederhana dulu; keamanan ditambah belakangan).

## Istilah

| Istilah | Arti |
|---|---|
| `suhuDalam` | Suhu dalam dome (°C), dari satu DHT |
| `humDalam` | Kelembapan dalam dome (%), dari DHT yang sama |
| `hujan` | `true` = hujan/gerimis, `false` = kering (dari sensor hujan) |
| `exhaust1On` / `exhaust2On` | `true` = exhaust 1 (relay 1) / exhaust 2 (relay 2) menyala |
| `ts` | Waktu data dicatat server (otomatis, zona WIB) |
| `exhaust1Override` / `exhaust2Override` | Perintah HP tiap exhaust: `auto` (ikut logika firmware), `on` (paksa nyala), `off` (paksa mati) |

## 1. Alat mengirim data — `POST /api/ingest` (tanpa kunci)

- **Siapa:** ESP32, tiap 60 detik.
- **Contoh isi yang dikirim:**
```json
{"deviceId":"dome-01","suhuDalam":38.2,"humDalam":64.0,"hujan":false,"exhaust1On":true,"exhaust2On":false}
```
- **Aturan main:** semua angka diterima dan disimpan (bahan notify/alert) — suhu 120 pun masuk.
  Server hanya menolak bila format rusak (bukan angka/boolean, atau exhaust1On/2On hilang).
- **Jawaban server:** `{ "ok": true, "ts": 1791642751483, "command": {"exhaust1Override":"auto","exhaust2Override":"auto","updatedAt":...}, "alerts": ["suhu_tinggi_turunkan"] }` —
  perintah terbaru 2 kanal + daftar alert ikut ditempel di jawaban supaya alat hemat request (*piggyback*).
  Alert (ambang tetap server, bukan dari HP): `suhu_tinggi_turunkan` (suhu ≥ 30),
  `hum_tinggi` (hum ≥ 70), `hujan`.

## 2. HP melihat kondisi terakhir — `GET /api/latest/dome-01` 🌡️

- **Siapa:** dashboard HP, tiap 10 detik. **Kunci:** tidak perlu (publik).
- **Coba di browser:** `https://ngopi-smartdome.oxelmour.workers.dev/api/latest/dome-01`
- **Jawaban:** `{ "ok": true, "reading": { "deviceId":"dome-01","ts":...,"suhuDalam":39.5,"humDalam":66.0,"hujan":false,"exhaust1On":true,"exhaust2On":false } }`
- **Aturan tampilan:** bila `sekarang − ts > 2 menit`, anggap alat **OFFLINE** (tampilkan banner + data terakhir).

## 3. HP melihat grafik harian — `GET /api/history/dome-01?date=2026-10-10` 📈

- **Siapa:** chart dashboard. **Kunci:** tidak perlu.
- **Aturan:** `date` format `YYYY-MM-DD` zona WIB; maksimal **100 titik** (chart HP tetap ringan).
- **Jawaban:** `{ "ok": true, "device":"dome-01","date":"2026-10-10","count":42,"readings":[...] }`

## 4. HP memerintah 2 exhaust — `GET` / `POST /api/command/dome-01` 🎛️

- **Baca perintah (publik):** `GET /api/command/dome-01` → `{ "ok": true, "command": { "exhaust1Override":"auto","exhaust2Override":"auto","updatedAt":... } }`
- **Kirim perintah (tanpa kunci, boleh langsung dari browser — CORS diaktifkan):**
  `POST /api/command/dome-01` isi `{"exhaust1Override":"on","exhaust2Override":"auto"}`.
  **PENTING:** POST mengganti seluruh perintah — kirim **kedua** field; field yang tidak
  dikirim kembali ke `auto`.
- **Efek ke alat:** ≤60 detik (tiap kirim data alat linkung jawaban berisi perintah terbaru — *piggyback*).

## 5. HP mengunduh arsip — `GET /api/export/dome-01?date=2026-10-10` 📥

- **Kunci:** tidak perlu. Hasil: file CSV (bisa dibuka di Excel/HP), maksimal **1440 baris**.
- **Isi kolom:** `ts,suhuDalam,humDalam,hujan,exhaust1On,exhaust2On` — contoh baris: `1791642751483,39.5,66,0,1,0`.

## 6. Penjelasan interaktif — `GET /docs` 📖

- Buka di browser: `https://ngopi-smartdome.oxelmour.workers.dev/docs` — dokumentasi gaya Swagger:
  tiap endpoint bisa diklik, tiap field data ada penjelasannya, dan bisa dicoba langsung dari
  halaman itu ("Try it out").
- Data mentah spesifikasinya: `GET /api/openapi.json` (untuk program), ringkasannya:
  `GET /api/spec` (untuk di-fetch frontend).

## 7. Dashboard darurat — `GET /dashboard` 🆘

- Halaman sederhana (angka + tabel 2 kolom exhaust + tombol CSV) bila aplikasi web utama sedang mati.
- Coba: `https://ngopi-smartdome.oxelmour.workers.dev/dashboard`

## Bila gagal (kode error)

| Kode | Arti | Penyebab umum |
|---|---|---|
| `200` + `{"ok":true,...}` | Berhasil | — |
| `400` | Format rusak | Bukan angka/boolean; `exhaust1On`/`exhaust2On` hilang |
| `404` | Tidak ada | Alat belum pernah kirim data, atau salah alamat |

(v6 mematikan kunci: tidak ada 401. Sifat tanpa-kunci sengaja — keamanan menyusul.)

## Batasan (gratisan Cloudflare, dikunci)

- Data mentah disimpan **90 hari**, tiap malam jam 23:00 WIB diringkas otomatis
  (duty cycle kedua exhaust ikut diringkas).
- Chart max 100 titik, CSV max 1440 baris per hari.
- Tanpa endpoint baru di luar daftar ini (kontrak dikunci, versi terpantau di `/api/spec`).
