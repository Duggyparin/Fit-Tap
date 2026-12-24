// =====================================================================
// FitTap Gym NFC Scanner - firmware 1.6.0 (online-only)
// ESP32 DevKit (classic ESP32-WROOM-32) + PN532 (SPI) + SSD1306 OLED +
// LEDs + buzzer + setup button (GPIO 4 to GND).
//
// 1.4.0 (firmware/gym_scanner/) and 1.5.0 (firmware/gym_scanner_1_5/) stay
// the working fallbacks; this folder is the new version.
//
// New in 1.6.0: one program for every scanner.
// - The scanner token is pasted on the FitTap-Setup page and kept in flash
//   (token_store.h, rules in token_rules.h). SCANNER_TOKEN in secrets.h is
//   only an optional fallback; CHECKIN_URL stays in secrets.h.
// - A new token is "on trial" and the old one is kept until the server
//   accepts one: the new one is tried first, then right away the old one.
//   The accepted one stays, the other is deleted. Both refused: both kept,
//   "Not active / Check FitTap Admin", tried again every 2 minutes. A newly
//   accepted token forgets the website's Wi-Fi list (version 0).
// - A token that worked before and is now refused (401: the scanner was put
//   in stock or in repair, or its token was rotated or revoked) also shows
//   "Not active / Check FitTap Admin": the token is kept and the scanner
//   keeps asking every 2 minutes, so it works again by itself once the
//   scanner is back at a gym.
// - No token at all: setup mode (page only), with no time limit.
// - The token is never shown or printed, and never goes over Bluetooth.
//
// From 1.5.0 (#34, #35, #36):
// - Wi-Fi networks are kept in flash, not in secrets.h: the "local" network
//   set in setup mode (tried first), then up to 3 from the website (sent in
//   the heartbeat reply), then the optional WIFI_SSID in secrets.h. Tried in
//   order, 15 s each, then again with a growing pause (up to 30 s), forever.
// - Setup mode (setup_mode.h): the scanner's own "FitTap-Setup-XXXX" Wi-Fi
//   with a setup page, and Bluetooth for the website's "Set up scanner
//   Wi-Fi". Entered when there is no network, when no network works for 2
//   minutes after starting, or by holding the setup button for 5 seconds.
// - The heartbeat also reports the network, signal, the "local" network's
//   name, the lowest free memory and the uptime; its reply says when the
//   website's network list changed and when to forget the local network.
// - Memory: Bluetooth memory is released in normal mode; free memory is
//   logged as "[heap] ..." lines in the Serial Monitor (115200 baud).
// - Watchdog: if the program hangs for 60 seconds, the ESP32 restarts by
//   itself. The card reader is checked every 30 seconds; while it does not
//   answer, the OLED shows "Reader / not found", the scanner keeps trying to
//   start it, and sends NO heartbeats, so the website shows it as offline.
//
// Normal mode keeps the 1.4.0 tap flow and speed. Online-only: if the
// internet is down, the scanner shows "Offline" and staff check members in
// by hand.
//
// Arduino IDE: Board "ESP32 Dev Module", Tools > Partition Scheme >
// "Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)". Libraries: Adafruit
// PN532, Adafruit SSD1306, Adafruit GFX Library, ArduinoJson, NimBLE-Arduino.
// Before uploading: copy secrets.example.h to secrets.h and fill it in.
// Hardware test steps: docs/hardware-test-guide.md.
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
#include "esp_wifi.h"
#include "esp_bt.h"
#include "esp_task_wdt.h"
#include "esp_system.h"
#include "secrets.h"     // CHECKIN_URL, optional SCANNER_TOKEN and WIFI_SSID/WIFI_PASS
#include "ca_roots.h"    // CA_ROOTS: public root certificates
#include "wifi_store.h"
#include "token_store.h" // the token in flash (never printed)

#ifdef FITTAP_TEST_HANG
#warning "TESTING ONLY: FITTAP_TEST_HANG is on, this scanner will hang on purpose. Never use it at a gym."
#endif

const char *FIRMWARE_VERSION = "1.6.0";

// ---------- Pins ----------
#define PN532_SS 5          // PN532 chip select (SCK 18, MISO 19, MOSI 23)
const int GREEN_LED    = 25;
const int RED_LED      = 26;
const int BUZZER       = 27;
const int SETUP_BUTTON = 4; // to GND; internal pull-up, pressed = LOW
// OLED uses the default I2C pins: SDA 21, SCL 22

