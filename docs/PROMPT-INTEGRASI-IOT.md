# Prompt Integrasi IoT → Cloudflare NGOPI (kasih ke teman, tempel ke AI-nya)

> Saya punya ESP32 + sensor sendiri (kode sendiri, BUKAN project Wokwi). Tugasmu: tambahkan
> pengiriman data ke backend Cloudflare saya + baca perintah dua exhaust dari backend. Ikuti
> kontrak di bawah PERSIS (kontrak v6, terkunci). Jangan ubah nama field. Tidak ada autentikasi
> — endpoint terbuka. Jangan pakai Blynk. Tanya saya dulu bila ada yang tidak cocok dengan
> hardware saya.

## 1. Info backend (tetap)

- Base URL: `https://ngopi-smartdome.oxelmour.workers.dev`
- Device ID: `dome-01`
- **Tidak ada kunci/secret di kontrak v6** (keamanan disetor belakangan; jangan menambah header auth apapun).
- Dokumen live: `https://ngopi-smartdome.oxelmour.workers.dev/docs` (Swagger, bisa Try it out)

## 2. Request 1 — kirim sensor (WAJIB)

- `POST {base}/api/ingest`, tiap 60 detik, lib bawaan `WiFi.h` + `HTTPClient.h` (tanpa lib tambahan)
- Header: `Content-Type: application/json` (itu saja; tidak ada header auth)
- Body JSON (6 field, urutan bebas):
  `{"deviceId":"dome-01","suhuDalam":38.2,"humDalam":64.0,"hujan":false,"exhaust1On":true,"exhaust2On":false}`
- Aturan: `deviceId` string 1–32; suhu & hum angka bebas (berapa pun DITERIMA, bahan alert);
  `hujan` boolean (boleh absen = false); `exhaust1On` + `exhaust2On` boolean WAJIB —
  status kipas 1 (relay 1) dan kipas 2 (relay 2) saat itu. Salah satu hilang → 400.
- Sukses → 200 + JSON: `{"ok":true,"ts":...,"command":{...},"alerts":[...]}`.
  **Wajib parse `command.exhaust1Override` + `command.exhaust2Override`** dari respons ini
  (piggyback, hemat 1 request): `auto` = kontrol kanal itu ikut logika lokal; `on` = paksa ON;
  `off` = paksa OFF.
- Gagal (400 format rusak / offline): data di-drop, kontrol lokal tetap jalan.

## 3. Request 2 — jemput perintah (opsional; piggyback sudah cukup)

- `GET {base}/api/command/dome-01`, TANPA auth.
- Respons: `{"ok":true,"command":{"exhaust1Override":"auto","exhaust2Override":"auto","updatedAt":...}}`
- Dipakai saat online kembali (sinkron ulang cepat) atau sekadar cek. Terapkan sama seperti
  piggyback (on/off menimpa logika lokal per kanal).

## 4. Aturan kode Arduino

- Jangan blocking: pakai pola `millis()` untuk interval 60 dtk (jangan `delay()` panjang
  yang menghentikan pembacaan sensor; `delay(1000)` short-loop masih OK).
- Kirim angka 1 desimal (`String(suhu, 1)`); rakit JSON manual dengan `String` (tanpa ArduinoJson).
- `http.setTimeout(8000)`; selalu `http.end()` setelah request.
- `if (WiFi.status() != WL_CONNECTED) return;` di awal tiap fungsi kirim (offline = skip).
- Serial log tiap kirim: `[ingest] HTTP <kode> <potongan respons>` untuk debug.
- Logika `auto` (ambang suhu/hum → kipas) ditulis LOKAL di firmware ambang tetap — server tidak mengirim ambang.

## 5. Contoh kerangka (adaptasi ke pin/sensor saya)

```cpp
#include <WiFi.h>
#include <HTTPClient.h>
const char* WIFI_SSID = "NAMA_WIFI";
const char* WIFI_PASS = "PASSWORD_WIFI";
const String WORKER_BASE = "https://ngopi-smartdome.oxelmour.workers.dev";
const String DEVICE_ID = "dome-01";
String cloudOverride1 = "auto";
String cloudOverride2 = "auto";
unsigned long lastIngest = 0;

// Ambil nilai kata setelah key di string respons
String ambilOverride(const String& r, const String& key) {
  int i = r.indexOf(key);
  if (i < 0) return "auto";
  int q1 = r.indexOf("\"", i + key.length());
  if (q1 < 0) return "auto";
  return r.substring(q1 + 1, r.indexOf("\"", q1 + 1));
}

void kirimIngest(float suhu, float hum, bool hujan, bool exh1, bool exh2) {
  if (WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  http.setTimeout(8000);
  http.begin(WORKER_BASE + "/api/ingest");
  http.addHeader("Content-Type", "application/json");
  String b = "{\"deviceId\":\"" + DEVICE_ID + "\"";
  b += ",\"suhuDalam\":" + String(suhu, 1);
  b += ",\"humDalam\":" + String(hum, 1);
  b += ",\"hujan\":" + String(hujan ? "true" : "false");
  b += ",\"exhaust1On\":" + String(exh1 ? "true" : "false");
  b += ",\"exhaust2On\":" + String(exh2 ? "true" : "false") + "}";
  int c = http.POST(b);
  if (c == 200) {
    String r = http.getString();
    cloudOverride1 = ambilOverride(r, "exhaust1Override");
    cloudOverride2 = ambilOverride(r, "exhaust2Override");
  }
  Serial.print("[ingest] HTTP "); Serial.println(c);
  http.end();
}

void loop() {
  // ... baca sensor milik saya, hitung keluaran exh1/exh2 lokal (logika auto) ...
  // if (cloudOverride1 == "on") exh1 = true; else if (cloudOverride1 == "off") exh1 = false;
  // if (cloudOverride2 == "on") exh2 = true; else if (cloudOverride2 == "off") exh2 = false;
  // ... set relay: ACTIVE-LOW! digitalWrite(PIN_RELAY1, exh1 ? LOW : HIGH); ...
  unsigned long now = millis();
  if (WiFi.status() == WL_CONNECTED && now - lastIngest > 60000) {
    lastIngest = now;
    kirimIngest(suhu, hum, hujan, exh1, exh2);  // piggyback: perintah ikut di respons
  }
}
```

## 6. Cara verifikasi (tanpa saya)

1. Upload kode yang sudah diadaptasi → Serial menunjukkan `[ingest] HTTP 200` (tanpa key).
2. Buka `https://ngopi-smartdome.oxelmour.workers.dev/api/latest/dome-01` → angka + dua exhaust sama dengan Serial.
3. `POST /api/command/dome-01` dengan `{"exhaust1Override":"off","exhaust2Override":"off"}`
   (via Swagger `/docs`, "Try it out") → dalam ≤60 detik kipas mati meski sensor panas;
   kembalikan ke `"auto","auto"` setelah uji. **Selalu kirim KEDUA field** — mengirim satu saja
   membuat kanal lain kembali ke `auto`.
