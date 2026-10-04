# 04 — Web dashboard + kontrol + CSV

**What to build:** dashboard publik di HP: angka live, grafik, tombol mode exhaust yang benar-benar menggerakkan alat, dan tombol unduh CSV.

**Blocked by:** 01-worker-d1-live, 02-cron-rekap-retensi-csv, 03-firmware-uplink-otonomi.

**Status:** ready-for-agent

- [ ] Kartu status (suhu, hum, kadar + progres ≤16%, exhaust, sisa hari) polling 10 detik
- [ ] Chart suhu + kadar dengan garis target (40 °C, 16%)
- [ ] Tombol AUTO/ON/OFF → perintah sampai ke alat ≤5 menit
- [ ] Tombol export CSV dari endpoint tiket 02
- [ ] Deploy Cloudflare Pages, angka di layar = `/api/latest`
