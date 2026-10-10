# Prompt Integrasi IoT → Cloudflare NGOPI (kasih ke teman, tempel ke AI-nya)

> Saya punya ESP32 + sensor sendiri (kode sendiri, BUKAN project Wokwi). Tugasmu: tambahkan
> pengiriman data ke backend Cloudflare saya + baca perintah kipas dari backend. Ikuti kontrak
> di bawah PERSIS (kontrak v5, terkunci). Jangan ubah nama field. Jangan pakai Blynk.
> Tanya saya dulu bila ada yang tidak cocok dengan hardware saya.

## 1. Info backend (tetap)

- Base URL: `https://ngopi-smartdome.oxelmour.workers.dev`
- Device ID: `dome-01`
- Kunci rahasia: `INGEST_KEY` (saya kasih manual — JANGAN tulis asli di kode yang dishare,
  pakai placeholder `"GANTI_DENGAN_KEY_ASLI"`)
- Dokumen live: `https://ngopi-smartdome.oxelmour.workers.dev/docs` (Swagger, bisa Try it out)

## 2. Request 1 — kirim sensor (WAJIB)

- `POST {base}/api/ingest`, tiap 60 detik, lib bawaan `WiFi.h` + `HTTPClient.h` (tanpa lib tambahan)
- Header: `Content-Type: application/json` + `Authorization: Bearer <INGEST_KEY>`
- Body JSON (5 field, urutan bebas):
  `{"deviceId":"dome-01","suhuDalam":38.2,"humDalam":64.0,"hujan":false,"exhaustOn":true}`
- Aturan: `deviceId` string 1–32; suhu & hum angka bebas (berapa pun DITERIMA, bahan alert);
  `hujan` boolean (boleh absen = false); `exhaustOn` boolean status kipas saat itu.
- Sukses → 200 + JSON: `{"ok":true,"ts":...,"command":{...},"alerts":[...]}`.
  **Wajib parse `command.exhaustOverride`** dari respons ini (piggyback, hemat 1 request):
  `auto` = kontrol ikut sensor lokal; `on` = paksa kipas ON; `off` = paksa OFF.
- Gagal (401 kunci salah / 400 format rusak / offline): data di-drop, kontrol lokal tetap jalan.

## 3. Request 2 — jemput perintah (WAJIB)

- `GET {base}/api/command/dome-01`, tiap 15 detik, TANPA auth.
- Respons: `{"ok":true,"command":{"exhaustOverride":"auto","autoMode":true,"tempMax":30,"humMax":70,"updatedAt":...}}`
- Terapkan `exhaustOverride` sama seperti piggyback (on/off menimpa logika lokal).

## 4. Aturan kode Arduino

- Jangan blocking: pakai pola `millis()` untuk interval 60 dtk / 15 dtk (jangan `delay()` panjang
  yang menghentikan pembacaan sensor; `delay(1000)` short-loop masih OK).
- Kirim angka 1 desimal (`String(suhu, 1)`); rakit JSON manual dengan `String` (tanpa ArduinoJson).
- `http.setTimeout(8000)`; selalu `http.end()` setelah request.
- `if (WiFi.status() != WL_CONNECTED) return;` di awal tiap fungsi kirim (offline = skip).
- Serial log tiap kirim: `[ingest] HTTP <kode> <potongan respons>` untuk debug.

## 5. Contoh kerangka (adaptasi ke pin/sensor saya)

```cpp
#include <WiFi.h>
#include <HTTPClient.h>
const char* WIFI_SSID = "NAMA_WIFI";
const char* WIFI_PASS = "PASSWORD_WIFI";
const String WORKER_BASE = "https://ngopi-smartdome.oxelmour.workers.dev";
const String DEVICE_ID = "dome-01";
const String INGEST_KEY = "GANTI_DENGAN_KEY_ASLI";
String cloudOverride = "auto";
unsigned long lastIngest = 0, lastCmd = 0;

void terapkanOverride(const String& r) {
  int i = r.indexOf("exhaustOverride");
  if (i < 0) return;
  if (r.indexOf("\"off\"", i) > 0) cloudOverride = "off";
  else if (r.indexOf("\"on\"", i) > 0) cloudOverride = "on";
  else cloudOverride = "auto";
}

void kirimIngest(float suhu, float hum, bool hujan, bool exh) {
  if (WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  http.setTimeout(8000);
  http.begin(WORKER_BASE + "/api/ingest");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", "Bearer " + INGEST_KEY);
  String b = "{\"deviceId\":\"" + DEVICE_ID + "\"";
  b += ",\"suhuDalam\":" + String(suhu, 1);
  b += ",\"humDalam\":" + String(hum, 1);
  b += ",\"hujan\":" + String(hujan ? "true" : "false");
  b += ",\"exhaustOn\":" + String(exh ? "true" : "false") + "}";
  int c = http.POST(b);
  if (c == 200) terapkanOverride(http.getString());
  Serial.print("[ingest] HTTP "); Serial.println(c);
  http.end();
}

void ambilCommand() {
  if (WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  http.setTimeout(8000);
  http.begin(WORKER_BASE + "/api/command/" + DEVICE_ID);
  if (http.GET() == 200) terapkanOverride(http.getString());
  http.end();
}

void loop() {
  // ... baca sensor milik saya, hitung exh lokal ...
  // if (cloudOverride == "on") paksa ON; else if (cloudOverride == "off") paksa OFF;
  unsigned long now = millis();
  if (WiFi.status() == WL_CONNECTED && now - lastCmd > 15000) { lastCmd = now; ambilCommand(); }
  if (WiFi.status() == WL_CONNECTED && now - lastIngest > 60000) { lastIngest = now; kirimIngest(suhu, hum, hujan, exh); }
}
```

## 6. Cara verifikasi (tanpa saya)

1. Isi `INGEST_KEY` asli → upload → Serial menunjukkan `[ingest] HTTP 200`.
2. Buka `https://ngopi-smartdome.oxelmour.workers.dev/api/latest/dome-01` → angka sama dengan Serial.
3. `POST /api/command/dome-01` dengan `{"exhaustOverride":"off"}` (via Swagger /docs, tempel key di Authorize)
   → dalam ≤60 detik kipas mati meski sensor panas; kembalikan ke `"auto"` setelah uji.
