// ============================================================
// MODE MANUAL — Smart Dome Dryer (tanpa WiFi/cloud)
// Hujan  → stop kontak (exhaust) MATI + bel cepat
// Cerah  → stop kontak NYALA, bel senyap
// Firmware utama (cloud + DHT + 2 relay + otonomi) lihat sketch.ino (issue #4).
// ============================================================

#define RAIN_PIN 34          // raindrop analog (ADC1, input-only)
#define STOP_KONTAK_PIN 5    // relay stop kontak exhaust
#define BUZZER_PIN 27

// Ambang ADC 12-bit: nilaiAir < batasHujan => hujan.
// 2000 = hasil tes lapangan (kondisi normal harus terbaca cerah).
int batasHujan = 2000;

unsigned long waktuBuzzer = 0;
bool buzzerNyala = false;

void setup() {
  Serial.begin(115200);
  pinMode(STOP_KONTAK_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);

  // TES HARDWARE: relay HIGH 1 detik saat alat baru dinyalakan
  digitalWrite(STOP_KONTAK_PIN, HIGH);
  delay(1000);
}

void loop() {
  int nilaiAir = analogRead(RAIN_PIN);
  bool adaHujan = nilaiAir < batasHujan;

  if (adaHujan) {
    // KONDISI HUJAN: stop kontak LANGSUNG MATI (LOW)
    digitalWrite(STOP_KONTAK_PIN, LOW);

    // Bel pola cepat: nyala 200ms, senyap 800ms
    if (millis() - waktuBuzzer >= (buzzerNyala ? 200 : 800)) {
      waktuBuzzer = millis();
      buzzerNyala = !buzzerNyala;
      digitalWrite(BUZZER_PIN, buzzerNyala ? HIGH : LOW);
    }
  } else {
    // KONDISI CERAH: stop kontak LANGSUNG NYALA (HIGH)
    digitalWrite(STOP_KONTAK_PIN, HIGH);

    buzzerNyala = false;
    digitalWrite(BUZZER_PIN, LOW);
  }

  // Status cepat ke Serial (data log saat cek alat)
  Serial.printf("Nilai Sensor Air: %d | D%d: %s (%s)\n",
                nilaiAir, STOP_KONTAK_PIN,
                adaHujan ? "LOW" : "HIGH",
                adaHujan ? "HUJAN" : "CERAH");

  delay(200);
}
