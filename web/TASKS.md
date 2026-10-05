# web/TASKS — Checklist build dashboard

Urutan sesuai issue #5 (blocked by #2, #3, #4). Centang `[x]` saat selesai + verifikasi.

## Setup

- [ ] `npm create svelte@latest .` (skeleton) + `adapter-cloudflare`, Tailwind, Chart.js
- [ ] `tailwind.config` isi design token Figma (krem/biru/hijau kopi)
- [ ] Env Pages: `INGEST_KEY` + `WORKER_URL` (jangan commit)

## Fitur (sesuai web/SPEC.md)

- [ ] Kartu status: suhu, kelembapan, kadar air, exhaust ON/OFF, sisa hari ← `GET /api/latest/dome-01`
- [ ] "Pembaruan terakhir" WIB + indikator online/offline (<2 menit)
- [ ] Chart suhu + kadar + garis target 16% ← `GET /api/history/dome-01?date=` (max 100)
- [ ] Tombol hari sebelum/sesudah (tanpa date-picker)
- [ ] Tombol AUTO/ON/OFF → server route `+server.ts` → `POST /api/command/dome-01`
- [ ] Tombol unduh CSV → `GET /api/export/dome-01?date=`
- [ ] Tombol cetak → `window.print()`
- [ ] Polling 10 detik + banner offline + cache data terakhir

## Verifikasi (sebelum close #5)

- [ ] Angka di layar == respons `latest` (uji manual)
- [ ] Tombol mode mengubah alat ≤5 menit (butuh firmware #4 live)
- [ ] `npm run build` bersih + deploy Pages sukses
- [ ] HP Android/iOS tampil benar (cek langsung)
