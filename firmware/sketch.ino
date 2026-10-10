// NGOPI Smart Dome Dryer — firmware ESP32 (cloud, grill T3)
// DHT21 dalam D15 + luar D4, moisture GPIO36, relay D25+D26, LCD I2C SDA21/SCL22 addr 0x27
// Lib: "DHT sensor library for ESPx" (DHTesp) + "LiquidCrystal I2C". Tanpa ArduinoJson (JSON dirakit manual).
// ISI DULU 4 PLACEHOLDER di bawah: WIFI_SSID, WIFI_PASS, INGEST_KEY, kalibrasi 3 titik.
#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include "DHTesp.h"
#include <LiquidCrystal_I2C.h>

// ---------- PLACEHOLDER, WAJIB DIISI ----------
const char* WIFI_SSID = "NAMA_HOTSPOT_HP";
const char* WIFI_PASS = "PASSWORD_HOTSPOT";
const char* INGEST_KEY = "ISI_DARI_ingest-key.txt";  // JANGAN commit file berisi key ini
const char* WORKER_URL = "https://ngopi-smartdome.oxelmour.workers.dev";
const char* DEVICE_ID = "dome-01";
// Kalibrasi moisture 3 titik (baca Serial Monitor: celup kering, lembap, basah lalu catat raw):
const int RAW_DRY = 3200;  // udara kering  -> 0%
const int RAW_MID = 2000;  // kopi ~18%     -> 18%
const int RAW_WET = 900;   // rendam air    -> 34%

// ---------- Pin & waktu ----------
#define DHT_IN_PIN 15
#define DHT_OUT_PIN 4
#define MOIST_PIN 36
#define RELAY1_PIN 25
#define RELAY2_PIN 26
#define LCD_SDA 21
#define LCD_SCL 22
#define POST_EVERY 60000UL      // kirim ingest tiap 60 detik
#define CMD_POLL_EVERY 900000UL // poll command tiap 15 menit (fallback bila POST gagal terus)
#define WIFI_TIMEOUT 20000UL
// Relay 2ch optocoupler umumnya ACTIVE-LOW; kalau modulmu HIGH=nyala, ganti jadi HIGH:
#define RELAY_ON LOW
#define RELAY_OFF HIGH

DHTesp dhtIn, dhtOut;
LiquidCrystal_I2C lcd(0x27, 16, 2);
String cmdMode = "auto";  // auto | on | off (dari server, default auto)
unsigned long lastPost = 0, lastCmdPoll = 0, lastWifiTry = 0;
bool apMode = false;

float calibrateMoist(int raw) {
  float pct;
  if (raw >= RAW_MID)
    pct = (float)(RAW_DRY - raw) * 18.0 / (RAW_DRY - RAW_MID);          // 0..18
  else
    pct = 18.0 + (float)(RAW_MID - raw) * 16.0 / (RAW_MID - RAW_WET);   // 18..34
  return constrain(pct, 0, 60);
}

void setRelay(bool on) {
  digitalWrite(RELAY1_PIN, on ? RELAY_ON : RELAY_OFF);
  digitalWrite(RELAY2_PIN, on ? RELAY_ON : RELAY_OFF);
}

void lcdShow(float t, float h, float ka, bool exh, bool err) {
  lcd.clear();
  lcd.setCursor(0, 0);
  if (err) { lcd.print("SENSOR ERR"); }
  else { lcd.print("T:"); lcd.print(t, 1); lcd.print(" H:"); lcd.print(h, 0); }
  lcd.setCursor(0, 1);
  lcd.print("KA:"); lcd.print(ka, 1); lcd.print(exh ? " E:ON" : " E:OFF");
}

// Ambil {"override":"on|off|null","auto_mode":true,...} — cukup parse kasar tanpa lib JSON
void applyCommandPayload(const String& p) {
  if (p.indexOf("\"auto_mode\":true") >= 0) cmdMode = "auto";
  else if (p.indexOf("\"override\":\"on\"") >= 0) cmdMode = "on";
  else if (p.indexOf("\"override\":\"off\"") >= 0) cmdMode = "off";
  Serial.println("CMD mode=" + cmdMode);
}

