# web/TASKS — Checklist build dashboard

Urutan sesuai issue #5 (blocked by #2, #3, #4). Centang `[x]` saat selesai + verifikasi.

## Setup

- [ ] `npm create svelte@latest .` (skeleton) + `adapter-cloudflare`, Tailwind, Chart.js
- [ ] `tailwind.config` isi design token Figma (krem/biru/hijau kopi)
- [ ] Env Pages: `WORKER_URL` (jangan commit) — `INGEST_KEY` tidak ada lagi (spec v6)

## Fitur (sesuai web/SPEC.md)

- [ ] Kartu status: suhu, kelembapan, hujan, exhaust ON/OFF ← `GET /api/latest/dome-01`
- [ ] "Pembaruan terakhir" WIB + indikator online/offline (<2 menit)
- [ ] Chart suhu + penanda hujan ← `GET /api/history/dome-01?date=` (max 100)
- [ ] Tombol hari sebelum/sesudah (tanpa date-picker)
- [ ] Tombol AUTO/ON/OFF → `POST /api/command/dome-01` langsung dari browser (CORS `*`)
- [ ] Tombol unduh CSV → `GET /api/export/dome-01?date=`
- [ ] Tombol cetak → `window.print()`
- [ ] Polling 10 detik + banner offline + cache data terakhir

## Verifikasi (sebelum close #5)

- [ ] Angka di layar == respons `latest` (uji manual)
- [ ] Tombol mode mengubah alat ≤5 menit (butuh firmware #4 live)
- [ ] `npm run build` bersih + deploy Pages sukses
- [ ] HP Android/iOS tampil benar (cek langsung)
