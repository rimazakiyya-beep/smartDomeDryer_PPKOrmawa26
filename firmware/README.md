# firmware/

ESP32 Arduino untuk Smart Dome Dryer (PPK ORMAWA 2026).

## Isi folder

| File | Status | Keterangan |
| --- | --- | --- |
| `sketch.ino` | AKTIF | Firmware SIMPLE — cloud v6 + AUTO lokal, 1 relay, tanpa OLED (lihat bawah) |
| `manual_dome/manual_dome.ino` | AKTIF | Mode manual minimal (rain + relay + buzzer), tanpa WiFi/cloud |
| `wokwi-sketch-tab.ino`, `wokwi-diagram-*.json` | sim | Simulasi Wokwi, pakai `WOKWI-GUIDE.md` |

## Firmware SIMPLE — `sketch.ino`

Peta pin: GPIO4 = DHT22 · GPIO34 = raindrop (threshold tetap `BATAS_HUJAN 2000`) · GPIO5 = relay exhaust (`RELAY_AKTIF_LOW false`, HIGH = nyala) · GPIO27 = buzzer.

Perilaku:

- **NYALA**: lembab > 70% ATAU suhu > 50°C · command `on`
- **MATI**: lembab < 67% DAN suhu < 48°C · hujan (ADC < 2000 → relay mati + buzzer 200/800ms) · DHT tidak terbaca · command `off`
- Zona tengah (67–70% / 48–50°C): status bertahan (hysteresis anti-relay chatter)
- **Cloud v6**: `POST /api/ingest` 60s tanpa auth `{deviceId, suhuDalam, humDalam, hujan, exhaust1On, exhaust2On}` (exhaust2On mirror exhaust1, 1 relay fisik); respons piggyback `command{exhaust1Override, exhaust2Override}` → `on`/`off` menimpa AUTO, `auto` balik ke sensor. `GET /api/command` 15s.
- WiFi putus → `WiFi.reconnect()` tiap 30s; AUTO lokal tetap jalan tanpa internet.
- Boot: relay tes nyala 1 detik; Serial status 115200 baud (`Air=%d ... Exh=ON Mode=auto/auto WiFi=1`).

Cara pakai: Arduino IDE → bord ESP32 Dev Module → open `sketch.ino` → isi `WIFI_SSID`/`WIFI_PASS` → upload.

## Mode manual — `manual_dome/`

Tanpa WiFi/cloud: alat tetap aman lewat sensor hujan analog. Endpoint backend tidak diperlukan.

| Pin | Wired | Fungsi |
| --- | --- | --- |
| GPIO34 | raindrop board A0 | baca nilai hujan (ADC1, input-only) |
| GPIO5 | relay stop kontak exhaust | HIGH = nyala / LOW = mati |
| GPIO27 | bel (buzzer) | nyala saat hujan: pola 200ms on / 800ms off |

Logika: `nilaiAir < batasHujan (2000)` ⇒ hujan → relay MATI + bel; cerah → relay NYALA. Boot: relay HIGH 1 detik (tes hardware). Loop 200ms, Serial 115200.

Kalibrasi: lihat Serial saat udara cerah vs percikan air; sesuaikan `batasHujan` (default 2000).

## TODO issue #4

- Relay kedua dipasang (GPIO23 placeholder) → perintah per-channel, hapus mirror `exhaust2On`.
- OLED (SSD1306 21/22) versi penuh → ambil dari git history sketch.ino bila dipasang.
