# NGOPI — Project Monorepo

> Detail tiap layer dibahas nanti; file ini indeks + keputusan final.

## Struktur
```
project/
  firmware/   ESP32 Arduino (sketch.ino, diagram Wokwi)
  worker/     Cloudflare Workers + D1 + Cron Triggers
  web/        Svelte + Tailwind + Chart.js → Cloudflare Pages
  docs/       Dokumentasi, diagram (.drawio), laporan
```

## Stack final (lihat docs/RANCANGAN-STACK.md)
- Firmware: ESP32 Arduino, SoftAP `SmartDome-AP` + WebServer lokal + POST ke Worker
- Worker: POST /api/ingest, GET /api/latest, /api/history, /api/command, Cron 5 menit
- DB: D1 (migrasi dari base R2), fallback arsip: none dulu
- Web: SvelteKit/Vite + Tailwind + Chart.js, deploy Pages
- Auth: API key `Authorization: Bearer` untuk ingest & command

## Deploy monorepo (Cloudflare)
- Opsi A: Git integration — root dir `project/worker` & `project/web` di dashboard CF
- Opsi B: GitHub Actions — lihat `.github/workflows/deploy.yml` (nanti)

## Tunda / diskusi nanti
- Migrasi R2 → D1 (schema: readings, daily_agg, devices)
- Schema D1 detail
- Kontrak API final (endpoint, payload, piggyback command)
- UI Figma → implement Svelte
