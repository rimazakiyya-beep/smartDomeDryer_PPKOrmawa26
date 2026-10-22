# Spec: NGOPI Smart Dome Dryer — Monorepo + Cloudflare

Sumber: sintesis percakapan + `RENCANA-BUILD.md` + `worker/SPEC.md` + `GRILL-T0-T1.md`.
Tracker: GitHub Issues (`docs/agents/issue-tracker.md`); publish ke GitHub menunggu
build mode. Glosarium: `docs/agents/domain.md`.

## Problem Statement

Petani kopi Desa Sumber Mulya menjemur biji secara manual 15–30 hari tanpa visibilitas
suhu, kelembapan, dan kadar air di dalam dome. Stack lama (Blynk + ThingSpeak) butuh
aplikasi terinstall, quota terbatas, dan analisis manual. Tim butuh satu sistem gratis,
terbuka dari HP tanpa install, yang mencatat data otomatis, mengendalikan exhaust,
dan menghasilkan rekap harian untuk laporan PPK ORMAWA — dengan arsitektur yang tetap
jalan (kontrol lokal) saat internet desa putus.

## Solution

Monorepo `project/` (firmware, worker, web, docs) di atas Cloudflare gratis:
ESP32 membaca sensor dan mengendalikan exhaust secara mandiri, mengirim data ke
Workers + D1; cron harian membuat rekap dan mengekspor CSV; dashboard Svelte di Pages
menampilkan status, grafik, dan kontrol dari HP. Prefactor dulu (satu base worker +
kontrak bersama), lalu eksekusi berurutan worker → cron → firmware → web → docs.

## User Stories

1. As a petani, I want melihat suhu dan kelembapan dome dari HP tanpa install aplikasi, so that saya tahu kapan biji kepanasan.
2. As a petani, I want melihat kadar air dan progres ke target ≤16%, so that saya tahu kapan jemur selesai.
3. As a petani, I want exhaust menyala otomatis saat suhu/hum/kadar melewati ambang, so that biji tidak rusak saat saya tidak di lokasi.
4. As a petani, I want menekan tombol AUTO/ON/OFF dari HP, so that saya bisa override saat kondisi khusus.
5. As a petani, I want membuka dashboard lokal via SmartDome-AP saat internet mati, so that monitoring tetap jalan di kebun.
6. As a petani, I want mengunduh CSV data harian langsung dari browser, so that saya punya arsip mentah tanpa olah JSON.
7. As a ketua tim, I want rekap harian otomatis (rata-rata, kadar min/max, duty exhaust), so that Lampiran 14 terisi tanpa hitung manual.
8. As a ketua tim, I want prediksi sisa hari pengeringan, so that jadwal kegiatan bisa direncanakan.
9. As a ketua tim, I want hari tanpa data tidak mengotori laporan, so that grafik dan rekap jujur.
10. As a anggota firmware, I want kontrak API yang stabil sebelum coding ESP32, so that payload tidak berubah-ubah.
11. As a anggota backend, I want schema D1 yang dikunci (readings, daily_agg, commands), so that migrasi R2→D1 sekali jalan.
12. As a anggota backend, I want worker dipecah per tanggung jawab (routing, query, validasi, kontrak), so that tiap file bisa dikerjakan dan diuji terpisah.
13. As a anggota web, I want endpoint history max 100 titik dan export CSV siap-link, so that chart HP ringan dan tombol unduh tanpa olah data.
14. As a operator desa, I want data mentah dibersihkan otomatis setelah 90 hari, so that database tidak membengkak.
15. As a dosen pembimbing, I want diagram alur dan arsitektur tanpa logo vendor, so that layak masuk laporan akademik.
16. As a tim, I want monorepo dengan deploy Cloudflare terpisah per service, so that worker dan web bisa rilis independen.
17. As a tim, I want commit tercatat atas nama akun anggota (oxelmour), so that kontribusi jelas di GitHub.
18. As a petani, I want exhaust tetap menyala dan LCD menampilkan SENSOR ERR saat sensor putus, so that biji tidak rusak diam-diam.
19. As a petani, I want alat tetap mengeringkan saat internet putus tanpa menyimpan utang data, so that memory kecil ESP32 tidak penuh.
20. As a anggota firmware, I want pinout dan pendekatan kalibrasi dikunci sebelum wiring, so that belanja dan solder sekali jalan.

## Implementation Decisions

- **Stack final (dikunci):** Svelte + Tailwind + Chart.js (web), Cloudflare Pages (hosting web),
  Cloudflare Workers (API), Cron Triggers → Workers (rekap), D1 (database), ESP32 Arduino
  (firmware), HTTP POST langsung (konektivitas, tanpa MQTT), API key header (auth),
  Figma student (desain), GitHub monorepo, browser publik + fallback AP lokal (akses user).
- **R2 dan KV dibuang total** dari stack; semua state di D1.
- **Prefactor (T0):** hapus `smart-dome/cron-worker` (src kosong, config + placeholder
  KV/Telegram yang out-of-scope); satu-satunya base = `iot-prototype/cloudflare`;
  satu file kontrak di worker (types + validasi + contoh JSON) sebagai acuan firmware dan web.
- **Seam utama (satu seam):** kontrak HTTP JSON antara firmware/web dan worker
  (ingest, latest, history, command, export). Semua lapisan lain (D1 schema, cron, UI)
  bebas berubah selama kontrak ini stabil. Seam ini cocok dengan ekspektasi: satu-satunya
  permukaan yang diuji lintas-lapisan.
- **Struktur worker baru (4 file, ditulis dari nol):** routing, modul query D1, modul
  validasi, modul kontrak bersama. Satu migrasi `0001_init.sql` untuk ketiga tabel.
  Toolchain ikut base lama (wrangler ^4), tanpa upgrade.
