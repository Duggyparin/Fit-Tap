// =====================================================================
// FitTap Gym NFC Scanner - firmware 1.4.0 (online-only)
// ESP32 + PN532 (SPI) + optional SSD1306 OLED + LEDs + buzzer
//
// What it does: reads an NFC card, asks the FitTap server whether the
// member may enter (or whether a card is being linked), then shows the
// result with lights, beeps and text.
//
// New in 1.4.0:
// - A heartbeat every 2 minutes, so the website knows the scanner is on
//   even when nobody taps. Its reply also says when staff are waiting to
//   link a card; the screen then shows "Link card" and the member's name.
// - Clear messages for every answer: membership frozen, card lost or
//   disabled, card in use, other gym's card, scanner revoked.
// - A secure connection: the server's certificate is checked against the
//   root certificates in ca_roots.h (no more setInsecure()).
//
// Online-only: if the internet is down, the scanner shows "Offline" and
// staff check members in manually. Offline mode is a later stage.
//
// Before uploading: copy secrets.example.h to secrets.h and fill it in.
// See firmware/README.md for the steps.
//
// Test mode for the Wokwi simulator (it has no NFC reader): add
//   #define SIMULATED_READER
// to secrets.h. Card IDs are then typed in the Serial Monitor (for example
// 04A1B2C3D4E5F6 and Enter) instead of tapped. See firmware/wokwi/README.md.
// Never use test mode on a real scanner.
// =====================================================================

#include <SPI.h>
#include <Wire.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Adafruit_PN532.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <ArduinoJson.h>
#include "secrets.h"   // WIFI_SSID, WIFI_PASS, CHECKIN_URL, SCANNER_TOKEN
#include "ca_roots.h"  // CA_ROOTS: public root certificates

const char *FIRMWARE_VERSION = "1.4.0";

// ---------- Pins ----------
#define PN532_SS 5          // PN532 chip select (SCK 18, MISO 19, MOSI 23)
const int GREEN_LED = 25;
const int RED_LED   = 26;
const int BUZZER    = 27;
// OLED uses the default I2C pins: SDA 21, SCL 22

// ---------- Settings ----------
const unsigned long SAME_CARD_IGNORE_MS = 3000;    // ignore the same card for 3 s
const unsigned long WIFI_RETRY_MS       = 10000;   // try to reconnect every 10 s
const unsigned long HEARTBEAT_MS        = 120000;  // "still here" every 2 minutes
const unsigned long QUIET_AFTER_TAP_MS  = 3000;    // no heartbeat right after a tap
const uint16_t      READ_TIMEOUT_MS     = 200;     // how long to wait for a card
const uint16_t      HTTP_TIMEOUT_MS     = 4000;    // how long to wait for the server

// ---------- Devices ----------
Adafruit_PN532   nfc(PN532_SS);
Adafruit_SSD1306 display(128, 64, &Wire, -1);
bool displayOk = false;

// ---------- State ----------
String        lastUid         = "";
unsigned long lastTapMs       = 0;
unsigned long lastWifiTryMs   = 0;
unsigned long lastHeartbeatMs = 0;
bool          heartbeatSent   = false;  // the first one goes out right after start
bool          wasOnline       = false;  // to refresh the idle screen on change
bool          revoked         = false;  // the server refused our token (HTTP 401)
bool          linkWaiting     = false;  // staff are waiting for a card to link
String        linkName        = "";     // first name of that member

// The server's answer to a card tap
struct CheckResult {
  bool   answered = false;   // false = no usable reply (offline or error)
  int    httpCode = 0;       // HTTP status code, for error messages
  String mode;               // "checkin" or "link"
  bool   allowed  = false;   // check-in result
  bool   linked   = false;   // link mode result
  String name;               // member's first name
  String reason;             // check-in: ok, expired, frozen, unknown, disabled
                             // link: ok, already_linked, other_gym, blocked
  int    daysLeft = 0;
};

// ---------- Helpers ----------

// Turn the card's ID bytes into text like "04A1B2C3D4E5F6"
String uidToString(const uint8_t *uid, uint8_t len) {
  String s = "";
  for (uint8_t i = 0; i < len; i++) {
    if (uid[i] < 0x10) s += "0";
    s += String(uid[i], HEX);
  }
  s.toUpperCase();
  return s;
}

