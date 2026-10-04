# 03 — Firmware ESP32: uplink + otonomi lokal

**What to build:** alat mengirim data ke cloud saat ada internet DAN tetap mengeringkan + bisa dipantau lokal saat internet mati.

**Blocked by:** 01-worker-d1-live.

**Status:** ready-for-agent

- [ ] POST ingest tiap 60 detik (WiFi STA) + terapkan command dari piggyback/poll 5 menit
- [ ] Loop lokal 2 detik: baca DHT22 + moisture, AUTO (suhu>40 ATAU hum>70 ATAU kadar>16)
- [ ] SoftAP `SmartDome-AP` + web lokal `/`, `/api`, `/exhaust?mode=` selalu hidup (AP+STA)
- [ ] Kalibrasi ADC→% kadar di lapangan; threshold angka sebagai demo
- [ ] Terbukti: POST 200 berkala; cabut internet → AUTO lokal + web AP tetap jalan
