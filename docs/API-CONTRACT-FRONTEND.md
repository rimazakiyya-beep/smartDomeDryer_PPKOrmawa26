# API Contract — Frontend Web Dashboard (handoff)

Base: `https://ngopi-smartdome.oxelmour.workers.dev`
Device: `dome-01` (fixed, tanpa pemilih device)
Auth browser: GET publik tanpa key. POST command WAJIB via server route Pages (`+server.ts`), key di env `INGEST_KEY`.
Kontrak versi: **v5** (`GET /api/spec` → `spec.version`). Data ekstrem diterima semua (bahan alert);
respons ingest membawa `alerts[]`: `suhu_tinggi_turunkan | hum_tinggi | hujan` (ambang default 30/70).

## 0. GET /api/spec (kontrak mesin-baca)

`fetch('/api/spec')` → `{ ok, spec: { version, base, device, auth, limits, endpoints[], readingFields[], commandFields[] } }`.
Sumber tunggal kebenaran selain kode routing (`worker/src/contract.ts` → `API_SPEC`); dokumen ini mengikutinya. Naikkan `version` tiap perubahan kontrak.
Versi lengkap gaya Swagger (ada penjelasan tiap field + bisa coba langsung): `GET /docs`, mentahnya `GET /api/openapi.json`.

## 1. GET /api/latest/dome-01 (kartu status, poll 10s)

Res:
```json
{ "ok": true,
  "reading": { "deviceId":"dome-01","ts":1728000000000,"suhuDalam":44.2,"humDalam":48.0,"hujan":false,"exhaustOn":true }
}
```
UI: suhu dalam, hum dalam, hujan YA/tidak, exhaust ON/OFF, "pembaruan terakhir" dari `ts` WIB. Offline jika `now-ts > 2 menit` → banner + cache terakhir.

## 2. GET /api/history/dome-01?date=YYYY-MM-DD (chart, max 100)

Res: `{ ok, device, date, count, readings: [...] }`
UI: chart suhu + flag hujan, tombol hari sebelum/sesudah.

## 3. GET /api/export/dome-01?date= (tombol CSV)

Res: `text/csv`, header `ts,suhuDalam,humDalam,hujan,exhaustOn`, max 1440 baris. Link langsung, tanpa olah.

## 4. Command AUTO/ON/OFF

* Baca: `GET /api/command/dome-01` → `{ ok, command: { exhaustOverride, autoMode, tempMax, humMax, updatedAt } }`
* Tulis (via +server.ts saja): `POST /api/command/dome-01` body `{"exhaustOverride":"auto|on|off"}` + Bearer server-side.
* Efek ke alat ≤60s (poll firmware 15-60s). Tombol optimis + refresh `latest`.

## Error

`401 unauthorized` (key salah), `400 invalid reading/date`, `404 belum ada data`. Tampilkan banner offline + data cache.

## Dilarang

Endpoint baru, key di bundle browser, multi-device selector.
