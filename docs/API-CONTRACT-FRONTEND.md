# API Contract — Frontend Web Dashboard (handoff)

Base: `https://ngopi-smartdome.oxelmour.workers.dev`
Device: `dome-01` (fixed, tanpa pemilih device)
Auth browser: GET publik tanpa key. POST command WAJIB via server route Pages (`+server.ts`), key di env `INGEST_KEY`.

## 0. GET /api/spec (kontrak mesin-baca)

`fetch('/api/spec')` → `{ ok, spec: { version, base, device, auth, limits, endpoints[], readingFields[], commandFields[] } }`.
Sumber tunggal kebenaran selain kode routing (`worker/src/contract.ts` → `API_SPEC`); dokumen ini mengikutinya. Naikkan `version` tiap perubahan kontrak.

## 1. GET /api/latest/dome-01 (kartu status, poll 10s)

Res:
```json
{ "ok": true,
  "reading": { "deviceId":"dome-01","ts":1728000000000,"suhuDalam":44.2,"humDalam":48.0,"suhuLuar":32.5,"humLuar":65.0,"kadarAir":19.5,"hujan":false,"exhaustOn":true },
  "prediksiSisaHari": 1.8, "target": 16 }
```
UI: suhu, hum, kadar + target <=16%, exhaust ON/OFF, sisa hari, "pembaruan terakhir" dari `ts` WIB. Offline jika `now-ts > 2 menit` → banner + cache terakhir.
Tanpa sensor kadar: `kadarAir: null` → tampil "–", `prediksiSisaHari: null`. `hujan: true` → indikator hujan.

## 2. GET /api/history/dome-01?date=YYYY-MM-DD (chart, max 100)

Res: `{ ok, device, date, count, readings: [...] }`
UI: chart suhu + kadar + garis 16%, tombol hari sebelum/sesudah.

## 3. GET /api/export/dome-01?date= (tombol CSV)

Res: `text/csv`, header `ts,suhuDalam,humDalam,kadarAir,hujan,exhaustOn`, max 1440 baris. Link langsung, tanpa olah. Kadar kosong bila alat tanpa sensor.

## 4. Command AUTO/ON/OFF

* Baca: `GET /api/command/dome-01` → `{ ok, command: { exhaustOverride, autoMode, tempMax, humMax, updatedAt } }`
* Tulis (via +server.ts saja): `POST /api/command/dome-01` body `{"exhaustOverride":"auto|on|off"}` + Bearer server-side.
* Efek ke alat ≤60s (poll firmware 15-60s). Tombol optimis + refresh `latest`.

## Error

`401 unauthorized` (key salah), `400 invalid reading/date`, `404 belum ada data`. Tampilkan banner offline + data cache.

## Dilarang

Endpoint baru, key di bundle browser, multi-device selector.