// Two lines of text on the OLED (does nothing if there is no OLED).
// Line 1 is large (about 10 characters), line 2 small (about 21).
void showText(const String &line1, const String &line2) {
  if (!displayOk) return;
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
  display.setTextSize(2);
  display.setCursor(0, 8);
  display.println(line1);
  display.setTextSize(1);
  display.setCursor(0, 40);
  display.println(line2);
  display.display();
}

// What the screen shows between taps.
void showIdle() {
  if (revoked)                         showText("Stopped", "Scanner revoked");
  else if (WiFi.status() != WL_CONNECTED) showText("Offline", "See front desk");
  else if (linkWaiting)                showText("Link card", "Tap card for " + linkName);
  else                                 showText("Ready", "Tap your card");
}

// Green + one beep, or red + two beeps
void signal(bool ok) {
  digitalWrite(ok ? GREEN_LED : RED_LED, HIGH);
  int beeps = ok ? 1 : 2;
  for (int i = 0; i < beeps; i++) {
    digitalWrite(BUZZER, HIGH); delay(120);
    digitalWrite(BUZZER, LOW);  delay(120);
  }
  delay(1200);
  digitalWrite(GREEN_LED, LOW);
  digitalWrite(RED_LED, LOW);
}

// Start Wi-Fi; the ESP32 keeps retrying in the background
void startWifi() {
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  showText("Wi-Fi...", WIFI_SSID);
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) delay(250);
  Serial.println(WiFi.status() == WL_CONNECTED ? "Wi-Fi OK" : "Wi-Fi not connected yet");
  lastWifiTryMs = millis();
}

// Extra nudge if the connection stays down
void keepWifiAlive() {
  bool online = WiFi.status() == WL_CONNECTED;
  if (online != wasOnline) {           // connection came back or dropped
    wasOnline = online;
    showIdle();
  }
  if (online) return;
  if (millis() - lastWifiTryMs < WIFI_RETRY_MS) return;
  lastWifiTryMs = millis();
  Serial.println("Reconnecting Wi-Fi...");
  WiFi.reconnect();
}

// ---------- Talking to the server ----------

#ifdef TEST_SKIP_CERT_CHECK
#include <mbedtls/x509_crt.h>
// DIAGNOSIS ONLY (Wokwi): checks, once, the certificates the server really
// sent against ca_roots.h, the same check a real scanner does during the
// connection. Done after connecting, so a slow simulator cannot spoil it.
void checkServerCertificate(WiFiClientSecure &client) {
  static bool done = false;
  if (done) return;
  done = true;

  const mbedtls_x509_crt *chain = client.getPeerCertificate();
  if (!chain) {
    Serial.println("Certificate check: the server's certificates are not available");
    return;
  }
  char line[200];
  int i = 0;
  for (const mbedtls_x509_crt *c = chain; c; c = c->next, i++) {
    mbedtls_x509_dn_gets(line, sizeof(line), &c->issuer);
    Serial.printf("Server certificate %d issued by: %s\n", i, line);
  }

  mbedtls_x509_crt roots;
  mbedtls_x509_crt_init(&roots);
  int parsed = mbedtls_x509_crt_parse(&roots, (const unsigned char *)CA_ROOTS, strlen(CA_ROOTS) + 1);
  if (parsed < 0) {
    Serial.printf("Certificate check: ca_roots.h could not be read (%d)\n", parsed);
    mbedtls_x509_crt_free(&roots);
    return;
  }

  String host = String(CHECKIN_URL).substring(8);   // after "https://"
  host = host.substring(0, host.indexOf('/'));
  uint32_t flags = 0;
  mbedtls_x509_crt_verify((mbedtls_x509_crt *)chain, &roots, NULL, host.c_str(), &flags, NULL, NULL);
  // The simulator's clock is not set, so ignore "expired" and "not yet valid".
  flags &= ~(MBEDTLS_X509_BADCERT_EXPIRED | MBEDTLS_X509_BADCERT_FUTURE);
  if (flags == 0) {
    Serial.println("Certificate check: PASS (ca_roots.h trusts this server; a real scanner will connect)");
  } else {
    mbedtls_x509_crt_verify_info(line, sizeof(line), "  ", flags);
    Serial.printf("Certificate check: FAIL\n%s", line);
  }
  mbedtls_x509_crt_free(&roots);
}
#endif

