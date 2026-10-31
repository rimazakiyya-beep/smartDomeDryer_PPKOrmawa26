// ============================================================
// NGOPI Smart Dome Dryer — SIMPLE (contract v6, 1 relay)
// - DHT22 (GPIO4) + raindrop analog (GPIO34) + relay (GPIO5) + buzzer (GPIO27)
// - AUTO: lembab>70/67 hysteresis ATAU suhu>50/48; hujan <2000 → MATI + bel
// - Cloud v6: ingest 60s (tanpa auth) + piggyback command; poll command 15s
// - Tanpa OLED/kalibrasi/LED indikator — versi penuh lihat git history
// ============================================================

#include "DHT.h"
#include <WiFi.h>
#include <HTTPClient.h>

const char* WIFI_SSID = "Kmpngg";
const char* WIFI_PASS = "123456781";
const char* WORKER_BASE = "https://ngopi-smartdome.oxelmour.workers.dev";
const char* DEVICE_ID = "dome-01";

#define DHTPIN 4
#define RAIN_PIN 34
#define RELAY_PIN 5
#define BUZZER_PIN 27
#define RELAY_AKTIF_LOW false

#define NYALA_LEMBAB 70.0
#define MATI_LEMBAB 67.0
#define NYALA_SUAHU 50.0
#define MATI_SUAHU 48.0
#define BATAS_HUJAN 2000

const unsigned long POST_EVERY = 60000;
const unsigned long CMD_POLL_EVERY = 15000;
const unsigned long WIFI_RETRY_EVERY = 30000;
const long BUZZ_BUNYI = 200, BUZZ_JEDA = 800;

DHT dht(DHTPIN, DHT22);
bool exhaustOn = false, autoOn = false, adaHujan = false;
String override1 = "auto", override2 = "auto";
float suhu = 0, hum = 0;
unsigned long lastIngest = 0, lastCmd = 0, lastWifiTry = 0, waktuBuzzer = 0;
bool buzzerNyala = false;

void setRelay(bool nyala) {
  digitalWrite(RELAY_PIN, RELAY_AKTIF_LOW ? !nyala : nyala);
}

String ambilString(String json, const char* kunci) {
  int i = json.indexOf(String("\"") + kunci + "\"");
  if (i < 0) return "";
  int c = json.indexOf(":", i);
  if (c < 0) return "";
  int a = json.indexOf("\"", c + 1);
  if (a < 0) return "";
  int b = json.indexOf("\"", a + 1);
  if (b < 0) return "";
  return json.substring(a + 1, b);
}

void terapkanCommand(String resp) {
  if (resp.length() == 0) return;
  String o1 = ambilString(resp, "exhaust1Override");
  String o2 = ambilString(resp, "exhaust2Override");
  if (o1.length()) override1 = o1;
  if (o2.length()) override2 = o2;
}

void setup() {
  Serial.begin(115200);
  pinMode(RELAY_PIN, OUTPUT);
  setRelay(true);
  delay(1000);  // tes hardware 1 detik saat boot
  setRelay(false);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);

  dht.begin();
  analogReadResolution(12);
  analogSetPinAttenuation(RAIN_PIN, ADC_11db);

  WiFi.begin(WIFI_SSID, WIFI_PASS);
  int c = 0;
  while (WiFi.status() != WL_CONNECTED && c++ < 10) {
    delay(500);
    Serial.print(".");
  }
  Serial.println();
}

void loop() {
  unsigned long now = millis();

  // --- BACA SENSOR ---
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  bool dhtOK = !(isnan(t) || isnan(h));
  if (dhtOK) { suhu = t; hum = h; }
  bool dhtBacaOK = dhtOK;

  int nilaiAir = analogRead(RAIN_PIN);
  adaHujan = nilaiAir < BATAS_HUJAN;

  // --- AUTO LOKAL ---
  if (!dhtOK) autoOn = false;
  else if (hum > NYALA_LEMBAB || suhu > NYALA_SUAHU) autoOn = true;
  else if (hum < MATI_LEMBAB && suhu < MATI_SUAHU) autoOn = false;
  if (adaHujan) autoOn = false;

  // --- CLOUD: poll + ingest (override menimpa auto) ---
  if (WiFi.status() != WL_CONNECTED && now - lastWifiTry > WIFI_RETRY_EVERY) {
    lastWifiTry = now;
    WiFi.reconnect();
  }
  if (WiFi.status() == WL_CONNECTED && now - lastCmd > CMD_POLL_EVERY) {
    lastCmd = now;
    HTTPClient http;
    http.setTimeout(8000);
    http.begin(String(WORKER_BASE) + "/api/command/" + DEVICE_ID);
    if (http.GET() == 200) terapkanCommand(http.getString());
    http.end();
  }
  if (WiFi.status() == WL_CONNECTED && now - lastIngest > POST_EVERY) {
    lastIngest = now;
    HTTPClient http;
    http.setTimeout(8000);
    http.begin(String(WORKER_BASE) + "/api/ingest");
    http.addHeader("Content-Type", "application/json");
    String b = String("{\"deviceId\":\"") + DEVICE_ID + "\",\"suhuDalam\":" +
               String(suhu, 1) + ",\"humDalam\":" + String(hum, 1) +
               ",\"hujan\":" + (adaHujan ? "true" : "false") +
               ",\"exhaust1On\":" + (exhaustOn ? "true" : "false") +
               ",\"exhaust2On\":" + (exhaustOn ? "true" : "false") + "}";
    int code = http.POST(b);
    Serial.print("[ingest] HTTP "); Serial.println(code);
    if (code == 200) terapkanCommand(http.getString());
    http.end();
  }

  // --- OVERRIDE + RELAY ---
  if (override1 == "on" || override2 == "on") exhaustOn = true;
  else if (override1 == "off" || override2 == "off") exhaustOn = false;
  else exhaustOn = autoOn;
  setRelay(exhaustOn);

  // --- BUZZER saat hujan ---
  if (adaHujan) {
    long durasi = buzzerNyala ? BUZZ_BUNYI : BUZZ_JEDA;
    if (now - waktuBuzzer >= durasi) {
      waktuBuzzer = now;
      buzzerNyala = !buzzerNyala;
      digitalWrite(BUZZER_PIN, buzzerNyala ? HIGH : LOW);
    }
  } else {
    buzzerNyala = false;
    digitalWrite(BUZZER_PIN, LOW);
  }

  Serial.printf("Air=%d %s | Suhu=%.1fC Lem=%.1f %s | Exh=%s | Mode=%s/%s | WiFi=%d\n",
                nilaiAir, adaHujan ? "HUJAN" : "CERAH", suhu, hum, dhtBacaOK ? "OK" : "ERR",
                exhaustOn ? "ON" : "OFF", override1.c_str(), override2.c_str(),
                WiFi.status() == WL_CONNECTED);

  delay(200);
}
