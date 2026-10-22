# worker/

Cloudflare Workers + D1 + Cron — pengganti Blynk/ThingSpeak. Kontrak **v6**: tanpa auth,
2 relay = 2 exhaust independen, CORS `*`. Sumber kebenaran: `SPEC.md` + `src/contract.ts`
(served via `GET /api/spec`).

## Isi
- `src/` — index.ts (routing + CORS + cron + dashboard HTML), db.ts (D1), validate.ts, contract.ts, openapi.ts
- `migrations/` — 0001 … 0004 (final: `readings` 2 kolom exhaust, `daily_agg` duty ×2, `commands` dua override)
- `send_command.py` — helper tes cepat (tanpa auth): `python send_command.py on auto` → exhaust1=on, exhaust2=auto

## Endpoint
| Method | URL | Fungsi |
|---|---|---|
| POST | /api/ingest | ESP32 kirim reading (tanpa auth), piggyback command + alerts[] |
| GET | /api/latest/:device | reading terakhir |
| GET | /api/history/:device?date= | histori hari WIB (max 100) |
| GET/POST | /api/command/:device | baca/set perintah 2 exhaust (POST mengganti seluruh command, kirim KEDUA field) |
| GET | /api/export/:device?date= | CSV harian (max 1440) |
| GET | /api/spec · /api/openapi.json · /docs | kontrak + Swagger |
| GET | /dashboard?device= | dashboard darurat |

## Cron
`0 16 * * *` (= 23:00 WIB): agregat hari WIB berjalan ke `daily_agg` (duty kedua exhaust) + retensi mentah >90 hari.

## Jalankan
- `npm run dev` — dev server lokal (db lokal di `.wrangler/`)
- `npm run typecheck` — harus lolos
- `npx wrangler d1 migrations apply ngopi-smartdome --local` — migrasi lokal
- deploy + `--remote` migration: lihat "Verify" di `SPEC.md`
