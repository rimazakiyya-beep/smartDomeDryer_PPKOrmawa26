# Log Grill T0 + T1 — dikunci

## T0 (prefactor)
- T0-Q1: hapus total `smart-dome/cron-worker` (src/ kosong, hanya config + placeholder KV/Telegram yang sudah out-of-scope); catat base = `iot-prototype/cloudflare` di RENCANA-BUILD.
- T0-Q2: satu file kontrak di worker (types + validasi + contoh JSON), dirujuk SPEC.md.
- T0-Q3: kontrak lengkap (payload, validasi, endpoint, error, contoh curl).

## T1 (worker D1 live)
- T1-Q4: tulis file baru dari nol (opsi B), hapus `index.ts` lama setelah pengganti hijau.
- T1-Q5: verify D1 `--local` dulu sampai endpoint hijau, baru `--remote` + deploy.
- T1-Q6: dashboard HTML dipertahankan; hanya update teks R2/Blynk → Workers + D1.
- T1-Q7: pecah 4 file — `index.ts` (routing) + `db.ts` (query D1) + `validate.ts` + `contract.ts` (acuan bersama).
- T1-Q8: satu migrasi `0001_init.sql` (ketiga tabel sekaligus).
- T1-Q9: ikut base lama (wrangler ^4); tanpa upgrade versi.
- Keputusan lama tetap berlaku (SPEC.md): DB `ngopi-smartdome`/binding `DB`, baca publik + tulis Bearer INGEST_KEY, history 100 titik, date WIB, cron `0 16 * * *`, validasi base, prediksi on-the-fly.

## T2 (cron harian + CSV)
- T2-Q10: endpoint baru `GET /api/export/:device?date=` mengembalikan `text/csv` langsung.
- T2-Q11: device tanpa data hari itu dilewati (tanpa baris n=0).
- T2-Q12: kolom CSV ikut format base lama (per sampel: ts,suhuDalam,humDalam,kadarAir,exhaustOn).
- T2-Q13: CSV dibaca dari `readings` hari itu, max 1440 baris/request; `daily_agg` untuk ringkas, CSV mentah untuk arsip.

## T3 firmware — ronde 1 (hardware, data dari user + riset)
- Fakta: 1 ESP32 (koreksi RAB), 2 DHT21 (bukan DHT22 — koreksi semua dokumen), grain moisture genggam = alat manual tanpa output data, Tinkercad tidak support ESP32 (simulasi = Wokwi; Tinkercad hanya model 3D).
- T3-Q1: 1 unit aktif penuh (cadangan hanya bila anggaran longgar).
- T3-Q2: DHT-dalam + DHT-luar + moisture di tumpukan biji; kedua exhaust 1 channel ON/OFF bersamaan.
- T3-Q3: LCD baris 1 suhu|hum dalam, baris 2 kadar + sisa hari, bergantian status exhaust/mode tiap 3 detik.
- T3-Q4: capacitive soil moisture v1.2 sebagai proxy kontinyu + alat genggam sebagai validator kalibrasi.
- T3-Q5: kalibrasi hardcode 3 titik dari lab (udara kering, biji 16%, biji basah).
- T3-Q6: pinout kunci — DHT-dalam D15, DHT-luar D4, moisture GPIO36 (ADC1), relay D25+D26, LCD I2C SDA21/SCL22.
- Belanja: relay 2ch 5V optocoupler + capacitive v1.2 + (backpack batal bila LCD sudah I2C); verifikasi link per item sebelum checkout.

## T3 firmware — ronde 3 (perilaku kode)
- T3-Q7: kirim cloud tiap 60 detik.
- T3-Q8: andalkan piggyback tiap 60 detik; poll command terpisah hanya cadangan 15 menit bila POST gagal terus.
- T3-Q9: internet putus → data dibuang; kontrol lokal tetap jalan; hari kosong dilewati cron.

## T3 firmware — ronde 4 (gagal + simulasi)
- T3-Q10: sensor gagal baca → failsafe exhaust ON + "SENSOR ERR" di LCD.
- T3-Q11: ts_device = millis + flag (tanpa NTP); server tetap pakai ts_server.
- T3-Q12: simulasi Wokwi full (ESP32 + 2 DHT22 stand-in + potensio + LCD + relay + LED exhaust).

## T4 web — ronde 1 (framework + perilaku)
- T4-Q1: SvelteKit + adapter-cloudflare (server route untuk sembunyikan INGEST_KEY).
- T4-Q2: polling dashboard 10 detik.
- T4-Q3: chart hari berjalan + tombol hari sebelum/sesudah (tanpa date-picker penuh).

## T4 web — ronde 2 (desain Figma, user kirim SVG + link; link butuh akses)
- T4-Q4: palet Figma (krem/biru/hijau kopi) jadi design token tailwind.config.
- T4-Q5: semua elemen terpenuhi kontrak existing; tombol cetak = window.print(); tanpa endpoint baru.
- T4-Q6: "Pembaruan terakhir" = ts_server WIB + indikator online/offline (< 2 menit).

## T4 web — ronde 3 (server route + device + offline)
- T4-Q7: browser→worker langsung hanya GET publik; semua POST via server route (+server.ts, kunci di env Pages).
- T4-Q8: device fixed dome-01 (tanpa pemilih device; multi-dome nanti).
- T4-Q9: worker/ESP32 unreachable → banner offline + data terakhir cache + timestamp.
