# web/SPEC — Dashboard NGOPI Smart Dome Dryer

Sumber keputusan: grill T4 di `docs/GRILL-T0-T1.md`, stories di `docs/SPEC-NGOPI.md`,
kontrak API di `worker/SPEC.md`. Semua di bawah ini **dikunci** — perubahan butuh grill ulang.

## Stack

- **SvelteKit + adapter-cloudflare**, Tailwind CSS, Chart.js
- Deploy: **Cloudflare Pages**, root dir `project/web`
- Device: fixed **`dome-01`** (tanpa pemilih device; multi-dome nanti)

## Aturan akses API (T4-Q7, diperbarui untuk spec v6 — tanpa auth + CORS *)

- Browser → worker **langsung** untuk GET publik (`latest`, `history`, `export`) **dan**
  POST `/api/command/dome-01` (CORS `*`, tanpa kunci — server route `+server.ts` dihapus)
- `INGEST_KEY` tidak eksis lagi sejak spec v6 (`worker/SPEC.md` revisi v6)
- Base URL worker: `https://ngopi-smartdome.oxelmour.workers.dev`
- Bentuk data: acuan `OrmawaBerdampak/CONTRACT.md`

## Layar dashboard (mobile-first)

1. **Kartu status**: suhu dalam, kelembapan dalam, hujan YA/tidak, exhaust ON/OFF
2. **"Pembaruan terakhir"**: `ts_server` WIB + indikator online/offline (offline = data >2 menit)
3. **Chart hari berjalan**: suhu + penanda hujan; tombol hari sebelum/sesudah (tanpa date-picker penuh)
4. **Tombol AUTO/ON/OFF**: POST command langsung dari browser (spec v6, tanpa kunci); sampai ke alat dalam batas interval poll firmware (60 dtk, maks ~5 menit per testing decisions)
5. **Tombol unduh CSV**: link langsung ke `GET /api/export/dome-01?date=` (format Lampiran 14)
6. **Tombol cetak**: `window.print()` — tanpa endpoint baru

## Perilaku

- **Polling 10 detik** ke `latest` (dan `history` saat ganti hari)
- **Offline**: worker/ESP32 unreachable → banner offline + tampilkan data terakhir cache + timestamp-nya
- Chart ringan: `history` max 100 titik (kontrak existing, tidak diubah)
- Desain: palet Figma (krem/biru/hijau kopi) sebagai design token `tailwind.config`

## Dilarang

- Endpoint worker baru demi web (kontrak existing sudah cukup — T4-Q5)
- `INGEST_KEY` di bundle browser
- Pemilih device / multi-dome (nanti)