// POSTs a JSON body to the FitTap server over a checked HTTPS connection
// and reads the JSON reply. Returns the HTTP status (0 = no connection).
int postJson(const JsonDocument &request, JsonDocument &reply) {
  if (WiFi.status() != WL_CONNECTED) return 0;

  WiFiClientSecure client;
#ifdef TEST_SKIP_CERT_CHECK
  // DIAGNOSIS ONLY (Wokwi): skips the certificate check to find out whether
  // ca_roots.h is the problem. Never on a real scanner.
  client.setInsecure();
#else
  client.setCACert(CA_ROOTS);   // only trust the real server's certificate
#endif
  HTTPClient http;
  http.setTimeout(HTTP_TIMEOUT_MS);
  if (!http.begin(client, CHECKIN_URL)) return 0;
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-scanner-token", SCANNER_TOKEN);

  String body;
  serializeJson(request, body);
  int code = http.POST(body);
  if (code > 0) {
#ifdef TEST_SKIP_CERT_CHECK
    checkServerCertificate(client);
#endif
    if (deserializeJson(reply, http.getString())) reply.clear();
  } else {
    // Negative codes are connection problems, e.g. a certificate that does
    // not match (check ca_roots.h) or no internet.
    Serial.printf("HTTPS failed: %s\n", http.errorToString(code).c_str());
    // The exact reason from the secure connection (for example a certificate
    // that does not match ca_roots.h).
    char reason[120];
    if (client.lastError(reason, sizeof(reason)) != 0) Serial.printf("TLS: %s\n", reason);
  }
  http.end();
  return code;
}

// Tells the server "still here" and asks whether a card should be linked.
void sendHeartbeat() {
  lastHeartbeatMs = millis();
  heartbeatSent = true;

  JsonDocument request;
  request["type"] = "heartbeat";
  request["firmware"] = FIRMWARE_VERSION;
  JsonDocument reply;
  int code = postJson(request, reply);

  bool wasRevoked = revoked;
  bool wasWaiting = linkWaiting;
  String oldName = linkName;
  if (code == 200) {
    revoked = false;
    linkWaiting = reply["pending_link"] | false;
    linkName = String(reply["name"] | "");
    Serial.println(linkWaiting ? "Heartbeat: ok (link request waiting)" : "Heartbeat: ok");
  } else if (code == 401) {
    revoked = true;               // token wrong, rotated or revoked
    linkWaiting = false;
    Serial.println("Heartbeat: token refused (wrong, rotated or revoked)");
  } else {
    Serial.printf("Heartbeat: no answer (%d)\n", code);   // try again later
  }
  if (revoked != wasRevoked || linkWaiting != wasWaiting || linkName != oldName) showIdle();
}

// Sends the card ID and reads the server's decision.
CheckResult checkOnline(const String &uid) {
  CheckResult r;
  JsonDocument request;
  request["type"] = "tap";
  request["uid"] = uid;
  JsonDocument reply;
  r.httpCode = postJson(request, reply);

  if (r.httpCode == 200) {
    r.answered = true;
    r.mode     = String(reply["mode"] | "checkin");
    r.allowed  = reply["allowed"] | false;
    r.linked   = reply["linked"] | false;
    r.name     = String(reply["name"] | "");
    r.reason   = String(reply["reason"] | "");
    r.daysLeft = reply["days_left"] | 0;
    if (r.mode == "link") {
      Serial.println(r.linked ? "Linked to " + r.name : "Not linked: " + r.reason);
    } else if (r.allowed) {
      Serial.printf("Allowed: %s, %d days left\n", r.name.c_str(), r.daysLeft);
    } else {
      Serial.println("Denied: " + r.reason);
    }
  } else if (r.httpCode > 0) {
    Serial.printf("Server answered %d\n", r.httpCode);
  }
  return r;
}

// ---------- Show the result ----------

// Why a card could not be linked.
String linkProblem(const String &reason) {
  if (reason == "already_linked") return "Card already in use";
  if (reason == "other_gym")      return "Other gym's card";
  if (reason == "blocked")        return "Card lost/disabled";
  return "See front desk";          // anything unexpected
}

// Why a member may not enter.
String denyReason(const String &reason) {
  if (reason == "expired")  return "Membership expired";
  if (reason == "frozen")   return "Membership frozen";
  if (reason == "disabled") return "Card lost/disabled";
  if (reason == "unknown")  return "Unknown card";
  return "See front desk";          // anything unexpected
}