bool postIngest(float tIn, float hIn, float tOut, float hOut, float ka) {
  if (WiFi.status() != WL_CONNECTED) return false;
  HTTPClient http;
  http.begin(String(WORKER_URL) + "/api/ingest");
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", "Bearer " + String(INGEST_KEY));
  char body[256];
  snprintf(body, sizeof(body),
    "{\"deviceId\":\"%s\",\"suhuIn\":%.1f,\"humIn\":%.1f,\"suhuOut\":%.1f,\"humOut\":%.1f,"
    "\"kadarAir\":%.1f,\"tsDevice\":%lu}",
    DEVICE_ID, tIn, hIn, tOut, hOut, ka, millis());
  int code = http.POST(body);
  String payload = http.getString();
  http.end();
  Serial.printf("POST %d %s\n", code, payload.c_str());
  if (code == 200) { applyCommandPayload(payload); return true; }
  return false;
}

void pollCommand() {
  if (WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  http.begin(String(WORKER_URL) + "/api/command/" + DEVICE_ID);
  int code = http.GET();
  if (code == 200) applyCommandPayload(http.getString());
  http.end();
}

void connectWifi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  unsigned long t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < WIFI_TIMEOUT) delay(500);
  if (WiFi.status() == WL_CONNECTED) {
    apMode = false;
    Serial.println("WIFI OK " + WiFi.localIP().toString());
  } else if (!apMode) {
    apMode = true;  // fallback: AP lokal, data di-drop sampai STA pulih
    WiFi.mode(WIFI_AP);
    WiFi.softAP("SmartDome-AP");
    Serial.println("AP SmartDome-AP aktif (offline, data di-drop)");
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(RELAY1_PIN, OUTPUT);
  pinMode(RELAY2_PIN, OUTPUT);
  setRelay(true);  // failsafe: exhaust NYALA saat boot
  dhtIn.setup(DHT_IN_PIN, DHTesp::DHT22);   // DHT21/AM2301 pakai protokol DHT22
  dhtOut.setup(DHT_OUT_PIN, DHTesp::DHT22);
  Wire.begin(LCD_SDA, LCD_SCL);
  lcd.init();
  lcd.backlight();
  lcd.print("NGOPI SmartDome");
  connectWifi();
}

void loop() {
  unsigned long now = millis();

  // WiFi putus -> coba sambung ulang tiap 30 dtk
  if (!apMode && WiFi.status() != WL_CONNECTED && now - lastWifiTry > 30000) {
    lastWifiTry = now;
    connectWifi();
  }

  if (now - lastPost >= POST_EVERY) {
    lastPost = now;
    TempAndHumidity dIn = dhtIn.getTempAndHumidity();
    TempAndHumidity dOut = dhtOut.getTempAndHumidity();
    int raw = analogRead(MOIST_PIN);
    Serial.printf("RAW moist=%d\n", raw);  // untuk kalibrasi 3 titik
    bool err = isnan(dIn.temperature) || isnan(dIn.humidity);
    float ka = calibrateMoist(raw);

    bool exh;
    if (err) exh = true;  // failsafe: sensor mati -> exhaust ON + SENSOR ERR
    else if (cmdMode == "on") exh = true;
    else if (cmdMode == "off") exh = false;
    else exh = (dIn.temperature > 40 || dIn.humidity > 70 || ka > 16);  // auto
    setRelay(exh);
    lcdShow(dIn.temperature, dIn.humidity, ka, exh, err);

    if (!postIngest(dIn.temperature, dIn.humidity, dOut.temperature, dOut.humidity, ka)) {
      Serial.println("POST gagal -> data di-drop (tanpa buffer)");
      // fallback: bila POST gagal terus, tetap poll command tiap 15 mnt
      if (now - lastCmdPoll >= CMD_POLL_EVERY) { lastCmdPoll = now; pollCommand(); }
    }
  }
  delay(1000);
}
