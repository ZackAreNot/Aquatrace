/*
 * AquaTrace — first hardware prototype (ESP32 DevKit V1)
 *
 * Chain: WiFi -> NTP -> TLS (CA-verified) -> EMQX Cloud Serverless :8883
 * Device: AQ-ESP32-01. Standby heartbeats every 10 s; on START command,
 * streams TDS/pH/temperature every 5 s to the platform, OLED shows live
 * values; FINISH returns to standby.
 *
 * Wiring (ESP32 DevKit V1):
 *   TDS sensor A        -> GPIO34 (ADC1, input-only)
 *   pH PO via 15k/10k   -> GPIO35 (ADC1, input-only; divider: PO-15k-pin, 10k to GND)
 *   DS18B20 data        -> GPIO16 + 4.7k pull-up to 3V3
 *   OLED SDA            -> GPIO18
 *   OLED SCL            -> GPIO17
 *   Slide switch COM    -> GPIO33 (INPUT_PULLUP); A terminal -> GND, B unconnected
 *   TDS VCC/GND, DS18B20 VCC/GND, OLED VCC -> 3V3 rail; pH board VCC -> 5V (VIN)
 *
 * Build & flash:
 *   arduino-cli compile --fqbn esp32:esp32:esp32 aquatrace_proto1
 *   arduino-cli upload  --fqbn esp32:esp32:esp32 -p /dev/ttyUSB0 aquatrace_proto1
 *   arduino-cli monitor -p /dev/ttyUSB0 -c baudrate=115200
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <OneWire.h>
#include <DallasTemperature.h>

#include "secrets.h"
#include "ca_cert.h"

// ---------- pin map (change here, not below) ----------
constexpr int PIN_TDS_ADC  = 34; // ADC1_CH6, input-only
constexpr int PIN_PH_ADC   = 32; // ADC1_CH4 — Wi-Fi-safe (GPIO4 is ADC2: reads 0 with Wi-Fi on)
constexpr int PIN_DS18B20  = 16;
constexpr int PIN_SWITCH  = 33;  // INPUT_PULLUP; LOW when slider at A
constexpr int PIN_SDA     = 18;
constexpr int PIN_SCL     = 17;

// ---------- network / device identity ----------
const char* MQTT_HOST = "me59aaae.ala.asia-southeast1.emqxsl.com";
const int   MQTT_PORT = 8883;
const char* DEVICE_ID = "AQ-ESP32-01";
const char* FIRMWARE_VERSION = "aquatrace-1.0.0";

constexpr unsigned long HEARTBEAT_INTERVAL_MS = 10000; // PRD: 10 s
constexpr unsigned long DIAG_INTERVAL_MS = 3000;        // standby bench view
constexpr unsigned long TELEMETRY_INTERVAL_MS = 5000;  // PRD: 5 s
constexpr unsigned long WIFI_RETRY_MS = 15000;
constexpr unsigned long MQTT_RETRY_MS = 5000;
constexpr uint8_t OLED_ADDR = 0x3C;

// ---------- pH calibration (set after buffer-solution calibration) ----------
// Divider maps pH-4502C PO (0..5 V) to the pin at 10k/(15k+10k) = 0.40x.
// Measure and update these two with pH 6.86 and pH 4.00 buffer solutions:
// Model: pH = PH_SLOPE_PER_VOLT * pinVolt + PH_CAL_OFFSET
// (same math as the bench test; constants from the trimmer + buffer session)
float PH_CAL_OFFSET = 21.34;  // reference starting point — set after 6.86 buffer
float PH_SLOPE_PER_VOLT = -5.70;    // reference starting point — verify with 4.00 buffer

// ---------- TDS reference voltage for DFRobot SEN0244-style compensation ----------
constexpr float TDS_REF_VOLTAGE = 3300.0; // ADC full-scale mV (analogReadMilliVolts is calibrated anyway)

WiFiClientSecure tlsClient;
PubSubClient mqtt(tlsClient);
Adafruit_SSD1306 oled(128, 64, &Wire, -1);
OneWire oneWire(PIN_DS18B20);
DallasTemperature ds18b20(&oneWire);

String activeSession = "";
uint32_t seq = 0;
bool sampling = false;

unsigned long lastHeartbeat = 0;
unsigned long lastTelemetry = 0;
unsigned long lastDiag = 0;
unsigned long lastWifiAttempt = 0;
unsigned long lastMqttAttempt = 0;
unsigned long switchLowSince = 0;

String topicFor(const char* kind) {
  return String("aquatrace/") + DEVICE_ID + "/" + kind;
}

String extractJsonString(const String& json, const char* key) {
  String needle = String("\"") + key + "\":\"";
  int start = json.indexOf(needle);
  if (start < 0) return "";
  start += needle.length();
  int end = json.indexOf('"', start);
  if (end < 0) return "";
  return json.substring(start, end);
}

void oledShow(const char* line1, const char* line2 = "", const char* line3 = "", const char* line4 = "") {
  oled.clearDisplay();
  oled.setTextSize(1);
  oled.setTextColor(SSD1306_WHITE);
  oled.setCursor(0, 0);
  oled.println(line1);
  oled.setCursor(0, 18);
  oled.println(line2);
  oled.setCursor(0, 34);
  oled.println(line3);
  oled.setCursor(0, 50);
  oled.println(line4);
  oled.display();
}

void publishStatus() {
  String payload = String("{\"connectionStatus\":\"online\",\"firmwareVersion\":\"") +
                   FIRMWARE_VERSION + "\"}";
  mqtt.publish(topicFor("status").c_str(), payload.c_str(), true);
  Serial.println("[MQTT] heartbeat sent");
}

void ackCommand(const String& commandId, const char* result) {
  String ack = String("{\"commandId\":\"") + commandId +
               String("\",\"result\":\"") + result + String("\"}");
  mqtt.publish(topicFor("ack").c_str(), ack.c_str());
  Serial.println("[ACK] " + ack);
}

String isoTimestamp() {
  time_t now = time(nullptr);
  struct tm t;
  gmtime_r(&now, &t);
  char buf[25];
  strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%SZ", &t);
  return String(buf);
}

// ---------- sensor reads ----------
float readTemperatureC() {
  ds18b20.requestTemperatures();
  float c = ds18b20.getTempCByIndex(0);
  if (c == DEVICE_DISCONNECTED_C || c < -55.0 || c > 125.0) {
    Serial.println("[TDS] DS18B20 disconnected or out of range");
    return NAN;
  }
  return c;
}

// Median-of-N in millivolts to reject spikes, then DFRobot-style conversion
// with temperature compensation.
float readTdsMv() {
  const int SAMPLES = 15;
  int readings[SAMPLES];
  for (int i = 0; i < SAMPLES; i++) {
    readings[i] = analogReadMilliVolts(PIN_TDS_ADC);
    delay(2);
  }
  for (int i = 0; i < SAMPLES - 1; i++) {
    for (int j = i + 1; j < SAMPLES; j++) {
      if (readings[j] < readings[i]) {
        int t = readings[i];
        readings[i] = readings[j];
        readings[j] = t;
      }
    }
  }
  return readings[SAMPLES / 2];
}

float readTdsPpm(float tempC, float medianMv) {
  float compensation = (tempC == tempC) ? (1.0 + 0.02 * (tempC - 25.0)) : 1.0;
  float compensatedMv = medianMv / compensation;
  float compensationVoltage = compensatedMv / 1000.0;

  float ec = (133.42 * pow(compensationVoltage, 3)
              - 255.86 * pow(compensationVoltage, 2)
              + 852.39 * compensationVoltage);
  float tds = ec * 0.5;
  if (tds < 0) tds = 0;
  return tds;
}

// Median-of-6 filter (reference recipe): sample 10, sort,
// drop 2 lowest + 2 highest, average the middle 6.
float readPhVolt() {
  int buffer_arr[10];
  for (int i = 0; i < 10; i++) {
    buffer_arr[i] = analogRead(PIN_PH_ADC);
    delay(30);
  }
  for (int i = 0; i < 9; i++) {
    for (int j = i + 1; j < 10; j++) {
      if (buffer_arr[i] > buffer_arr[j]) {
        int t = buffer_arr[i];
        buffer_arr[i] = buffer_arr[j];
        buffer_arr[j] = t;
      }
    }
  }
  long sum = 0;
  for (int i = 2; i < 8; i++) sum += buffer_arr[i];
  return (sum / 6.0) * (3.3 / 4095.0);
}

float voltToPh(float volt) {
  float ph = PH_SLOPE_PER_VOLT * volt + PH_CAL_OFFSET;
  if (ph < 0.0) ph = 0.0;
  if (ph > 14.0) ph = 14.0;
  Serial.printf("[PH] pin %.3f V -> pH %.2f\n", volt, ph);
  return ph;
}

void publishTelemetry() {
  float tempC = readTemperatureC();
  float tds = readTdsPpm(tempC, readTdsMv());
  float ph = voltToPh(readPhVolt());
  bool tempOk = tempC == tempC;

  const char* tempQuality = tempOk ? "valid" : "fault";
  const char* phQuality = "valid";
  const char* tdsQuality = "valid";

  seq += 1;
  char payload[280];
  if (tempOk) {
    snprintf(payload, sizeof(payload),
             "{\"sessionId\":\"%s\",\"seq\":%lu,\"measuredAt\":\"%s\","
             "\"ph\":%.2f,\"tdsPpm\":%.1f,\"temperatureC\":%.2f,"
             "\"quality\":{\"ph\":\"%s\",\"tds\":\"%s\",\"temperature\":\"%s\"}}",
             activeSession.c_str(), (unsigned long)seq, isoTimestamp().c_str(),
             ph, tds, tempC, phQuality, tdsQuality, tempQuality);
  } else {
    snprintf(payload, sizeof(payload),
             "{\"sessionId\":\"%s\",\"seq\":%lu,\"measuredAt\":\"%s\","
             "\"ph\":%.2f,\"tdsPpm\":%.1f,\"temperatureC\":null,"
             "\"quality\":{\"ph\":\"%s\",\"tds\":\"%s\",\"temperature\":\"fault\"}}",
             activeSession.c_str(), (unsigned long)seq, isoTimestamp().c_str(),
             ph, tds, phQuality, tdsQuality);
  }
  Serial.println(tempOk ? "[DATA] seq published" : "[DATA] temp FAULT: published with quality flag");
  mqtt.publish(topicFor("data").c_str(), payload);
  Serial.printf("[DATA] seq=%lu T=%.2fC TDS=%.1f ppm pH=%.2f\n",
                (unsigned long)seq, tempC, tds, ph);

  char l2[22], l3[22], l4[22];
  snprintf(l2, sizeof(l2), "pH      %.2f", ph);
  snprintf(l3, sizeof(l3), "TDS   %.0f ppm", tds);
  if (tempOk) snprintf(l4, sizeof(l4), "Temp  %.2f C", tempC);
  else        snprintf(l4, sizeof(l4), "Temp  FAULT");
  oledShow(("SAMPLING " + activeSession).c_str(), l2, l3, l4);
}

// ---------- command handling ----------
void publishDiagnostics() {
  float tempC = readTemperatureC();
  float tdsMv = readTdsMv();
  float phVolt = readPhVolt();
  float tds = readTdsPpm(tempC, tdsMv);
  float ph = voltToPh(phVolt);

  char payload[220];
  snprintf(payload, sizeof(payload),
           "{\"phMv\":%.0f,\"tdsMv\":%.0f,\"temperatureC\":%.2f,"
           "\"computedPh\":%.2f,\"computedTdsPpm\":%.1f}",
           phVolt * 1000.0, tdsMv, tempC == tempC ? tempC : -999.0, ph, tds);
  mqtt.publish(topicFor("diag").c_str(), payload);
  Serial.printf("[DIAG] pH %.0fmV TDS %.0fmV T %.2fC\n", phVolt * 1000.0, tdsMv,
                tempC == tempC ? tempC : -999.0);

  char l2[22], l3[22], l4[22];
  snprintf(l2, sizeof(l2), "pH    %.2f", ph);
  snprintf(l3, sizeof(l3), "TDS %4.0f ppm", tds);
  if (tempC == tempC) snprintf(l4, sizeof(l4), "Temp %.2f C", tempC);
  else                snprintf(l4, sizeof(l4), "Temp FAULT");
  oledShow("AquaTrace standby", l2, l3, l4);
}

void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  String message;
  message.reserve(length);
  for (unsigned int i = 0; i < length; i++) message += (char)payload[i];
  Serial.println("[CMD] " + message);

  String commandId = extractJsonString(message, "commandId");
  String action = extractJsonString(message, "action");
  String sessionId = extractJsonString(message, "sessionId");
  if (commandId.length() == 0) return;

  if (action == "START") {
    if (sampling) {
      ackCommand(commandId, "failed");
      return;
    }
    activeSession = sessionId;
    seq = 0;
    sampling = true;
    ackCommand(commandId, "accepted");
    oledShow("Session started", activeSession.c_str(), "", "Sampling...");
    return;
  }
  if (action == "FINISH") {
    ackCommand(commandId, "completed");
    sampling = false;
    activeSession = "";
    oledShow("Session ended", "Standby", "", "");
    return;
  }
  if (action == "ACTUATOR_DRAIN") {
    ackCommand(commandId, "completed");
    oledShow("Drain triggered", "", "", "");
    return;
  }
  if (action == "SYNC") {
    ackCommand(commandId, "completed");
    return;
  }
  ackCommand(commandId, "failed");
}

// ---------- connectivity (proven in the connection-validation sketch) ----------
void connectWiFi() {
  static bool wasConnected = false;
  bool connected = WiFi.status() == WL_CONNECTED;
  if (connected != wasConnected) {
    wasConnected = connected;
    if (connected) {
      Serial.print("[WIFI] connected, IP ");
      Serial.println(WiFi.localIP());
      oledShow("WiFi connected", WiFi.localIP().toString().c_str(), "", "");
    }
  }
  if (connected) return;
  if (millis() - lastWifiAttempt < WIFI_RETRY_MS) return;
  lastWifiAttempt = millis();

  Serial.printf("[WIFI] connecting to %s (prev status=%d) ...\n", WIFI_SSID, WiFi.status());
  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  delay(100);
  WiFi.scanNetworks();
  while (WiFi.scanComplete() < 0) delay(50);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}

void syncTime() {
  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  Serial.print("[TIME] waiting for NTP");
  unsigned long started = millis();
  int ticks = 0;
  while (time(nullptr) < 2000000000 && millis() - started < 20000) {
    delay(500);
    Serial.print(".");
    ticks++;
    // SNTP can miss its first exchanges right after DHCP; re-kick every 5 s
    if (ticks % 10 == 0) {
      configTime(0, 0, "pool.ntp.org", "time.nist.gov");
      Serial.print("(retry)");
    }
  }
  Serial.println();
  time_t now = time(nullptr);
  if (now >= 2000000000) {
    Serial.print("[TIME] NTP synced: ");
    Serial.println(ctime(&now));
  } else {
    Serial.println("[TIME] NTP not synced in 20 s; SNTP keeps retrying in background");
  }
}

void connectMQTT() {
  if (mqtt.connected()) return;
  if (millis() - lastMqttAttempt < MQTT_RETRY_MS) return;
  lastMqttAttempt = millis();

  String clientId = String("esp32-") + DEVICE_ID;
  String offlineWill = "{\"connectionStatus\":\"offline\"}";

  Serial.printf("[MQTT] connecting to %s:%d ...\n", MQTT_HOST, MQTT_PORT);
  if (mqtt.connect(clientId.c_str(), MQTT_USERNAME, MQTT_PASSWORD,
                   topicFor("status").c_str(), 1, true, offlineWill.c_str())) {
    Serial.println("[MQTT] connected");
    mqtt.subscribe(topicFor("command").c_str(), 1);
    Serial.println("[MQTT] subscribed: " + topicFor("command"));
    oledShow("AquaTrace online", DEVICE_ID, "Standby", "");
    publishStatus();
  } else {
    Serial.printf("[MQTT] connect failed, rc=%d, will retry\n", mqtt.state());
  }
}

void handleSwitch() {
  // Slider at A (LOW) while sampling = operator hold/pause: stop telemetry.
  // The session is ended properly from the UI; this is a local safety stop,
  // so the backend will mark the session disconnected if telemetry stops.
  bool low = digitalRead(PIN_SWITCH) == LOW;
  if (low && sampling) {
    sampling = false;
    Serial.println("[SW] switch LOW: local pause (session must be finished from UI)");
    oledShow("PAUSED locally", activeSession.c_str(), "", "Finish in UI");
  }
}

void setup() {
  Serial.begin(115200);
  delay(2000);
  Serial.println("\n=== AquaTrace firmware 1.0.0 — ESP32 DevKit V1 ===");
  Serial.printf("[BOOT] firmware %s, reset reason %d\n", FIRMWARE_VERSION, (int)esp_reset_reason());

  pinMode(PIN_SWITCH, INPUT_PULLUP);
  analogReadResolution(12);

  Wire.begin(PIN_SDA, PIN_SCL);
  bool oledOk = oled.begin(SSD1306_SWITCHCAPVCC, OLED_ADDR) ||
                oled.begin(SSD1306_SWITCHCAPVCC, 0x3D);
  if (!oledOk) {
    Serial.println("[OLED] init failed at 0x3C and 0x3D — scanning I2C bus:");
    for (uint8_t addr = 1; addr < 127; addr++) {
      Wire.beginTransmission(addr);
      if (Wire.endTransmission() == 0) {
        Serial.printf("       found device at 0x%02X\n", addr);
      }
    }
    Serial.println("       (nothing found = SDA/SCL wiring; found but init fails = SH1106 chip, needs Adafruit SH110X library)");
  } else {
    oledShow("AquaTrace proto1", DEVICE_ID, "Booting...", "");
  }

  ds18b20.begin();

  // Block until Wi-Fi is genuinely connected: NTP needs the network up,
  // and MQTT TLS needs NTP (cert date validation). loop() takes over
  // reconnection duties with the non-blocking path after boot.
  connectWiFi();
  Serial.print("[BOOT] waiting for WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
    connectWiFi(); // re-attempts every WIFI_RETRY_MS while blocked
  }
  Serial.println();
  Serial.printf("[BOOT] WiFi up, IP %s — starting NTP\n", WiFi.localIP().toString().c_str());

  syncTime();

  tlsClient.setCACert(BROKER_CA_CERT);
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
  mqtt.setBufferSize(512);

  connectMQTT();
}

void loop() {
  connectWiFi();
  connectMQTT();
  mqtt.loop();
  handleSwitch();

  if (mqtt.connected()) {
    if (millis() - lastHeartbeat >= HEARTBEAT_INTERVAL_MS) {
      lastHeartbeat = millis();
      publishStatus();
    }
    if (sampling && millis() - lastTelemetry >= TELEMETRY_INTERVAL_MS) {
      lastTelemetry = millis();
      publishTelemetry();
    }
    // Standby bench view for calibration: raw mV without an active session.
    if (!sampling && millis() - lastDiag >= DIAG_INTERVAL_MS) {
      lastDiag = millis();
      publishDiagnostics();
    }
  }
}
