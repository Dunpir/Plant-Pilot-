// ===== LIBRARIES =====
#include <DHT.h>

// ===== PIN DEFINITIONS =====
#define MOISTURE_PIN 35
#define RELAY_PIN 26
#define DHT_PIN 4
#define TRIG_PIN 5
#define ECHO_PIN 18

// ===== DHT SETUP =====
#define DHTTYPE DHT11
DHT dht(DHT_PIN, DHTTYPE);

// ===== MOISTURE THRESHOLDS (COCOPEAT OPTIMIZED) =====
int dryThreshold = 2500;   // Above this → dry → pump ON
int wetThreshold = 2200;   // Below this → wet → pump OFF

// ===== SETUP =====
void setup() {
  Serial.begin(115200);

  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, HIGH); // Pump OFF initially

  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);

  dht.begin();

  Serial.println("SMART PLANT SYSTEM STARTED");
}

// ===== ULTRASONIC FUNCTION =====
float getDistance() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);

  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  long duration = pulseIn(ECHO_PIN, HIGH);
  float distance = duration * 0.034 / 2;

  return distance;
}

// ===== LOOP =====
void loop() {

  // ===== 1. READ MOISTURE =====
  int moistureValue = analogRead(MOISTURE_PIN);

  Serial.print("Moisture: ");
  Serial.println(moistureValue);

  // ===== 2. SMART PUMP CONTROL (NO FLICKERING) =====
  if (moistureValue > dryThreshold) {
    Serial.println("Dry Cocopeat → Pump ON");
    digitalWrite(RELAY_PIN, LOW);   // ON (Active LOW)
  } 
  else if (moistureValue < wetThreshold) {
    Serial.println("Soil Wet → Pump OFF");
    digitalWrite(RELAY_PIN, HIGH);  // OFF
  } 
  else {
    Serial.println("Soil Optimal → No Change");
  }

  // ===== 3. READ DHT11 =====
  float temp = dht.readTemperature();
  float hum = dht.readHumidity();

  if (isnan(temp) || isnan(hum)) {
    Serial.println("DHT ERROR");
  } else {
    Serial.print("Temp: ");
    Serial.print(temp);
    Serial.print(" °C | Humidity: ");
    Serial.print(hum);
    Serial.println(" %");
  }

  // ===== 4. READ ULTRASONIC =====
  float distance = getDistance();

  Serial.print("Water Level Distance: ");
  Serial.print(distance);
  Serial.println(" cm");

  if (distance > 20) {
    Serial.println("⚠️ Tank LOW");
  }

  Serial.println("-----------------------------");

  delay(2000);
}
