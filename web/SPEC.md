# web/SPEC — Dashboard NGOPI Smart Dome Dryer

Sumber keputusan: grill T4 di `docs/GRILL-T0-T1.md`, stories di `docs/SPEC-NGOPI.md`,
kontrak API di `worker/SPEC.md`. Semua di bawah ini **dikunci** — perubahan butuh grill ulang.

## Stack

- **SvelteKit + adapter-cloudflare**, Tailwind CSS, Chart.js
- Deploy: **Cloudflare Pages**, root dir `project/web`
- Device: fixed **`dome-01`** (tanpa pemilih device; multi-dome nanti)

## Aturan akses API (T4-Q7)

- Browser → worker **langsung hanya untuk GET publik** (`latest`, `history`, `export`)
- Semua **POST command via server route** `+server.ts`; `INGEST_KEY` di env Pages (tidak ke browser)
- Base URL worker: `https://ngopi-smartdome.oxelmour.workers.dev`

## Layar dashboard (mobile-first)

1. **Kartu status**: suhu dalam, kelembapan dalam, kadar air (target ≤16%, "–" bila alat tanpa sensor), hujan YA/tidak, exhaust ON/OFF, sisa hari (`prediksiSisaHari` dari `latest`, "–" bila null)
2. **"Pembaruan terakhir"**: `ts_server` WIB + indikator online/offline (offline = data >2 menit)
3. **Chart hari berjalan**: suhu + kadar air + garis target 16%; tombol hari sebelum/sesudah (tanpa date-picker penuh)
4. **Tombol AUTO/ON/OFF**: POST command via server route; sampai ke alat dalam batas interval poll firmware (60 dtk, maks ~5 menit per testing decisions)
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