// ---------- Settings ----------
const unsigned long SAME_CARD_IGNORE_MS = 3000;    // ignore the same card for 3 s
const unsigned long HEARTBEAT_MS        = 120000;  // "still here" every 2 minutes
const unsigned long WRONG_TOKEN_SHOW_MS = 60000;   // "Wrong token" stays on the screen 1 minute
const unsigned long QUIET_AFTER_TAP_MS  = 3000;    // no heartbeat right after a tap
const uint16_t      READ_TIMEOUT_MS     = 200;     // how long to wait for a card
const uint16_t      HTTP_TIMEOUT_MS     = 4000;    // how long to wait for the server
const unsigned long TRY_NETWORK_MS      = 15000;   // per network
const unsigned long NO_WIFI_SETUP_MS    = 120000;  // no Wi-Fi for 2 min after start = setup mode
const unsigned long SETUP_HOLD_MS       = 5000;    // hold the button 5 s = setup mode
// The watchdog must outlast the slowest normal step: one server request on a
// bad connection (name lookup + connect + TLS + reply) can take about 40 s.
const uint32_t      WATCHDOG_MS         = 60000;
const uint32_t      TLS_TIMEOUT_S       = 10;      // the library's own default is 120 s
const unsigned long READER_CHECK_MS     = 30000;   // is the PN532 still answering?
const unsigned long READER_RETRY_MS     = 5000;    // not answering: try to start it again
const uint8_t       READER_MAX_FAILS    = 3;       // one missed answer is not a fault

// ---------- Devices and state ----------
Adafruit_PN532   nfc(PN532_SS);
Adafruit_SSD1306 display(128, 64, &Wire, -1);
bool displayOk = false;

WifiStore store;
volatile uint8_t lastDisconnectReason = 0;

char          lastUid[21]     = "";
unsigned long lastTapMs       = 0;
unsigned long lastHeartbeatMs = 0;
bool          heartbeatSent   = false;
bool          notActive       = false;   // token refused (in stock, in repair, rotated, revoked, or
                                         // a new token not active yet): kept, keeps trying
bool          wrongTokenShown = false;   // new token refused, back to the old one
unsigned long wrongTokenMs    = 0;
bool          linkWaiting     = false;
char          linkName[24]    = "";
bool          everConnected   = false;   // since this start
unsigned long bootMs          = 0;
bool          readerOk        = false;
uint8_t       readerFails     = 0;
unsigned long readerCheckedMs = 0;

// The networks to try, in order: local, website list, secrets.h.
WifiNet  candidates[1 + MAX_SERVER_NETS + 1];
uint8_t  candidateCount = 0;
int8_t   tryingIndex    = -1;            // -1 = not trying
unsigned long tryStartMs = 0;
unsigned long nextRoundMs = 0;
unsigned long roundPauseMs = 5000;
bool     wasOnline = false;

struct CheckResult {
  bool answered = false;
  int  httpCode = 0;
  bool linkMode = false;
  bool allowed  = false;
  bool linked   = false;
  char name[24] = "";
  char reason[20] = "";
  int  daysLeft = 0;
};

#include "setup_mode.h"   // after the globals it uses

// ---------- Watchdog ----------

// Restarts the ESP32 when feedWatchdog() is not called for WATCHDOG_MS.
void startWatchdog() {
  esp_task_wdt_config_t config = {};
  config.timeout_ms = WATCHDOG_MS;
  config.idle_core_mask = 1 << 0;   // keep the core's own check of core 0
  config.trigger_panic = true;      // restart, not only a warning
  // The Arduino core normally starts the watchdog already: then change it.
  esp_err_t err = esp_task_wdt_reconfigure(&config);
  if (err == ESP_ERR_INVALID_STATE) err = esp_task_wdt_init(&config);
  if (err == ESP_OK) err = esp_task_wdt_add(NULL);   // watch this task (setup + loop)
  Serial.printf("Watchdog: %s\n", err == ESP_OK ? "on" : esp_err_to_name(err));
}

void feedWatchdog() { esp_task_wdt_reset(); }

// TEST ONLY: hangs on purpose, to prove that the watchdog restarts the board.
void hangForTest() {
  Serial.println("TEST: hanging on purpose. The watchdog should restart the board in about 60 s.");
  while (true) delay(1000);
}

// ---------- Small helpers ----------