- **Schema D1** (final v6, hasil migrasi 0001→0004; mengkodekan pilihan lebih tepat daripada
  prosa): readings (device, ts_device, ts_server, suhu_dalam, hum_dalam, hujan, exhaust1_on,
  exhaust2_on; index device+ts_server), daily_agg (device, date WIB, n, avg_suhu_dalam,
  avg_hum_dalam, exhaust1_duty, exhaust2_duty), commands (device PK, exhaust1_override,
  exhaust2_override, updated_at). Tanpa tabel latest — latest = query `ORDER BY ts_server
  DESC LIMIT 1` (v3 membuang suhu_luar/hum_luar/kadar; v6 memangkas command jadi dua override).
- **Waktu kebenaran = ts_server;** ts_device disimpan untuk audit. Tanggal harian = WIB (UTC+7).
- **Auth (revisi v6):** semua endpoint terbuka tanpa kunci; INGEST_KEY dihapus end-to-end —
  keamanan (token / Cloudflare Access) disetor belakangan tanpa ubah kontrak.
- **Cron `0 16 * * *`** (= 23:00 WIB): agregat hari WIB berjalan + hapus mentah >90 hari.
  Device tanpa data dilewati (tanpa baris n=0). Cron 5 menit dihapus; prediksi
  `(kadar−16)×0.5` dihitung on-the-fly di latest.
- **Export CSV:** endpoint baru `GET /api/export/:device?date=` mengembalikan `text/csv`
  langsung dari `readings` hari itu (max 1440 baris), kolom format base lama per sampel.
  `daily_agg` untuk ringkas, CSV untuk arsip.
- **Kontrol HP→ESP32 tidak lewat cron:** ESP32 poll `GET /api/command` + piggyback di
  response ingest (ESP32 di balik NAT, tidak bisa dihubungi dari cloud).
- **Firmware (dig Grill T3, dikunci):** 1 ESP32 aktif penuh; 2 DHT21 (koreksi: bukan DHT22
  di semua dokumen); capacitive soil moisture v1.2 sebagai proxy kontinyu + alat genggam
  sebagai validator kalibrasi; kalibrasi hardcode 3 titik lab (udara kering, biji 16%,
  biji basah); pinout kunci (DHT-dalam D15, DHT-luar D4, moisture GPIO36/ADC1, relay
  D25+D26 satu channel, LCD I2C SDA21/SCL22); LCD bergantian status tiap 3 detik;
  kirim cloud 60 detik; piggyback + poll cadangan 15 menit; offline = data dibuang;
  sensor gagal = failsafe exhaust ON + SENSOR ERR; ts_device = millis;
  simulasi Wokwi full (DHT22 sebagai stand-in DHT21 + potensiometer moisture).
- **Belanja tambahan (±Rp 60rb):** relay 2ch 5V optocoupler, capacitive v1.2,
  (backpack I2C batal bila LCD sudah I2C); tiap link diverifikasi sebelum checkout.
- **Repo:** `project/` = root repo `rimazakiyya-beep/smartDomeDryer_PPKOrmawa26` branch main;
  isi lama `docs/`, `smart-dome/`, `iot-prototype/` tetap lokal, belum dipindah.
- **Urutan tiket:** T0 prefactor → T1 worker → T2 cron/CSV → T3 firmware → T4 web → T5 docs
  (T2 dan T3 paralel setelah T1; T4 menunggu T1+T2+T3).

## Testing Decisions

- **Uji perilaku luar, bukan detail implementasi:** endpoint diuji via HTTP (status + body),
  cron via efek di DB, firmware via respons serial/Wokwi dan data yang mendarat di D1,
  web via angka di layar sama dengan latest.
- **Modul yang diuji:** worker (validasi ingest 401/400/200, latest, history 100 titik,
  command round-trip, export CSV 1440 baris), cron (`--test-scheduled` → daily_agg terisi
  + data lama terhapus + hari kosong dilewati), firmware (POST 200, AUTO lokal tanpa
  internet, web AP hidup), web (tombol mengubah mode ≤5 menit di alat).
- **Prior art:** `tsc --noEmit` sebagai gerbang sebelum deploy, `wrangler dev
  --test-scheduled` untuk cron, cek serial Wokwi untuk firmware, D1 `--local` dulu
  baru `--remote`.
- **Gerbang antar-layer:** worker lolos verify (tsc + migrasi lokal + deploy dapat URL)
  sebelum firmware dikerjakan; firmware terbukti POST sebelum web dikerjakan.

## Out of Scope

- Notifikasi Telegram (dibuang dari stack final; cron lama yang pakai token diarsipkan).
- Arsip R2 untuk data >90 hari (daily_agg + CSV dianggap cukup).
- Tabel `latest` terpisah, SSE/streaming (polling cukup; D1 tanpa SSE).
- MQTT/Blynk/ThingSpeak (digantikan penuh).
- Desain Figma detail dan implementasi Svelte (T4, setelah worker+firmware+cron).
- Sitasi Zotero dan laporan akhir (setelah sistem jalan).
- Upgrade versi wrangler/toolchain di tengah jalan.

## Further Notes

- Dua angka masih usulan, belum dikunci: polling dashboard 10 detik. (Interval kirim
  firmware sudah dikunci 60 detik di grill T3.)
- T4 (web) belum digrill — grill berhenti di T3 atas permintaan user.
- Tiket lokal di `.scratch/` adalah arsip; tiket resmi diterbitkan ke GitHub Issues
  dengan label `ready-for-agent` saat build mode (butuh `gh issue create`).
- Mode saat ini plan-mode: file kode belum boleh ditulis; eksekusi menunggu build mode.
