#include <WiFi.h>
#include <HTTPClient.h>

// 1. Wi-Fi & SENTINEL Backend Configuration
const char* WIFI_SSID = "BABIA HOME FIBER";
const char* WIFI_PASSWORD = "babia@niksur123";
const char* SERVER_URL = "http://192.168.100.68:8000/v1/iot/water-level"; // Your PC's Wi-Fi IPv4
const char* IOT_API_KEY = "sentinel-iot-2026";                             // Must match SENTINEL_IOT_API_KEY on backend
const char* SENSOR_ID = "esp32-ultrasonic-1";
const char* SENSOR_LOCATION = "Main Waterway Sensor";

// 2. Ultrasonic Sensor Pins (HC-SR04 / JSN-SR04T)
const int TRIG_PIN = 5;
const int ECHO_PIN = 18;

// 3. Detection & Anti-False-Positive Settings
const float ALERT_THRESHOLD_CM = 100.0;        // <= 100 cm starts detection timer
const unsigned long SUSTAINED_DELAY_MS = 5000; // Must stay detected for 5 seconds before sending
const unsigned long HEARTBEAT_MS = 15000;      // Periodic status update when alert is active

unsigned long detectionStartMs = 0;
unsigned long lastSendMs = 0;
String lastSentLevel = "none";

float readSingleDistanceCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  unsigned long duration = pulseIn(ECHO_PIN, HIGH, 30000); // 30ms timeout (~5m max)
  if (duration == 0) return -1.0;
  return (duration * 0.0343f) / 2.0f;
}

float readFilteredDistanceCm() {
  float samples[5];
  int valid = 0;
  for (int i = 0; i < 5; i++) {
    float d = readSingleDistanceCm();
    if (d >= 2.0 && d <= 400.0) {
      samples[valid++] = d;
    }
    delay(40);
  }
  if (valid == 0) return -1.0;

  for (int i = 0; i < valid - 1; i++) {
    for (int j = i + 1; j < valid; j++) {
      if (samples[j] < samples[i]) {
        float tmp = samples[i];
        samples[i] = samples[j];
        samples[j] = tmp;
      }
    }
  }
  return samples[valid / 2];
}

String classifyLevel(float distanceCm) {
  if (distanceCm <= 30.0) return "red";
  if (distanceCm <= 60.0) return "orange";
  if (distanceCm <= ALERT_THRESHOLD_CM) return "yellow";
  return "none";
}

void ensureWifiConnected() {
  if (WiFi.status() == WL_CONNECTED) return;
  Serial.print("Reconnecting to Wi-Fi");
  WiFi.disconnect();
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 10000) {
    delay(500);
    Serial.print(".");
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\nWi-Fi reconnected! IP: " + WiFi.localIP().toString());
  } else {
    Serial.println("\nWi-Fi reconnect failed, will retry.");
  }
}

void sendReading(float distanceCm, unsigned long sustainedMs) {
  ensureWifiConnected();
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.setTimeout(4000);
  http.begin(SERVER_URL);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-IoT-Key", IOT_API_KEY);

  String payload = "{";
  payload += "\"sensor_id\":\"" + String(SENSOR_ID) + "\",";
  payload += "\"distance_cm\":" + String(distanceCm, 1) + ",";
  payload += "\"sustained_ms\":" + String(sustainedMs) + ",";
  payload += "\"location\":\"" + String(SENSOR_LOCATION) + "\"";
  payload += "}";

  int httpCode = http.POST(payload);
  Serial.printf("POST %s -> HTTP %d (distance=%.1f cm, sustained=%lu ms)\n",
                SERVER_URL, httpCode, distanceCm, sustainedMs);
  if (httpCode <= 0) {
    Serial.printf("HTTP error: %s\n", http.errorToString(httpCode).c_str());
  } else if (httpCode >= 400) {
    Serial.println("Server response: " + http.getString());
  }
  http.end();
}

void setup() {
  Serial.begin(115200);
  delay(300);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  digitalWrite(TRIG_PIN, LOW);

  WiFi.mode(WIFI_STA);
  WiFi.disconnect(true);
  delay(200);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to Wi-Fi");
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 15000) {
    delay(500);
    Serial.print(".");
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\nWi-Fi connected! ESP32 IP: " + WiFi.localIP().toString());
  } else {
    Serial.printf("\nWi-Fi not connected yet (status=%d). Continuing and retrying in loop...\n", WiFi.status());
  }
}

void loop() {
  unsigned long now = millis();
  float distanceCm = readFilteredDistanceCm();

  if (distanceCm < 0) {
    Serial.println("Ultrasonic out of range / no echo (>400 cm or check TRIG/ECHO wiring)");
    if (detectionStartMs != 0) {
      detectionStartMs = 0;
      Serial.println("Timer reset (no echo).");
    }
    if (lastSentLevel != "none") {
      sendReading(400.0, 0);
      lastSentLevel = "none";
      lastSendMs = now;
    }
    delay(500);
    return;
  }

  String level = classifyLevel(distanceCm);

  if (level != "none") {
    if (detectionStartMs == 0) {
      detectionStartMs = now;
      Serial.printf("Detected %.1f cm [%s] — waiting 5.0s to confirm...\n", distanceCm, level.c_str());
    }

    unsigned long sustainedMs = now - detectionStartMs;
    Serial.printf("Distance: %.1f cm | Level: %s | Sustained: %.1fs / 5.0s\n",
                  distanceCm, level.c_str(), sustainedMs / 1000.0f);

    if (sustainedMs >= SUSTAINED_DELAY_MS) {
      bool levelChanged = (level != lastSentLevel);
      bool heartbeatDue = (now - lastSendMs) >= HEARTBEAT_MS;

      if (levelChanged || heartbeatDue) {
        sendReading(distanceCm, sustainedMs);
        lastSentLevel = level;
        lastSendMs = now;
      }
    }
  } else {
    Serial.printf("Distance: %.1f cm | Level: safe\n", distanceCm);
    if (detectionStartMs != 0) {
      Serial.println("Returned to safe range — confirmation timer reset.");
      detectionStartMs = 0;
    }
    if (lastSentLevel != "none" || (now - lastSendMs) >= HEARTBEAT_MS) {
      sendReading(distanceCm, 0);
      lastSentLevel = "none";
      lastSendMs = now;
    }
  }

  delay(500);
}