void logHeap(const char *label) {
  Serial.printf("[heap] %-14s free=%u min=%u largest=%u\n", label, ESP.getFreeHeap(),
                ESP.getMinFreeHeap(), ESP.getMaxAllocHeap());
}

// Up to four lines: a large first line, then three small ones.
void showLines(const char *big, const char *l2, const char *l3, const char *l4) {
  if (!displayOk) return;
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
  display.setTextSize(2);
  display.setCursor(0, 0);
  display.println(big);
  display.setTextSize(1);
  display.setCursor(0, 24); display.println(l2 ? l2 : "");
  display.setCursor(0, 36); display.println(l3 ? l3 : "");
  display.setCursor(0, 48); display.println(l4 ? l4 : "");
  display.display();
}

// The 1.4.0 layout: a large line and a small line.
void showText(const char *line1, const char *line2) {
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

void showIdle() {
  char line[32];
  if (!readerOk) showText("Reader", "not found");
  else if (notActive) showLines("Not active", "Check FitTap Admin", "Trying every 2 min", "Hold button 5 s");
  else if (WiFi.status() != WL_CONNECTED) {
    if (tryingIndex >= 0) {
      snprintf(line, sizeof(line), "%.21s", candidates[tryingIndex].ssid);
      showText("Wi-Fi...", line);
    } else showText("Offline", "See front desk");
  } else if (wrongTokenShown) {
    showLines("Token", "Wrong token", "The old token is", "back in use");
  } else if (linkWaiting) {
    snprintf(line, sizeof(line), "Tap card for %s", linkName);
    showText("Link card", line);
  } else showText("Ready", "Tap your card");
}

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

// ---------- Setup button ----------

unsigned long buttonDownMs = 0;
bool buttonWasDown = false;

// True once the button has been held this long (checked every loop).
bool setupButtonPressedFor(unsigned long ms) {
  bool down = digitalRead(SETUP_BUTTON) == LOW;
  if (down && !buttonWasDown) buttonDownMs = millis();
  buttonWasDown = down;
  return down && millis() - buttonDownMs >= ms;
}

// True once per short press (released within 1.5 s).
bool setupButtonShortPress() {
  static bool down = false;
  static unsigned long since = 0;
  bool now = digitalRead(SETUP_BUTTON) == LOW;
  if (now && !down) { down = true; since = millis(); }
  if (!now && down) {
    down = false;
    unsigned long held = millis() - since;
    return held > 40 && held < 1500;   // 40 ms debounce
  }
  return false;
}

void enterSetupMode(const char *why) {
  Serial.printf("Entering Wi-Fi setup mode: %s\n", why);
  showText("Setup mode", "Restarting...");
  WifiStore::setBootMode(MODE_SETUP_BOTH);
  delay(500);
  ESP.restart();
  while (true) {}
}

// ---------- Wi-Fi: networks in order ----------

void buildCandidates() {
  candidateCount = 0;
  auto add = [](const char *ssid, const char *pass) {
    if (!ssid || !ssid[0]) return;
    for (uint8_t i = 0; i < candidateCount; i++)
      if (strcmp(candidates[i].ssid, ssid) == 0) return;   // no duplicates
    WifiStore::copyNet(candidates[candidateCount++], ssid, pass);
  };
  add(store.local.ssid, store.local.pass);
  for (uint8_t i = 0; i < store.serverCount; i++) add(store.server[i].ssid, store.server[i].pass);
#ifdef WIFI_SSID
  add(WIFI_SSID, WIFI_PASS);
#endif
  Serial.printf("Networks to try (%u):", candidateCount);
  for (uint8_t i = 0; i < candidateCount; i++) Serial.printf(" %u) \"%s\"", i + 1, candidates[i].ssid);
  Serial.println();
}

void beginTry(int8_t index) {
  tryingIndex = index;
  tryStartMs = millis();
  lastDisconnectReason = 0;
  Serial.printf("Wi-Fi: trying %d) \"%s\"\n", index + 1, candidates[index].ssid);
  WiFi.disconnect(false, false);
  WiFi.begin(candidates[index].ssid, candidates[index].pass);
  showIdle();
}

// Called every loop: keeps trying the networks in order until one works.
void manageWifi() {
  bool online = WiFi.status() == WL_CONNECTED;
  if (online) {
    if (!wasOnline) {
      wasOnline = true;
      everConnected = true;
      tryingIndex = -1;
      roundPauseMs = 5000;
      Serial.printf("Wi-Fi OK: \"%s\" (%d dBm)\n", WiFi.SSID().c_str(), WiFi.RSSI());
      logHeap("wifi up");
      heartbeatSent = false;   // say hello right away
      showIdle();
    }
    return;
  }
  if (wasOnline) {
    wasOnline = false;
    Serial.printf("Wi-Fi lost (reason %u)\n", lastDisconnectReason);
    nextRoundMs = millis();   // start a new round now
    showIdle();
  }
  if (candidateCount == 0) return;
  unsigned long now = millis();
  if (tryingIndex >= 0) {
    bool gaveUp = now - tryStartMs > TRY_NETWORK_MS ||
                  lastDisconnectReason == WIFI_REASON_NO_AP_FOUND ||
                  lastDisconnectReason == WIFI_REASON_AUTH_FAIL;
    if (!gaveUp) return;
    Serial.printf("Wi-Fi: \"%s\" did not work (reason %u)\n", candidates[tryingIndex].ssid,
                  lastDisconnectReason);
    if (tryingIndex + 1 < candidateCount) { beginTry(tryingIndex + 1); return; }
    // Whole list tried: pause, a bit longer each round (5 s up to 30 s).
    tryingIndex = -1;
    WiFi.disconnect(false, false);
    nextRoundMs = now + roundPauseMs;
    Serial.printf("Wi-Fi: no network worked; trying again in %lu s\n", roundPauseMs / 1000);
    roundPauseMs = min(roundPauseMs * 2, 30000UL);
    showIdle();
    return;
  }
  if ((long)(now - nextRoundMs) >= 0) beginTry(0);
}

// ---------- Talking to the server ----------

int postJson(const JsonDocument &request, JsonDocument &reply) {
  if (WiFi.status() != WL_CONNECTED) return 0;
  feedWatchdog();   // each request gets the full watchdog time
  WiFiClientSecure client;
  client.setHandshakeTimeout(TLS_TIMEOUT_S);
#ifdef TEST_SKIP_CERT_CHECK
  client.setInsecure();   // DIAGNOSIS ONLY (Wokwi). Never on a real scanner.
#else
  client.setCACert(CA_ROOTS);
#endif
  HTTPClient http;
  http.setTimeout(HTTP_TIMEOUT_MS);
  if (!http.begin(client, CHECKIN_URL)) return 0;
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-scanner-token", currentToken());   // never printed
  char body[384];
  serializeJson(request, body, sizeof(body));
  int code = http.POST((uint8_t *)body, strlen(body));
  if (code > 0) {
    if (deserializeJson(reply, http.getString())) reply.clear();   // handles chunked replies
  } else {
    Serial.printf("HTTPS failed: %s\n", http.errorToString(code).c_str());
    char reason[120];
    if (client.lastError(reason, sizeof(reason)) != 0) Serial.printf("TLS: %s\n", reason);
  }
  http.end();
  return code;
}

// Gets the website's network list (#35) and saves it. Never prints passwords.
void fetchWifiConfig() {
  JsonDocument request;
  request["type"] = "wifi_config";
  JsonDocument reply;
  int code = postJson(request, reply);
  if (code != 200) {
    Serial.printf("Wi-Fi list: no answer (%d)\n", code);
    return;
  }
  WifiNet nets[MAX_SERVER_NETS];
  uint8_t count = 0;
  for (JsonObject n : reply["networks"].as<JsonArray>()) {
    if (count >= MAX_SERVER_NETS) break;
    const char *ssid = n["ssid"] | "";
    if (!ssid[0]) continue;
    WifiStore::copyNet(nets[count++], ssid, n["password"] | "");
  }
  uint32_t version = reply["version"] | 0;
  store.saveServer(version, nets, count);
  Serial.printf("Wi-Fi list version %lu saved (%u networks)\n", (unsigned long)version, count);
  buildCandidates();   // used from the next connection attempt
}

void sendHeartbeat() {
  lastHeartbeatMs = millis();
  heartbeatSent = true;

  JsonDocument request;
  request["type"] = "heartbeat";
  request["firmware"] = FIRMWARE_VERSION;
  request["wifi_version"] = store.version;
  request["wifi_ssid"] = WiFi.SSID();
  request["wifi_rssi"] = WiFi.RSSI();
  request["local_ssid"] = store.local.ssid;
  request["heap_min"] = ESP.getMinFreeHeap();
  request["uptime"] = millis() / 1000;
  JsonDocument reply;
  logHeap("before https");
  int code = postJson(request, reply);
  logHeap("after https");

  bool wasWaiting = linkWaiting, wasNotActive = notActive;
  // The token rules decide what the answer means for a token on trial. A
  // newly accepted token forgets the website's Wi-Fi list first (version 0):
  // list numbers count per gym, so the old gym's list must not stay.
  tokenrules::Verdict verdict = tokenrules::onAnswer(tokenKv, tokenState, code, [] {
    store.saveServer(0, nullptr, 0);
  });
  if (code == 200) {
    notActive = false;
    if (verdict == tokenrules::V_CONFIRMED) {
      Serial.println("Token: the new token is accepted; the old token and the website's Wi-Fi list are deleted");
      wrongTokenShown = false;
      buildCandidates();   // the network set on the scanner itself stays
    } else if (verdict == tokenrules::V_WRONG_TOKEN) {
      Serial.println("Token: the new token was refused, the old token is accepted and stays");
      wrongTokenShown = true;
      wrongTokenMs = millis();
      showIdle();
    }
    linkWaiting = reply["pending_link"] | false;
    strlcpy(linkName, reply["name"] | "", sizeof(linkName));
    Serial.println(linkWaiting ? "Heartbeat: ok (link request waiting)" : "Heartbeat: ok");
    uint32_t version = reply["wifi_version"] | store.version;
    if (version != store.version) {
      Serial.printf("Heartbeat: new Wi-Fi list (version %lu)\n", (unsigned long)version);
      fetchWifiConfig();
    }
    // "Forget": only while connected through another network, so the
    // scanner never cuts itself off.
    if ((reply["forget_local"] | false) && store.local.ssid[0]) {
      if (strcmp(WiFi.SSID().c_str(), store.local.ssid) != 0) {
        Serial.printf("Forgetting the local network \"%s\"\n", store.local.ssid);
        store.clearLocal();
        buildCandidates();
        heartbeatSent = false;   // report it at once
      } else {
        Serial.println("Forget requested, but it is the network in use: waiting");
      }
    }
  } else if (code == 401) {
    linkWaiting = false;
    if (verdict == tokenrules::V_TRY_OLD) {
      // The new token was refused: ask again right away with the old one.
      heartbeatSent = false;
      Serial.println("Heartbeat: the new token was refused; trying the old token");
    } else if (verdict == tokenrules::V_NOT_ACTIVE) {
      // Both kept; the next heartbeat (2 minutes) tries the new one first again.
      notActive = true;
      Serial.println("Heartbeat: token refused; not active yet (both tokens kept, trying again in 2 minutes)");
    } else {
      // A token that worked before (V_REFUSED): in stock, in repair, rotated
      // or revoked. The token is kept; trying again in 2 minutes.
      notActive = true;
      Serial.println("Heartbeat: token refused; not active (token kept, trying again in 2 minutes)");
    }
  } else {
    Serial.printf("Heartbeat: no answer (%d)\n", code);
  }
  if (linkWaiting != wasWaiting || notActive != wasNotActive) showIdle();
}

CheckResult checkOnline(const char *uid) {
  CheckResult r;
  JsonDocument request;
  request["type"] = "tap";
  request["uid"] = uid;
  JsonDocument reply;
  r.httpCode = postJson(request, reply);
  if (r.httpCode == 200) {
    r.answered = true;
    r.linkMode = strcmp(reply["mode"] | "checkin", "link") == 0;
    r.allowed  = reply["allowed"] | false;
    r.linked   = reply["linked"] | false;
    strlcpy(r.name, reply["name"] | "", sizeof(r.name));
    strlcpy(r.reason, reply["reason"] | "", sizeof(r.reason));
    r.daysLeft = reply["days_left"] | 0;
    if (r.linkMode) Serial.printf(r.linked ? "Linked to %s\n" : "Not linked: %s\n", r.linked ? r.name : r.reason);
    else if (r.allowed) Serial.printf("Allowed: %s, %d days left\n", r.name, r.daysLeft);
    else Serial.printf("Denied: %s\n", r.reason);
  } else if (r.httpCode > 0) {
    Serial.printf("Server answered %d\n", r.httpCode);
  }
  return r;
}

// ---------- Show the result (same as 1.4.0) ----------

const char *linkProblem(const char *reason) {
  if (!strcmp(reason, "already_linked")) return "Card already in use";
  if (!strcmp(reason, "other_gym"))      return "Other gym's card";
  if (!strcmp(reason, "blocked"))        return "Card lost/disabled";
  return "See front desk";
}

const char *denyReason(const char *reason) {
  if (!strcmp(reason, "expired"))  return "Membership expired";
  if (!strcmp(reason, "frozen"))   return "Membership frozen";
  if (!strcmp(reason, "disabled")) return "Card lost/disabled";
  if (!strcmp(reason, "unknown"))  return "Unknown card";
  return "See front desk";
}

void handleResult(const CheckResult &r) {
  char line[32];
  if (!r.answered) {
    if (r.httpCode == 401) {
      // Only the heartbeat decides about a token on trial: ask it now.
      if (tokenState.trial) { heartbeatSent = false; showText("Stopped", "Checking token"); }
      else { notActive = true; showIdle(); }   // "Not active / Check FitTap Admin", token kept
    }
    else if (r.httpCode > 0) showText("Error", "See front desk");
    else showText("Offline", "See front desk");
    signal(false);
  } else if (r.linkMode) {
    linkWaiting = false;
    showText(r.linked ? "Linked" : "Not linked", r.linked ? r.name : linkProblem(r.reason));
    signal(r.linked);
  } else if (r.allowed) {
    if (r.daysLeft == 0) strlcpy(line, "Last day today", sizeof(line));
    else if (r.daysLeft == 1) strlcpy(line, "1 day left", sizeof(line));
    else snprintf(line, sizeof(line), "%d days left", r.daysLeft);
    char hi[32];
    snprintf(hi, sizeof(hi), "Hi %s", r.name);
    showText(hi, line);
    signal(true);
  } else {
    showText("Denied", denyReason(r.reason));
    signal(false);
  }
  showIdle();
}

// ---------- Card reader check ----------

#ifdef SIMULATED_READER
bool simulatedReader = true;   // "!reader" switches it off and on
bool startReader() { return simulatedReader; }
bool readerAnswers() { return simulatedReader; }
#else
bool startReader() {
  nfc.begin();
  uint32_t v = nfc.getFirmwareVersion();
  if (!v || !nfc.SAMConfig()) return false;
  Serial.printf("Found PN5%02X, firmware %d.%d\n", (int)((v >> 24) & 0xFF), (int)((v >> 16) & 0xFF), (int)((v >> 8) & 0xFF));
  return true;
}
bool readerAnswers() { return nfc.getFirmwareVersion() != 0; }
#endif

// Called every loop. Working reader: asks every 30 s if it is still there
// (a few ms, never right after a tap). Not working: tries to start it every 5 s.
void checkReader() {
  unsigned long now = millis();
  if (!readerOk) {
    if (now - readerCheckedMs < READER_RETRY_MS) return;
    readerOk = startReader();
    readerCheckedMs = millis();
    if (readerOk) {
      Serial.println("Reader: working again");
      readerFails = 0;
      heartbeatSent = false;   // back online on the website at once
      showIdle();
    }
    return;
  }
  // After a missed answer, ask again after 1 s instead of 30 s.
  if (now - readerCheckedMs < (readerFails ? 1000 : READER_CHECK_MS)) return;
  if (now - lastTapMs < QUIET_AFTER_TAP_MS) return;
  bool answers = readerAnswers();
  readerCheckedMs = millis();
  if (answers) { readerFails = 0; return; }
  if (++readerFails < READER_MAX_FAILS) return;
  readerOk = false;
  Serial.println("Reader: no answer. No heartbeats until it works again. Check the wiring.");
  showIdle();
  signal(false);
}

// ---------- Reading a card ----------

#ifdef SIMULATED_READER
// TEST MODE (Wokwi): a card ID typed in the Serial Monitor counts as a tap.
// Lines starting with "!" are test commands (no passwords are printed):
//   !nets                  show the networks in flash and their order
//   !add <ssid>,<pass>     add a network to the website list (like #35)
//   !local <ssid>,<pass>   set the local network (like setup mode)
//   !forget                forget the local network
//   !clear                 remove the website list
//   !setup                 enter setup mode
//   !heap                  show free memory
//   !reader                unplug / plug in the simulated card reader
//   !hang                  hang on purpose (the watchdog must restart it)
//   !token <token>         save a token, like the setup page (never printed back)
//   !tokeninfo             where the token comes from and if it is on trial
//   !tokenclear            delete the token in flash (then: setup mode)
const char *TEST_HELP = "Commands: !nets !add ssid,pass !local ssid,pass !forget !clear !setup !heap !reader !hang "
                        "!token <token> !tokeninfo !tokenclear";

void testCommand(char *line) {
  char *arg = strchr(line, ' ');
  if (arg) *arg++ = 0;
  if (!strcmp(line, "!token")) {
    // The whole rest of the line, spaces included (they are cleaned away).
    char msg[140];
    bool changed = false;
    tokenrules::pasteToken(tokenKv, tokenState, arg, BUILT_IN_TOKEN, changed, msg, sizeof(msg));
    if (arg) memset(arg, 0, strlen(arg));   // wipe the typed line
    Serial.printf("%s Token: %s\n", msg, tokenSource());   // never the token
    if (changed) heartbeatSent = false;   // try it now
    return;
  }
  char *comma = arg ? strchr(arg, ',') : nullptr;
  if (comma) *comma++ = 0;
  if (!strcmp(line, "!tokeninfo")) Serial.printf("Token: %s%s\n", tokenSource(), tokenState.old[0] ? ", old token kept" : "");
  else if (!strcmp(line, "!tokenclear")) {
    tokenKv.remove(tokenrules::KEY_TOKEN);
    tokenKv.remove(tokenrules::KEY_OLD);
    tokenKv.remove(tokenrules::KEY_TRIAL);
    loadToken();
    Serial.printf("Token in flash deleted. Token: %s\n", tokenSource());
    if (!hasToken()) enterSetupMode("no token");
  }
  else if (!strcmp(line, "!nets")) buildCandidates();
  else if (!strcmp(line, "!heap")) logHeap("now");
  else if (!strcmp(line, "!hang")) hangForTest();
  else if (!strcmp(line, "!reader")) {
    simulatedReader = !simulatedReader;
    Serial.printf("Simulated reader: %s\n", simulatedReader ? "plugged in" : "unplugged");
  }
  else if (!strcmp(line, "!setup")) enterSetupMode("test command");
  else if (!strcmp(line, "!forget")) { store.clearLocal(); buildCandidates(); }
  else if (!strcmp(line, "!clear")) { store.saveServer(store.version, nullptr, 0); buildCandidates(); }
  else if (!strcmp(line, "!local") && arg) { store.saveLocal(arg, comma ? comma : ""); buildCandidates(); }
  else if (!strcmp(line, "!add") && arg) {
    WifiNet nets[MAX_SERVER_NETS];
    uint8_t n = store.serverCount < MAX_SERVER_NETS ? store.serverCount : MAX_SERVER_NETS - 1;
    for (uint8_t i = 0; i < n; i++) nets[i] = store.server[i];
    WifiStore::copyNet(nets[n++], arg, comma ? comma : "");
    store.saveServer(store.version, nets, n);
    buildCandidates();
  } else Serial.println(TEST_HELP);
}

bool readCard(char *id, size_t size) {
  static char line[96];
  static uint8_t len = 0;
  unsigned long until = millis() + READ_TIMEOUT_MS;
  while (millis() < until) {
    while (Serial.available()) {
      char c = Serial.read();
      if (c == '\r') continue;
      if (c != '\n') { if (len < sizeof(line) - 1) line[len++] = c; continue; }
      line[len] = 0;
      len = 0;
      if (line[0] == '!') { testCommand(line); return false; }
      char hex[21];
      uint8_t h = 0;
      bool ok = true;
      for (char *p = line; *p && ok; p++) {
        if (*p == ' ' || *p == ':') continue;
        if (!isxdigit((unsigned char)*p) || h >= 20) ok = false;
        else hex[h++] = toupper((unsigned char)*p);
      }
      hex[h] = 0;
      if (!ok || !(h == 8 || h == 14 || h == 20)) {
        if (line[0]) Serial.println("Not a card ID. Example: 04A1B2C3D4E5F6 (or a !command)");
        return false;
      }
      strlcpy(id, hex, size);
      return true;
    }
    delay(10);
  }
  return false;
}
#else
bool readCard(char *id, size_t size) {
  uint8_t uid[7];
  uint8_t uidLength;
  if (!nfc.readPassiveTargetID(PN532_MIFARE_ISO14443A, uid, &uidLength, READ_TIMEOUT_MS)) return false;
  size_t pos = 0;
  for (uint8_t i = 0; i < uidLength && pos + 2 < size; i++) pos += snprintf(id + pos, size - pos, "%02X", uid[i]);
  return true;
}
#endif

// ---------- Main program ----------

void setup() {
  Serial.begin(115200);
  delay(200);
  pinMode(GREEN_LED, OUTPUT);
  pinMode(RED_LED, OUTPUT);
  pinMode(BUZZER, OUTPUT);
  pinMode(SETUP_BUTTON, INPUT_PULLUP);
  bootMs = millis();

  displayOk = display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  if (!displayOk) Serial.println("OLED not found (optional, continuing)");
  store.load();
  loadToken();

  WiFi.onEvent([](WiFiEvent_t event, WiFiEventInfo_t info) {
    if (event == ARDUINO_EVENT_WIFI_STA_DISCONNECTED) lastDisconnectReason = info.wifi_sta_disconnected.reason;
  });

  BootMode mode = WifiStore::bootMode();
  Serial.printf("\nFitTap %s, boot mode %u\n", FIRMWARE_VERSION, mode);
  Serial.printf("Token: %s\n", tokenSource());   // where it comes from, never the token
  logHeap("boot");
  if (esp_reset_reason() == ESP_RST_TASK_WDT) Serial.println("Restarted by the watchdog: the program was hanging.");
  startWatchdog();
  // No token yet: setup mode (the page only; it has no time limit then).
  if (mode == MODE_NORMAL && !hasToken()) {
    Serial.println("No token yet: setup mode until a token is pasted on the setup page");
    mode = MODE_SETUP_PAGE;
  }
  if (mode != MODE_NORMAL) setupmode::run(mode);   // never returns

  // Normal mode: give the Bluetooth memory back (it cannot be used again
  // until a restart, which is why setup mode always restarts).
  esp_bt_controller_mem_release(ESP_BT_MODE_BTDM);
  logHeap("bt released");

  char version[24];
  snprintf(version, sizeof(version), "FitTap %s", FIRMWARE_VERSION);
  showText("Starting", version);

#ifdef SIMULATED_READER
  Serial.println("TEST MODE: no NFC reader. Type a card ID (8, 14 or 20 hex characters) and press Enter.");
  Serial.println(TEST_HELP);
#endif
  readerOk = startReader();
  readerCheckedMs = millis();
  if (!readerOk) {
    // Not a dead end: loop() keeps trying, and the setup button still works.
    Serial.println("PN532 not found. Check wiring and DIP switches.");
    showIdle();
    signal(false);
  }

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(false);          // we choose which network to try
  esp_wifi_set_country_code("PH", true); // Philippines: channels 1 to 13
  buildCandidates();
  if (candidateCount == 0) enterSetupMode("no saved network");
  beginTry(0);
}

void loop() {
  feedWatchdog();
#ifdef FITTAP_TEST_HANG
  if (millis() - bootMs > 60000) hangForTest();   // see secrets.example.h
#endif
  manageWifi();
  checkReader();

  // No network has worked for 2 minutes since starting: setup mode.
  if (!everConnected && millis() - bootMs > NO_WIFI_SETUP_MS) enterSetupMode("no Wi-Fi for 2 minutes");

  // Setup button held 5 seconds.
  if (setupButtonPressedFor(SETUP_HOLD_MS)) enterSetupMode("setup button");

  // "Wrong token" has been on the screen long enough.
  if (wrongTokenShown && millis() - wrongTokenMs >= WRONG_TOKEN_SHOW_MS) {
    wrongTokenShown = false;
    showIdle();
  }

  bool due = !heartbeatSent || millis() - lastHeartbeatMs >= HEARTBEAT_MS;
  // No heartbeat without a working reader: "Online" must mean "can read cards".
  if (readerOk && due && millis() - lastTapMs >= QUIET_AFTER_TAP_MS && WiFi.status() == WL_CONNECTED) sendHeartbeat();

  char id[21];
#ifndef SIMULATED_READER
  if (!readerOk) { delay(20); return; }
#endif
  if (!readCard(id, sizeof(id))) return;
  if (!readerOk) return;   // simulator: commands still work, taps do not
  if (!strcmp(id, lastUid) && millis() - lastTapMs < SAME_CARD_IGNORE_MS) return;
  strlcpy(lastUid, id, sizeof(lastUid));
  lastTapMs = millis();

  Serial.printf("Card: %s\n", id);
  showText("Checking", "");
  CheckResult result = checkOnline(id);
  if (result.answered) lastHeartbeatMs = millis();
  handleResult(result);
}
