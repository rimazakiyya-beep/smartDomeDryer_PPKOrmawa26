# BOM IoT — ikut RAB BISMILAH Rp20jt (2026-10-08)

Sumber: `docs/extract-bismilah/tables.md Tabel 3` + `docs/SUBPROPOSAL TERAKHIR FIX_BISMILAH.docx`
Versi lama (Rp31.75jt, 2x ESP32) tetap arsip di `docs/RINGKASAN-SUBPROPOSAL-NGOPI.md`, tidak dihapus.

## IoT + listrik (baru)

| Barang | Vol | Harga | Total | Catatan pin |
|---|---|---|---|---|
| ESP32 | 1 | 80.000 | 80.000 | otak tunggal |
| Sensor DHT21 | 1 | 70.000 | 70.000 | dalam dome D15 (luar ikut DS18B20 bila perlu) |
| Grain Moisture meter | 1 | 200.000 | 200.000 | genggam validator |
| Capacitive Soil v1.2/v2.0 | 1 | 30.000 | 30.000 | proxy kontinyu GPIO36 |
| Relay 2ch 5V optocoupler | 1 | 30.000 | 30.000 | D25/D26 exhaust |
| Modul I2C PCF8574 | 1 | 30.000 | 30.000 | LCD SDA21/SCL22 |
| LCD1602 | 1 | 150.000 | 150.000 | display lokal |
| MCB DC | 1 | 100.000 | 100.000 | pengaman surya |
| Panel Surya 120Wp | 1 | 800.000 | 800.000 | turun dari 360Wp |
| MPPT 35A | 1 | 300.000 | 300.000 | charger |
| Inverter 1000W PSW | 1 | 700.000 | 700.000 | 1 unit saja (lama 2) |
| Battery VRLA 100Ah | 1 | 2.200.000 | 2.200.000 | 1 unit saja (lama 2) |
| Exhaust 12" | 2 | 200.000 | 400.000 | kipas tetap 2 |
| Kabel PV + MC4 + Panel Box + LAN | paket | - | 680.000 | lihat Tabel 3 |

Subtotal IoT+listrik: ~Rp5.77jt dari subtotal dome Rp12jt.

## Selisih vs kode sekarang

* `project/firmware/wokwi-sketch-tab.ino` masih pakai 2x DHT (D15+D4). RAB baru cuma 1x DHT21.
* Opsi: (a) beli 1 tambahan sendiri ~70rb biar kode jalan, atau (b) ubah kode ke 1 DHT + DS18B20 tumpukan.
* Rekomendasi: opsi (b) — sesuai output suhu tumpukan yang kamu mau.

## Struktur (tidak berubah logika)

Besi hollow 23x, plastik UV 44x, kawat ram 8x, semen 5, pasir 1 mobil — lihat `tables.md:53-59`.
