# 02 — Cron rekap harian + retensi + CSV

**What to build:** tiap malam sistem otomatis merapikan data hari itu jadi satu baris rekap permanen, membuang mentah >90 hari, dan rekap bisa diunduh CSV format Lampiran 14.

**Blocked by:** 01-worker-d1-live.

**Status:** ready-for-agent

- [ ] Cron `0 16 * * *` (23:00 WIB) menulis daily_agg hari WIB berjalan (avg sensor, kadar min/max/last, exhaust_duty)
- [ ] Cron menghapus readings dengan ts_server >90 hari
- [ ] Endpoint export CSV harian dari daily_agg
- [ ] Verifikasi via `--test-scheduled`: agregat terisi, data lama hilang
