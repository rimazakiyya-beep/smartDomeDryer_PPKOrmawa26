# firmware/

ESP32 Arduino untuk Smart Dome Dryer.

## Rencana isi
- `sketch.ino` — adaptasi dari `smart-dome/firmware/sketch.ino`
- `wokwi/diagram.json`, `libraries.txt`

## Perilaku
- Loop 2 detik: baca DHT22 (D15) + moisture analog (VP/36)
- AUTO: suhu>40 OR hum>70 OR kadar>16 → exhaust ON (D25/D26)
- SoftAP `SmartDome-AP` + web server lokal `/`, `/api`, `/exhaust?mode=`
- HTTP POST ke Worker saat internet ada (payload: deviceId, suhuDalam, humDalam, suhuLuar, humLuar, kadarAir, exhaustOn)

## Tunda
- Interval kirim ke cloud (30/60 detik?)
- Field payload final