void handleResult(const CheckResult &r) {
  if (!r.answered) {
    if (r.httpCode == 401) {
      revoked = true;
      showText("Stopped", "Scanner revoked");
    } else if (r.httpCode > 0) {
      showText("Error", "See front desk");
    } else {
      showText("Offline", "See front desk");
    }
    signal(false);
  } else if (r.mode == "link") {
    linkWaiting = false;            // the request was used (or refused)
    showText(r.linked ? "Linked" : "Not linked", r.linked ? r.name : linkProblem(r.reason));
    signal(r.linked);
  } else if (r.allowed) {
    String left = r.daysLeft == 0 ? "Last day today"
                : r.daysLeft == 1 ? "1 day left"
                                  : String(r.daysLeft) + " days left";
    showText("Hi " + r.name, left);
    signal(true);
  } else {
    showText("Denied", denyReason(r.reason));
    signal(false);
  }
  showIdle();
}

// ---------- Reading a card ----------

#ifdef SIMULATED_READER
// Test mode: a card ID typed in the Serial Monitor counts as a tap.
bool readCard(String &id) {
  if (!Serial.available()) {
    delay(READ_TIMEOUT_MS);
    return false;
  }
  String line = Serial.readStringUntil('\n');
  line.trim();
  line.replace(" ", "");
  line.replace(":", "");
  line.toUpperCase();
  bool hex = line.length() == 8 || line.length() == 14 || line.length() == 20;
  for (unsigned int i = 0; hex && i < line.length(); i++) hex = isxdigit(line[i]);
  if (!hex) {
    if (line.length() > 0) Serial.println("Not a card ID. Example: 04A1B2C3D4E5F6");
    return false;
  }
  id = line;
  return true;
}
#else
// Waits briefly for a card on the PN532 and gives back its ID.
bool readCard(String &id) {
  uint8_t uid[7];
  uint8_t uidLength;
  if (!nfc.readPassiveTargetID(PN532_MIFARE_ISO14443A, uid, &uidLength, READ_TIMEOUT_MS)) {
    return false;
  }
  id = uidToString(uid, uidLength);
  return true;
}
#endif

// ---------- Main program ----------

void setup() {
  Serial.begin(115200);
  pinMode(GREEN_LED, OUTPUT);
  pinMode(RED_LED, OUTPUT);
  pinMode(BUZZER, OUTPUT);

  displayOk = display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  if (!displayOk) Serial.println("OLED not found (optional, continuing)");
  showText("Starting", String("FitTap ") + FIRMWARE_VERSION);

#ifdef SIMULATED_READER
  Serial.println("TEST MODE: no NFC reader. Type a card ID (8, 14 or 20 hex characters) and press Enter.");
#else
  nfc.begin();
  uint32_t version = nfc.getFirmwareVersion();
  if (!version) {
    Serial.println("PN532 not found. Check wiring and DIP switches.");
    showText("Reader", "not found");
    while (true) { signal(false); delay(3000); }   // stop here, keep warning
  }
  Serial.printf("Found PN5%02X, firmware %d.%d\n", (version >> 24) & 0xFF,
                (version >> 16) & 0xFF, (version >> 8) & 0xFF);
  nfc.SAMConfig();
#endif

  startWifi();
  wasOnline = WiFi.status() == WL_CONNECTED;
  showIdle();
}

void loop() {
  keepWifiAlive();

  // Heartbeat: right after start, then every 2 minutes, never mid-tap.
  bool due = !heartbeatSent || millis() - lastHeartbeatMs >= HEARTBEAT_MS;
  if (due && millis() - lastTapMs >= QUIET_AFTER_TAP_MS && WiFi.status() == WL_CONNECTED) {
    sendHeartbeat();
  }

  String id;
  if (!readCard(id)) return;   // no card this time; loop() runs again immediately
  if (id == lastUid && millis() - lastTapMs < SAME_CARD_IGNORE_MS) return;
  lastUid = id;
  lastTapMs = millis();

  Serial.println("Card: " + id);
  showText("Checking...", "");
  CheckResult result = checkOnline(id);
  // A tap also tells the server the scanner is on, so the next heartbeat
  // can wait another 2 minutes.
  if (result.answered) lastHeartbeatMs = millis();
  handleResult(result);
}
