#include <Arduino.h>
#include <WiFiManager.h>
#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClient.h>
#include <DHT.h>

#define SOIL_MOISTURE_PIN A0
#define DHT_PIN           D2
#define RED_LED           D1
#define BLUE_LED          D5
#define RELAY_PIN         D6

#define DHTTYPE DHT11
DHT dht(DHT_PIN, DHTTYPE);

// Change this to your backend machine's fixed local IP or public URL
const char* SERVER_BASE = "http://10.42.218.236:8000";

String json;
uint32_t sensorDuration = 0;
uint32_t pumpDuration   = 0;
float temperature       = 0.0;
float humidity          = 0.0;
uint32_t soil_moisture  = 0;

void HTTP_post_connection() {
    if (WiFi.status() != WL_CONNECTED) {
        Serial.println("WiFi not connected");
        return;
    }

    WiFiClient client;
    HTTPClient http;
    String post_url = String(SERVER_BASE) + "/sensor-data";

    Serial.println("POST URL: " + post_url);

    if (!http.begin(client, post_url)) {
        Serial.println("Failed to start POST connection");
        return;
    }

    http.addHeader("Content-Type", "application/json");
    int code = http.POST(json);

    Serial.print("POST code: ");
    Serial.println(code);

    if (code > 0) {
        String payload = http.getString();
        Serial.println("POST response: " + payload);
    } else {
        Serial.print("POST failed: ");
        Serial.println(http.errorToString(code).c_str());
    }

    http.end();
}

void HTTP_get_pump_command() {
    if (WiFi.status() != WL_CONNECTED) {
        Serial.println("WiFi not connected");
        return;
    }

    WiFiClient client;
    HTTPClient http;
    String get_url = String(SERVER_BASE) + "/led-command";

    Serial.println("GET URL: " + get_url);

    if (!http.begin(client, get_url)) {
        Serial.println("Failed to start GET connection");
        return;
    }

    int code = http.GET();

    Serial.print("GET pump code: ");
    Serial.println(code);

    if (code == HTTP_CODE_OK) {
        String payload = http.getString();
        Serial.println("Pump payload: " + payload);

        if (payload.indexOf("\"state\":\"ON\"") != -1 || payload.indexOf("\"state\": \"ON\"") != -1) {
            digitalWrite(RELAY_PIN, LOW);   // active LOW relay -> ON
            Serial.println("PUMP ON");
        } else if (payload.indexOf("\"state\":\"OFF\"") != -1 || payload.indexOf("\"state\": \"OFF\"") != -1) {
            digitalWrite(RELAY_PIN, HIGH);  // relay OFF
            Serial.println("PUMP OFF");
        } else {
            Serial.println("Unknown pump command");
        }
    } else {
        Serial.print("GET failed: ");
        Serial.println(http.errorToString(code).c_str());
    }

    http.end();
}


int soil_moisture_data() {
    int sensorValue = analogRead(SOIL_MOISTURE_PIN);
    Serial.print("Raw ADC: ");
    Serial.println(sensorValue);

    int outputValue = map(sensorValue, 1023, 0, 0, 100);
    outputValue = constrain(outputValue, 0, 100);

    return outputValue;
}

void setup() {
    Serial.begin(115200);

    pinMode(RED_LED, OUTPUT);
    pinMode(BLUE_LED, OUTPUT);
    pinMode(RELAY_PIN, OUTPUT);

    digitalWrite(RELAY_PIN, HIGH);  // pump OFF at startup
    dht.begin();

    WiFi.mode(WIFI_STA);

    WiFiManager wm;
    bool res = wm.autoConnect("AutoConnectAP", "password");

    if (!res) {
        Serial.println("Failed to connect to WiFi");
    } else {
        Serial.println("Connected to WiFi");
        Serial.print("ESP IP address: ");
        Serial.println(WiFi.localIP());
    }
}

void loop() {
    digitalWrite(RED_LED, HIGH);

    // Sensor read + POST every 3 seconds
    if (millis() - sensorDuration > 3000) {
        digitalWrite(BLUE_LED, HIGH);

        temperature   = dht.readTemperature();
        humidity      = dht.readHumidity();
        soil_moisture = soil_moisture_data();

        Serial.printf("Temp: %.2f | Hum: %.2f | Soil: %d\n", temperature, humidity, soil_moisture);

        if (isnan(temperature) || isnan(humidity)) {
            json = "{\"device\":\"node_1\",\"error\":\"Failed to read from sensors\"}";
        } else {
            json = "{\"device\":\"node_1\","
                   "\"temperature\":" + String(temperature, 2) +
                   ",\"humidity\":" + String(humidity, 2) +
                   ",\"soil_moisture\":" + String(soil_moisture) + "}";
        }

        HTTP_post_connection();
        digitalWrite(BLUE_LED, LOW);
        sensorDuration = millis();
    }

    // Poll pump command every 5 seconds
    if (millis() - pumpDuration > 5000) {
        HTTP_get_pump_command();
        pumpDuration = millis();
    }
}