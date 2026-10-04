# 01 — Worker + D1 live

**What to build:** API cloud hidup di URL deploy: ESP32/bot bisa POST data sensor dan HP bisa baca data terakhir serta histori — fondasi semua tiket lain.

**Blocked by:** None — can start immediately.

**Status:** ready-for-agent

- [ ] POST ingest (Bearer INGEST_KEY) validasi rentang base, INSERT ke readings, return piggyback command
- [ ] GET latest publik: 1 baris terbaru + prediksi on-the-fly `(kadar−16)×0.5`
- [ ] GET history publik: max 100 titik, filter `date` WIB
- [ ] GET/POST command: baca publik, tulis pakai INGEST_KEY
- [ ] Halaman dashboard HTML darurat di `/`
- [ ] `tsc --noEmit` lolos; migrasi D1 applied; URL deploy tercatat
