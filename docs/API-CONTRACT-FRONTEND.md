# API Contract — Frontend Web Dashboard (handoff)

Base: `https://ngopi-smartdome.oxelmour.workers.dev`
Device: `dome-01` (fixed, tanpa pemilih device)
Kontrak versi: **v6** (`GET /api/spec` → `spec.version`). **Tanpa auth + CORS `*`: browser
boleh GET *dan* POST langsung ke worker** (tidak perlu server route Pages lagi).
Data ekstrem diterima semua (bahan alert); respons ingest membawa `alerts[]`:
`suhu_tinggi_turunkan | hum_tinggi | hujan` (ambang tetap 30/70, konstanta worker).

## 0. GET /api/spec (kontrak mesin-baca)

`fetch('/api/spec')` → `{ ok, spec: { version, base, device, auth, cors, limits, endpoints[], readingFields[], commandFields[] } }`.
Sumber tunggal kebenaran selain kode routing (`worker/src/contract.ts` → `API_SPEC`); dokumen ini mengikutinya. Naikkan `version` tiap perubahan kontrak.
Versi lengkap gaya Swagger (ada penjelasan tiap field + bisa coba langsung): `GET /docs`, mentahnya `GET /api/openapi.json`.

## 1. GET /api/latest/dome-01 (kartu status, poll 10s)

Res:
```json
{ "ok": true,
  "reading": { "deviceId":"dome-01","ts":1728000000000,"suhuDalam":44.2,"humDalam":48.0,"hujan":false,"exhaust1On":true,"exhaust2On":false }
}
```
UI: suhu dalam, hum dalam, hujan YA/tidak, exhaust 1 + exhaust 2 ON/OFF, "pembaruan terakhir" dari `ts` WIB. Offline jika `now-ts > 2 menit` → banner + cache terakhir.

## 2. GET /api/history/dome-01?date=YYYY-MM-DD (chart, max 100)

Res: `{ ok, device, date, count, readings: [...] }`
UI: chart suhu + flag hujan, tombol hari sebelum/sesudah.

## 3. GET /api/export/dome-01?date= (tombol CSV)

Res: `text/csv`, header `ts,suhuDalam,humDalam,hujan,exhaust1On,exhaust2On`, max 1440 baris. Link langsung, tanpa olah.

## 4. Command 2 exhaust (AUTO/ON/OFF per kanal)

* Baca: `GET /api/command/dome-01` → `{ ok, command: { exhaust1Override, exhaust2Override, updatedAt } }`
* Tulis (langsung dari browser, boleh): `POST /api/command/dome-01` body `{"exhaust1Override":"auto|on|off","exhaust2Override":"auto|on|off"}`
* **WAJIB kirim KEDUA field** — POST mengganti seluruh command; field yang hilang kembali `auto`.
* Efek ke alat ≤60s (piggyback pada ingest). Tombol optimis + refresh `latest`.

## Error

`400 invalid reading/date` (format rusak), `404 belum ada data`. Tampilkan banner offline + data cache.
Tidak ada 401 di v6 (endpoint terbuka oleh desain).

## Dilarang

Endpoint baru, pemilih device baru (device tetap `dome-01`).
