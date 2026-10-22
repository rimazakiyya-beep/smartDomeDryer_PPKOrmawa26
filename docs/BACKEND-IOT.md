# Backend + IoT — NGOPI Smart Dome Dryer

> **LAMA (pre-v6):** payload masih `exhaustOn` tunggal + Bearer INGEST_KEY. Kontrak kini
> **v6** (2 exhaust `exhaust1On/exhaust2On`, tanpa kunci) — ikuti `docs/API.md`,
> `API-CONTRACT-FRONTEND.md`, dan `docs/PROMPT-INTEGRASI-IOT.md`. Dokumen ini hanya arsip
> pola desain awal.

Stack: ESP32 (v2) → Cloudflare Worker + D1 → dashboard bawaan Worker. Web Svelte + Telegram opsional.

## 1. Arsitektur

ESP mulai semua koneksi (aman di balik NAT desa). Interval: ingest 60s, command-poll 15s, dashboard-poll 10s.

```mermaid
flowchart TD
  S[DHT22 + DS18B20x2 + Moisture + BMP180 + LDR] --> ESP[ESP32 dome-01]
  ESP --> R[Relay Exhaust 1/2 + OLED]
  ESP -- POST /api/ingest 60s --> W[Worker ngopi-smartdome]
  W -- INSERT --> D1[(D1 readings/commands/daily_agg)]
  WEB[Dashboard /] -- GET latest/history 10s --> W
  HP[send_command.py / web nanti] -- POST /api/command --> W
  W -- piggyback + GET command 15s --> ESP
```

## 2. Pinout + kegunaan tiap komponen (`iot-prototype/wokwi/v2/`)

| Komponen | Pin | Kegunaan |
|---|---|---|
| ESP32 DevKit | — | otak: baca sensor, putuskan exhaust, tampilkan OLED, upload cloud |
| DHT22 udara | D4 | suhu + kelembapan udara dalam dome (output: suhu ruangan & kelembapan) |
| DS18B20 tumpuk 1+2 | D15 | suhu dalam tumpukan per meja — deteksi panas fermentasi yang tak terlihat dari udara |
| Moisture proxy | VP/36 | kadar air kontinyu; potensio di sim, capacitive di lapangan, wajib kalibrasi alat genggam |
| BMP180 | SDA21/SCL22 | tekanan udara (turun = mau hujan) + suhu luar pembanding |
| LDR cahaya | 34 | terang/gelap langit (poin cuaca ketiga) |
| OLED SSD1306 | SDA21/SCL22 0x3C | 3 halaman: udara → cuaca → kopi |
| Relay exhaust 1/2 | D5/D18 | HIGH = kipas ON; Ex1 ikut suhu, Ex2 ikut kelembapan (output: status kipas) |

## 2b. Mekanisme loop IoT (tiap ~3 detik)

1. **Baca:** DHT → DS18B20 → moisture (ADC→%) → BMP → LDR.
2. **Putuskan:** hysteresis ambang (§5) → Ex1/Ex2; poin cuaca 0-3; override cloud bila ada; sensor putus → failsafe ON + `SENSOR ERR`.
3. **Aktuasi + tampil:** `digitalWrite` relay; OLED halaman bergilir; Serial format uji.
4. **Upload (interval):** 60s `POST /ingest` (dapat piggyback command); 15s `GET /command`. Offline → skip, kontrol lokal tetap jalan.

## 3. API contract (base `https://ngopi-smartdome.oxelmour.workers.dev`)

| Method + URL | Auth | Dipakai | Contoh |
|---|---|---|---|
| `POST /api/ingest` | Bearer INGEST_KEY | ESP kirim sensor | `{"deviceId":"dome-01","suhuDalam":33.1,"humDalam":60,"suhuLuar":32.2,"humLuar":60,"kadarAir":12,"exhaustOn":true}` → balas `{ok,ts,command}` |
| `GET /api/latest/dome-01` | publik | dashboard kartu | `{ok,reading,prediksiSisaHari,target}` |
| `GET /api/history/dome-01?date=YYYY-MM-DD` | publik | tabel/chart, max 100 | `{ok,device,date,count,readings}` |
| `GET /api/export/dome-01?date=` | publik | CSV Lampiran 14 | `ts,suhuDalam,...` max 1440 |
| `GET /api/command/dome-01` | publik | ESP + cek mode | `{ok,command}` |
| `POST /api/command/dome-01` | Bearer (server-side) | manual AUTO/ON/OFF | `{"exhaustOverride":"off"}` |

Validasi ingest: suhu −20..100, hum 0..100, kadar 0..60. Gagal → 400, tanpa key → 401.

## 4. Kontrol manual

Web/script `POST /command` → simpan D1 → ESP `GET` 15s / piggyback di ingest → relay override (`on` paksa ON, `off` paksa OFF, `auto` ikut ambang). Delay maks ~60s. ESP tidak bisa ditembak dari luar (NAT).

## 5. Ambang (`sketch.ino`)

Exhaust: suhu ≥40 / tumpuk ≥45 / (kadar>16 && suhu≥35) → Ex1; hum ≥70 → Ex2. Hysteresis OFF di 37/65. Sensor putus → paksa ON + `SENSOR ERR`. Cuaca poin: hum>80, tekanan<1010, cahaya<2000 → 0 CERAH / 1 BERAWAN / 2 MENDUNG / 3 HUJAN.

## 6. Key management

Secret di dashboard Worker (Variables and Secrets). Lokal: `project/worker/.ingest-key.local.txt` (di-ignore git) + `INGEST_KEY` di sketch. Pantangan: jangan commit, jangan share di chat. Lupa → edit secret + samakan 2 tempat. Perintah: `npx wrangler secret put INGEST_KEY`, `python send_command.py off|on|auto`.

## 7. Verifikasi

Lokal: `.dev.vars` isi test → `d1 migrations apply --local` → `wrangler dev` → 401/400/200, latest, command round-trip, history, export, cron `--test-scheduled` → daily_agg. Remote: `deploy` → `GET /command` auto → Wokwi Play → Serial `[ingest] HTTP 200` → `latest` fresh + `exhaustOn` ikut relay.

## 8. Troubleshooting

| Gejala | Sebab | Aksi |
|---|---|---|
| `HTTP 401` | key beda | samakan secret + sketch + txt |
| `HTTP 400` | nilai di luar rentang | cek kadar 0-60, map potensio |
| `TT:0.0` | DS belum nyambung D15 | cek wiring DQ + pull-up |
| BERAWAN terus | ambang cahaya/tekanan | baca OLED hal 2, geser `batasCahaya`, cek BMP |
| CERAH tak pernah | LDR selalu gelap | balik `<` → `>` |
| OFF tak mempan | ESP belum poll / Wokwi pause | tunggu 60s, cek `cloud:off` di Serial |
| 403 code 1010 via script | user-agent diblokir | script sudah pakai UA browser |
