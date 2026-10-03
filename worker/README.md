# worker/

Cloudflare Workers + D1 + Cron — pengganti Blynk/ThingSpeak.

## Rencana isi
- `src/index.ts` — base dari `iot-prototype/cloudflare/src/index.ts`
- `wrangler.jsonc` — bindings: D1, vars DEVICE_DEFAULT, MOIST_TARGET, triggers cron
- `migrations/` — `0001_init.sql` (readings, daily_agg, devices)

## Endpoint (draft)
| Method | URL | Fungsi |
|---|---|---|
| POST | /api/ingest | ESP32 kirim reading (Bearer INGEST_KEY), piggyback command |
| GET | /api/latest/:device | reading terakhir + status cron |
| GET | /api/history/:device?date= | histori hari itu |
| GET/POST | /api/command/:device | baca/set mode exhaust |
| GET | /dashboard?device= | dashboard HP sederhana |

## Cron (5 menit)
Rollup avg suhu/hum, prediksi sisa hari, retensi.

## Tunda
- Migrasi R2 → D1
- Detail schema
