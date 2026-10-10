// NGOPI Smart Dome Dryer - salinan persis tab Wokwi "dad" (project 477033578213642241)
// Firmware lokal (tanpa cloud): 2x DHT + LCD I2C + 2x exhaust LED + potensio moisture
// Pin: DHT-dalam D15, DHT-luar D4, moisture VP/36, EXH D25+D26, LCD SDA21/SCL22 addr 0x27
// Lib Wokwi: DHT sensor library for ESPx + LiquidCrystal I2C
#include "DHTesp.h"
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#define DHT1_PIN 15
#define DHT2_PIN 4
#define MOIST_PIN 36
#define EXH1_PIN 25
#define EXH2_PIN 26
DHTesp dht1, dht2;
LiquidCrystal_I2C lcd(0x27, 16, 2);
void setup() {
  Serial.begin(115200);
  pinMode(EXH1_PIN, OUTPUT);
  pinMode(EXH2_PIN, OUTPUT);
  dht1.setup(DHT1_PIN, DHTesp::DHT22);
  dht2.setup(DHT2_PIN, DHTesp::DHT22);
  Wire.begin(21, 22);
  lcd.begin(16, 2);
  lcd.backlight();
  lcd.print("NGOPI SmartDome");
  Serial.println("BOOT OK - NGOPI");
}
void loop() {
  TempAndHumidity d1 = dht1.getTempAndHumidity();
  int raw = analogRead(MOIST_PIN);
  float kadar = map(raw, 0, 4095, 8, 30);
  bool on = (d1.temperature > 40 || d1.humidity > 70 || kadar > 16);
  digitalWrite(EXH1_PIN, on ? HIGH : LOW);
  digitalWrite(EXH2_PIN, on ? HIGH : LOW);
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("T:");
  lcd.print(d1.temperature, 1);
  lcd.print(" H:");
  lcd.print(d1.humidity, 0);
  lcd.setCursor(0, 1);
  lcd.print("KA:");
  lcd.print(kadar, 1);
  lcd.print(on ? " E:ON" : " E:OFF");
  Serial.print("T:");
  Serial.print(d1.temperature, 1);
  Serial.print(" H:");
  Serial.print(d1.humidity, 1);
  Serial.print(" KA:");
  Serial.print(kadar, 1);
  Serial.println(on ? " E:ON" : " E:OFF");
  delay(2000);
}
