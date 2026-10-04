# Panduan Simulasi Wokwi — Firmware NGOPI

## Komponen di Wokwi (Add Part)

| Peran nyata | Part Wokwi | Catatan |
|---|---|---|
| ESP32 DevKit | `board-esp32-devkit-c-v4` | pilih template ESP32 + Arduino |
| DHT21 dalam | `wokwi-dht22` → pin D15 | DHT21 tidak ada di Wokwi; DHT22 protokol identik, atur suhu/hum dengan klik part |
| DHT21 luar | `wokwi-dht22` → pin D4 | sama seperti di atas |
| Capacitive moisture | `wokwi-potentiometer` → GPIO36 | putar knob = simulasi basah/kering |
| LCD1602 I2C | `wokwi-lcd1602`, attrs `pins: i2c` | SDA→21, SCL→22 |
| Relay 2ch | `wokwi-relay-module` (2 unit atau 1) | IN→D25, IN→D26; exhaust disimbolkan LED + resistor ke output relay |
| Exhaust 12" | LED + resistor 220Ω | menyala = exhaust ON (kipas asli tidak ada di Wokwi) |

## Wiring (sesuai pinout terkunci T3-Q6)

- DHT-dalam: VCC→3V3, GND→GND, SDA→D15
- DHT-luar: VCC→3V3, GND→GND, SDA→D4
- Potensio moisture: VCC→3V3, GND→GND, OUT→GPIO36 (ADC1 — aman WiFi)
- LCD I2C: VCC→5V, GND→GND, SDA→21, SCL→22
- Relay: VCC→5V, GND→GND, IN1→D25, IN2→D26

## WiFi di simulasi (fakta dari docs.wokwi.com)

- Wokwi menyediakan AP terbuka **`Wokwi-GUEST`** (tanpa password) + gateway internet.
- **POST ke worker (cloud) BISA** lewat public gateway — cukup `WiFi.begin("Wokwi-GUEST", "")`.
- **Web server lokal (SoftAP `SmartDome-AP`) TIDAK bisa dibuka dari browser** tanpa
  Private IoT Gateway (butuh langganan Wokwi Club). Ujinya via Serial Monitor
  (log request) — bukan via browser.
- `diagram.json` Wokwi TIDAK berisi kredensial WiFi asli — kredensial hanya di kode
  dan diganti saat upload ke hardware (beda SSID untuk sim vs lapangan).

## Langkah coba

1. wokwi.com → New Project → ESP32 + Arduino.
2. Tambah part sesuai tabel, hubungkan kabel sesuai wiring.
3. Tempel sketch (nanti dari task B1) dengan `WIFI_SSID "Wokwi-GUEST"`.
4. Jalankan: putar potensio & klik DHT → lihat LCD, LED exhaust, dan log POST di Serial.
5. Verifikasi B1: POST 200 berkala; exhaust AUTO ikut ambang; cabut WiFi (tambah part
   `wokwi-wifi-ap` mematikan default — opsional) → AUTO lokal tetap jalan.

## Batasan simulasi (jujur)

- DHT22 stand-in: nilai diatur manual (klik part), bukan suhu beneran.
- Potensio: 0–100% putaran, bukan % kadar — mapping kalibrasi tetap dari lab.
- Exhaust = LED; arus/tegangan AC tidak tersimulasi.
- SoftAP + web lokal hanya verified di hardware (atau gateway Club).
