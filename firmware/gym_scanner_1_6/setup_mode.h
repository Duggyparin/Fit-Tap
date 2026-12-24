// =====================================================================
// FitTap 1.6.0: SETUP MODE (scanner token, #36 FitTap-Setup page, #34 Bluetooth).
//
// Entered only by restarting with the boot mode saved in flash (see
// wifi_store.h), or at start when there is no token. No card reading and no
// HTTPS here, so Bluetooth, the access point and the web page have the
// memory to themselves.
//
//  - Access point "FitTap-Setup-XXXX", WPA2 with an 8-digit code shown on
//    the OLED (new each time). A captive page (http://192.168.4.1) has two
//    parts that each save alone:
//      1. Scanner token: pasted, cleaned and checked (token_rules.h), then
//         kept in flash. Never shown again, never printed.
//      2. Wi-Fi: lists the networks the scanner sees, takes a password and
//         TESTS it before saving. Restarts afterwards only if there is a
//         token.
//    "Finish" restarts the scanner once both are set.
//  - Bluetooth (NimBLE) as "FitTap-XXXX", the protocol in
//    src/lib/wifiSetup.ts: Wi-Fi only, never the token. The credentials need
//    an encrypted, authenticated link: the phone asks for the 6-digit
//    passkey on the OLED.
//  - Both run together if free memory stays above 40 KB; otherwise one at
//    a time and a short press of the setup button switches.
//  - Ends after a network is saved (restart), on Finish, after 5 minutes,
//    or early when a saved network can be seen again (and nobody is
//    connected).
//  - No token yet: the page only, no 5-minute limit, no early exit; the
//    screen says "No token yet".
// =====================================================================
#pragma once
#include <WiFi.h>
#include <WebServer.h>
#include <DNSServer.h>
#include <ArduinoJson.h>
#include "wifi_store.h"
#include "token_store.h"
#ifndef FITTAP_NO_BLE
#include <NimBLEDevice.h>
#endif

// Provided by the main sketch.
void showLines(const char *big, const char *l2, const char *l3, const char *l4);
void logHeap(const char *label);
void feedWatchdog();
extern WifiStore store;
extern volatile uint8_t lastDisconnectReason;
bool setupButtonPressedFor(unsigned long ms);
bool setupButtonShortPress();

namespace setupmode {

const unsigned long SETUP_TIMEOUT_MS = tokenrules::SETUP_TIME_LIMIT_MS;   // 5 minutes (with a token)
const unsigned long EARLY_EXIT_SCAN_MS = 30000;
const unsigned long TRY_TIMEOUT_MS = 15000;
const uint32_t BOTH_MIN_HEAP = 40000;     // decided 2026-12-14
const uint8_t MAX_LISTED = 8;

char apName[24];      // FitTap-Setup-XXXX
char bleName[16];     // FitTap-XXXX
char apCode[9];       // 8 digits
uint32_t passkey = 0; // 6 digits
BootMode mode = MODE_SETUP_BOTH;
unsigned long startedMs = 0;

struct Seen { char ssid[33]; int rssi; bool secured; };
Seen seen[MAX_LISTED];
uint8_t seenCount = 0;

WebServer web(80);
DNSServer dns;

[[noreturn]] void leave(const char *why);

// A result shown on the small screen for a while (the phone can lose the
// FitTap-Setup Wi-Fi while the scanner tests a network, so the page may
// never show it). showScreen() waits until it has been read.
const unsigned long RESULT_SHOW_MS = 20000;
unsigned long resultShownMs = 0;
bool resultOnScreen = false;
void showResult(const char *big, const char *l2, const char *l3, const char *l4) {
  showLines(big, l2, l3, l4);
  resultOnScreen = true;
  resultShownMs = millis();
}

// Is any network saved (setup mode, website list or secrets.h)?
bool anyNetwork() {
#ifdef WIFI_SSID
  return true;
#else
  return store.local.ssid[0] || store.serverCount > 0;
#endif
}

// A network to try, from the page or Bluetooth (handled in the loop, never
// inside a callback).
volatile bool pending = false;
bool pendingFromBle = false;
WifiNet pendingNet;

// ---------- Scanning ----------

void scan() {
  feedWatchdog();
  int n = WiFi.scanNetworks(false, false);
  seenCount = 0;
  for (int i = 0; i < n && seenCount < MAX_LISTED; i++) {   // strongest first
    String s = WiFi.SSID(i);
    if (s.length() == 0 || s.length() > 32) continue;        // hidden or invalid
    bool dup = false;
    for (uint8_t j = 0; j < seenCount; j++) dup |= strcmp(seen[j].ssid, s.c_str()) == 0;
    if (dup) continue;
    strlcpy(seen[seenCount].ssid, s.c_str(), sizeof(seen[seenCount].ssid));
    seen[seenCount].rssi = WiFi.RSSI(i);
    seen[seenCount].secured = WiFi.encryptionType(i) != WIFI_AUTH_OPEN;
    seenCount++;
  }
  WiFi.scanDelete();
  Serial.printf("Setup: %u networks seen\n", seenCount);
}

// Is a saved network in the last scan? (To leave setup mode early.)
bool savedNetworkVisible() {
  for (uint8_t j = 0; j < seenCount; j++) {
    if (store.local.ssid[0] && strcmp(store.local.ssid, seen[j].ssid) == 0) return true;
    for (uint8_t i = 0; i < store.serverCount; i++)
      if (strcmp(store.server[i].ssid, seen[j].ssid) == 0) return true;
#ifdef WIFI_SSID
    if (strcmp(WIFI_SSID, seen[j].ssid) == 0) return true;
#endif
  }
  return false;
}

// ---------- Trying a network ----------

// Tries the network as a station (the access point stays up). Returns
// "ok", "wrong_password", "not_found" or "failed".
const char *tryNetworkOnly(const WifiNet &net);

// Tries the network and shows the result on the small screen too.
const char *tryNetwork(const WifiNet &net) {
  char name[22];
  snprintf(name, sizeof(name), "%.21s", net.ssid);
  showLines("Wi-Fi test", name, "Trying...", "");
  const char *result = tryNetworkOnly(net);
  if (strcmp(result, "ok") == 0)
    showResult("Wi-Fi OK", name, "Saved", hasToken() ? "Restarting..." : "Now paste the token");
  else if (strcmp(result, "wrong_password") == 0) showResult("Wi-Fi", "Wrong password", "Nothing saved", name);
  else if (strcmp(result, "not_found") == 0) showResult("Wi-Fi", "Network not seen", "Nothing saved", name);
  else showResult("Wi-Fi", "Could not join", "Nothing saved", name);
  return result;
}

const char *tryNetworkOnly(const WifiNet &net) {
  Serial.printf("Setup: trying \"%s\"\n", net.ssid);
  lastDisconnectReason = 0;
  WiFi.begin(net.ssid, net.pass);
  unsigned long start = millis();
  while (millis() - start < TRY_TIMEOUT_MS) {
    if (WiFi.status() == WL_CONNECTED) return "ok";
    uint8_t r = lastDisconnectReason;
    if (r == WIFI_REASON_NO_AP_FOUND) return "not_found";
    if (r == WIFI_REASON_AUTH_FAIL || r == WIFI_REASON_4WAY_HANDSHAKE_TIMEOUT ||
        r == WIFI_REASON_HANDSHAKE_TIMEOUT || r == WIFI_REASON_MIC_FAILURE) return "wrong_password";
    // (No web.handleClient() here: this may run inside a page request.)
    dns.processNextRequest();
    feedWatchdog();
    delay(50);
  }
  WiFi.disconnect(false, false);
  return lastDisconnectReason == WIFI_REASON_NO_AP_FOUND ? "not_found" : "failed";
}

// ---------- Bluetooth (#34) ----------
#ifndef FITTAP_NO_BLE
const char *BLE_SERVICE = "6f1c0001-8b6e-4b8e-9c3a-2f7d0b5e4a10";
const char *BLE_NETWORKS = "6f1c0002-8b6e-4b8e-9c3a-2f7d0b5e4a10";
const char *BLE_CREDENTIALS = "6f1c0003-8b6e-4b8e-9c3a-2f7d0b5e4a10";
const char *BLE_STATUS = "6f1c0004-8b6e-4b8e-9c3a-2f7d0b5e4a10";
const char *BLE_COMMAND = "6f1c0005-8b6e-4b8e-9c3a-2f7d0b5e4a10";
const char *BLE_CODE = "6f1c0006-8b6e-4b8e-9c3a-2f7d0b5e4a10";

NimBLECharacteristic *chNetworks = nullptr;
NimBLECharacteristic *chStatus = nullptr;
bool bleOn = false;
volatile bool bleScanRequested = false;
volatile bool bleConnected = false;

void bleStatus(const char *s) {
  if (!chStatus) return;
  chStatus->setValue((const uint8_t *)s, strlen(s));
  chStatus->notify();
}

// The scan list as JSON [[ssid, rssi, secured], ...], kept under 500 bytes.
void bleUpdateNetworks() {
  if (!chNetworks) return;
  JsonDocument doc;
  JsonArray list = doc.to<JsonArray>();
  for (uint8_t i = 0; i < seenCount; i++) {
    JsonArray row = list.add<JsonArray>();
    row.add(seen[i].ssid);
    row.add(seen[i].rssi);
    row.add(seen[i].secured ? 1 : 0);
    if (measureJson(doc) > 500) { list.remove(list.size() - 1); break; }
  }
  char out[512];
  size_t len = serializeJson(doc, out, sizeof(out));
  chNetworks->setValue((const uint8_t *)out, len);
}

class ServerCallbacks : public NimBLEServerCallbacks {
  void onConnect(NimBLEServer *, NimBLEConnInfo &) override { bleConnected = true; }
  void onDisconnect(NimBLEServer *, NimBLEConnInfo &, int) override {
    bleConnected = false;
    NimBLEDevice::startAdvertising();
  }
};

class CommandCallbacks : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic *c, NimBLEConnInfo &) override {
    NimBLEAttValue v = c->getValue();
    if (v.length() == 4 && memcmp(v.data(), "scan", 4) == 0) bleScanRequested = true;
  }
};

class CodeCallbacks : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic *c, NimBLEConnInfo &) override {
    NimBLEAttValue v = c->getValue();
    char code[8] = {0};
    memcpy(code, v.data(), v.length() < 7 ? v.length() : 7);
    bleStatus((uint32_t)atol(code) == passkey && v.length() == 6 ? "code_ok" : "code_wrong");
  }
};

class CredentialCallbacks : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic *c, NimBLEConnInfo &info) override {
    // The stack only lets this write through on an encrypted, authenticated
    // link (WRITE_ENC | WRITE_AUTHEN); check again anyway.
    if (!info.isEncrypted() || !info.isAuthenticated()) { bleStatus("failed"); return; }
    NimBLEAttValue v = c->getValue();
    JsonDocument doc;
    if (deserializeJson(doc, (const char *)v.data(), v.length())) { bleStatus("failed"); return; }
    const char *ssid = doc["s"] | "";
    const char *pass = doc["p"] | "";
    if (!ssid[0] || strlen(ssid) > 32 || strlen(pass) > 63) { bleStatus("failed"); return; }
    WifiStore::copyNet(pendingNet, ssid, pass);
    pendingFromBle = true;
    pending = true;
  }
};

void bleStart() {
  NimBLEDevice::init(bleName);
  NimBLEDevice::setSecurityAuth(false, true, true);        // no bonding, MITM, secure connections
  NimBLEDevice::setSecurityIOCap(BLE_HS_IO_DISPLAY_ONLY);  // we show the passkey
  NimBLEDevice::setSecurityPasskey(passkey);
  NimBLEServer *server = NimBLEDevice::createServer();
  server->setCallbacks(new ServerCallbacks());
  NimBLEService *svc = server->createService(BLE_SERVICE);
  chNetworks = svc->createCharacteristic(BLE_NETWORKS, NIMBLE_PROPERTY::READ);
  svc->createCharacteristic(BLE_CREDENTIALS,
      NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_ENC | NIMBLE_PROPERTY::WRITE_AUTHEN)
      ->setCallbacks(new CredentialCallbacks());
  chStatus = svc->createCharacteristic(BLE_STATUS, NIMBLE_PROPERTY::READ | NIMBLE_PROPERTY::NOTIFY);
  svc->createCharacteristic(BLE_COMMAND, NIMBLE_PROPERTY::WRITE)->setCallbacks(new CommandCallbacks());
  svc->createCharacteristic(BLE_CODE, NIMBLE_PROPERTY::WRITE)->setCallbacks(new CodeCallbacks());
  svc->start();
  chStatus->setValue((const uint8_t *)"idle", 4);
  bleUpdateNetworks();
  NimBLEAdvertising *adv = NimBLEDevice::getAdvertising();
  adv->setName(bleName);
  adv->addServiceUUID(BLE_SERVICE);
  adv->enableScanResponse(true);
  adv->start();
  bleOn = true;
  Serial.printf("Setup: Bluetooth on as %s\n", bleName);
}
#endif

// ---------- The setup page (#36) ----------

// SSIDs come from anyone nearby: escape them before putting them in HTML.
void htmlEscape(String &out, const char *s) {
  for (; *s; s++) {
    switch (*s) {
      case '&': out += "&amp;"; break;
      case '<': out += "&lt;"; break;
      case '>': out += "&gt;"; break;
      case '"': out += "&quot;"; break;
      case '\'': out += "&#39;"; break;
      default: out += *s;
    }
  }
}

const char PAGE_HEAD[] PROGMEM = R"HTML(<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>FitTap scanner setup</title>
<style>body{font-family:system-ui,sans-serif;margin:0;padding:16px;background:#f3f6fa;color:#1e293b}
h1{font-size:22px;color:#14213D}label.n{display:flex;align-items:center;gap:10px;min-height:48px;padding:0 12px;
margin:6px 0;border:1px solid #dbe3ec;border-radius:12px;background:#fff}input[type=radio]{width:20px;height:20px}
input[type=text],input[type=password],textarea{width:100%;box-sizing:border-box;min-height:48px;font-size:16px;padding:0 12px;
border:1px solid #dbe3ec;border-radius:10px}textarea{padding:12px;font-family:monospace}
h2{font-size:18px;margin:28px 0 4px}.st{margin:4px 0 8px}button,a.b{display:block;width:100%;min-height:48px;margin-top:12px;
border:0;border-radius:10px;background:#2563EB;color:#fff;font-size:16px;font-weight:600;text-align:center;
line-height:48px;text-decoration:none}a.s{background:#fff;color:#2563EB;border:1px solid #dbe3ec}
.msg{padding:12px;border-radius:10px;margin:12px 0;background:#fff;border:2px solid #b45309}.ok{border-color:#15803d}
small{color:#64748b}</style></head><body><h1>FitTap scanner setup</h1>)HTML";

// What the page says about the token (never the token itself).
const char *tokenStatus() {
  if (tokenState.active[0])
    return tokenState.trial ? "Saved. The server checks it when the scanner is back online."
                            : "Saved. The server has accepted it.";
  if (hasToken()) return "Built into the program (secrets.h). Paste a token to replace it.";
  return "No token yet. The scanner cannot check cards without it.";
}

void sendPage(const char *message, bool good) {
  String html;
  html.reserve(4200);
  html += FPSTR(PAGE_HEAD);
  if (message) {
    html += good ? "<p class=\"msg ok\">" : "<p class=\"msg\">";
    html += message;
    html += "</p>";
  }
  // Part 1: the token. The box is always empty: a saved token is never sent back.
  html += "<h2>1. Scanner token</h2><p class=\"st\"><small>";
  html += tokenStatus();
  html += "</small></p><form method=\"post\" action=\"/token\"><label>Paste the token from FitTap Admin<br>"
          "<textarea name=\"token\" rows=\"3\" maxlength=\"300\" autocapitalize=\"none\" autocomplete=\"off\" "
          "autocorrect=\"off\" spellcheck=\"false\"></textarea></label>"
          "<button type=\"submit\">Save token</button></form>";
  // Part 2: the Wi-Fi.
  html += "<h2>2. Wi-Fi</h2><form method=\"post\" action=\"/connect\"><p>Networks this scanner can see (2.4 GHz):</p>";
  for (uint8_t i = 0; i < seenCount; i++) {
    html += "<label class=\"n\"><input type=\"radio\" name=\"ssid\" value=\"";
    htmlEscape(html, seen[i].ssid);
    html += "\"";
    if (i == 0) html += " checked";
    html += "><span>";
    htmlEscape(html, seen[i].ssid);
    html += seen[i].secured ? " &#128274;" : "";
    html += "<br><small>";
    html += seen[i].rssi >= -60 ? "strong" : seen[i].rssi >= -70 ? "good" : seen[i].rssi >= -80 ? "weak" : "very weak";
    html += " signal</small></span></label>";
  }
  html += "<label class=\"n\"><input type=\"radio\" name=\"ssid\" value=\"\"";
  if (seenCount == 0) html += " checked";
  html += "><span>Other network: <input type=\"text\" name=\"other\" autocapitalize=\"none\" "
          "autocomplete=\"off\" maxlength=\"32\"></span></label>"
          "<p><label>Password<br><input type=\"password\" name=\"pass\" maxlength=\"63\" "
          "autocomplete=\"off\"></label><br><small>Leave empty for an open network.</small></p>"
          "<button type=\"submit\">Connect</button></form><a class=\"b s\" href=\"/scan\">Look again</a>"
          "<p><small>The scanner tries the network before saving. Nothing is saved if it fails.</small></p>"
          // Part 3: done.
          "<h2>3. Finish</h2><form method=\"post\" action=\"/finish\">"
          "<button type=\"submit\">Finish and restart</button></form>"
          "<p><small>The scanner restarts and starts checking cards.</small></p></body></html>";
  web.send(200, "text/html; charset=utf-8", html);
}

// Part 1: a pasted token. Cleaned and checked; saved only when valid.
void handleToken() {
  char msg[140];
  bool changed = false;
  tokenrules::Check c = tokenrules::pasteToken(tokenKv, tokenState, web.arg("token").c_str(), BUILT_IN_TOKEN,
                                               changed, msg, sizeof(msg));
  if (c != tokenrules::CHECK_OK) {
    Serial.println("Setup: token not saved (not a valid token)");
    showResult("Token", "Not saved", "See the phone", "");
    sendPage(msg, false);
    return;
  }
  Serial.printf("Setup: token %s (%s)\n", changed ? "saved" : "unchanged", tokenSource());
  showResult("Token", "Saved", anyNetwork() ? "Press Finish" : "Now choose the Wi-Fi", "");
  if (!changed) sendPage("This token is already saved.", true);
  else if (anyNetwork()) sendPage("Token saved. Choose the Wi-Fi below if it changed, then press Finish.", true);
  else sendPage("Token saved. Now choose the Wi-Fi below.", true);
}

// Part 3: restart, once there is a token and a network.
void handleFinish() {
  tokenrules::FinishCheck f = tokenrules::finishCheck(hasToken(), anyNetwork());
  if (f == tokenrules::FINISH_NEED_TOKEN) { sendPage("Paste the scanner token first (part 1).", false); return; }
  if (f == tokenrules::FINISH_NEED_WIFI) { sendPage("Choose a Wi-Fi network first (part 2).", false); return; }
  showResult("Setup mode", "Done", "Restarting...", "");
  sendPage("Done. The scanner restarts now. You can rejoin your normal Wi-Fi.", true);
  delay(1500);
  leave("finish");
}

void handleRoot() { sendPage(nullptr, false); }

void handleScan() {
  scan();
#ifndef FITTAP_NO_BLE
  bleUpdateNetworks();
#endif
  sendPage("Looked again.", true);
}

// Captive portal: send every other address to the setup page.
void handleRedirect() {
  web.sendHeader("Location", String("http://") + WiFi.softAPIP().toString() + "/", true);
  web.send(302, "text/plain", "");
}

void handleConnect() {
  String ssid = web.arg("ssid");
  if (ssid.length() == 0) ssid = web.arg("other");
  String pass = web.arg("pass");
  if (ssid.length() == 0 || ssid.length() > 32) { sendPage("Choose a network.", false); return; }
  if (pass.length() > 0 && (pass.length() < 8 || pass.length() > 63)) {
    sendPage("A Wi-Fi password has 8 to 63 characters.", false);
    return;
  }
  WifiStore::copyNet(pendingNet, ssid.c_str(), pass.c_str());
  const char *result = tryNetwork(pendingNet);
  tokenrules::AfterWifi next = tokenrules::afterWifiTest(strcmp(result, "ok") == 0, hasToken());
  if (next != tokenrules::WIFI_NOT_SAVED) {
    store.saveLocal(pendingNet.ssid, pendingNet.pass);   // the Wi-Fi only; the token is not touched
    if (next == tokenrules::WIFI_SAVED_STAY) {
      // Without a token the scanner would only come back here: stay.
      sendPage("Connected! The scanner saved this network. Now paste the scanner token above (part 1).", true);
      return;
    }
    sendPage("Connected! The scanner saved this network and restarts now. You can rejoin your normal Wi-Fi.", true);
    delay(1500);
    WifiStore::setBootMode(MODE_NORMAL);
    ESP.restart();
  }
  if (strcmp(result, "wrong_password") == 0) sendPage("Wrong password. Nothing was saved.", false);
  else if (strcmp(result, "not_found") == 0) sendPage("The scanner cannot see that network (2.4 GHz? close enough?). Nothing was saved.", false);
  else sendPage("The scanner could not join. Nothing was saved. Try again.", false);
}

void pageStart() {
  WiFi.softAP(apName, apCode);
  delay(200);
  dns.start(53, "*", WiFi.softAPIP());
  web.on("/", HTTP_GET, handleRoot);
  web.on("/scan", HTTP_GET, handleScan);
  web.on("/connect", HTTP_POST, handleConnect);
  web.on("/token", HTTP_POST, handleToken);
  web.on("/finish", HTTP_POST, handleFinish);
  // Phones check these addresses to detect a sign-in page.
  web.on("/hotspot-detect.html", HTTP_GET, handleRoot);   // iPhone
  web.on("/generate_204", HTTP_GET, handleRedirect);       // Android
  web.on("/gen_204", HTTP_GET, handleRedirect);
  web.on("/connecttest.txt", HTTP_GET, handleRedirect);    // Windows
  web.onNotFound(handleRedirect);
  web.begin();
  Serial.printf("Setup: Wi-Fi \"%s\" on, page at http://%s\n", apName, WiFi.softAPIP().toString().c_str());
}

// ---------- Wokwi test mode only ----------
#ifdef SIMULATED_READER
// Wokwi has no access point for the setup page: "!token <token>" in the
// Serial Monitor does what the page's part 1 does (never printed back).
void serialToken() {
  static char line[320];
  static uint16_t len = 0;
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\r') continue;
    if (c != '\n') { if (len < sizeof(line) - 1) line[len++] = c; continue; }
    line[len] = 0;
    len = 0;
    if (strncmp(line, "!token ", 7) != 0) { Serial.println("Setup mode (test): type !token <token>"); continue; }
    char msg[140];
    bool changed = false;
    tokenrules::Check c2 = tokenrules::pasteToken(tokenKv, tokenState, line + 7, BUILT_IN_TOKEN, changed, msg, sizeof(msg));
    memset(line, 0, sizeof(line));
    Serial.printf("%s Token: %s\n", msg, tokenSource());
    if (c2 == tokenrules::CHECK_OK && anyNetwork()) leave("token from the Serial Monitor");
  }
}
#endif

// ---------- Main ----------

void showScreen() {
  unsigned long left = (SETUP_TIMEOUT_MS - (millis() - startedMs)) / 1000;
  char l2[24], l3[24], l4[24];
  bool page = mode != MODE_SETUP_BLE;
  bool ble = mode != MODE_SETUP_PAGE;
#ifdef FITTAP_NO_BLE
  ble = false;
#endif
  snprintf(l2, sizeof(l2), "%s", page ? apName : bleName);
  if (page) snprintf(l3, sizeof(l3), "Wi-Fi code %s", apCode);
  else snprintf(l3, sizeof(l3), "Bluetooth only");
  if (!hasToken()) snprintf(l4, sizeof(l4), "No token yet");   // no time limit then
  else if (ble) snprintf(l4, sizeof(l4), "BT %06lu  %lu:%02lu", (unsigned long)passkey, left / 60, left % 60);
  else snprintf(l4, sizeof(l4), "Time left %lu:%02lu", left / 60, left % 60);
  showLines("Setup mode", l2, l3, l4);
}

[[noreturn]] void leave(const char *why) {
  Serial.printf("Setup: leaving (%s)\n", why);
  WifiStore::setBootMode(MODE_NORMAL);
  delay(300);
  ESP.restart();
  while (true) {}
}

[[noreturn]] void run(BootMode m) {
  mode = m;
#ifdef FITTAP_NO_BLE
  mode = MODE_SETUP_PAGE;
#endif
  // No token: the page only, since the token never goes over Bluetooth.
  if (!tokenrules::setupLimits(hasToken()).bluetooth) mode = MODE_SETUP_PAGE;
  startedMs = millis();
  uint64_t mac = ESP.getEfuseMac();
  uint16_t tail = (uint16_t)((mac >> 32) & 0xFFFF);
  snprintf(apName, sizeof(apName), "FitTap-Setup-%04X", tail);
  snprintf(bleName, sizeof(bleName), "FitTap-%04X", tail);
  snprintf(apCode, sizeof(apCode), "%08lu", (unsigned long)(esp_random() % 100000000UL));
  passkey = 100000 + esp_random() % 900000;   // 6 digits, never starting with 0
  Serial.printf("Setup mode %u (1 both, 2 page, 3 Bluetooth)\n", mode);
  logHeap("setup start");

  WiFi.mode(WIFI_AP_STA);
  scan();
  if (mode != MODE_SETUP_BLE) pageStart();
#ifndef FITTAP_NO_BLE
  if (mode != MODE_SETUP_PAGE) bleStart();
  logHeap("setup running");
  // Not enough memory for both together: one at a time (decided 2026-12-14).
  if (mode == MODE_SETUP_BOTH && ESP.getMinFreeHeap() < BOTH_MIN_HEAP) {
    Serial.println("Setup: low memory with both on; switching to the page only");
    WifiStore::setBootMode(MODE_SETUP_PAGE);
    delay(300);
    ESP.restart();
  }
#endif
  showScreen();

  unsigned long lastScreen = 0, lastHeap = 0, lastEarlyScan = millis();
  while (true) {
    feedWatchdog();
    if (mode != MODE_SETUP_BLE) {
      dns.processNextRequest();
      web.handleClient();
    }
#ifndef FITTAP_NO_BLE
    if (bleOn && bleScanRequested) {
      bleScanRequested = false;
      bleStatus("scanning");
      scan();
      bleUpdateNetworks();
      bleStatus("ready");
    }
    if (bleOn && pending) {
      pending = false;
      bleStatus("trying");
      const char *result = tryNetwork(pendingNet);
      bleStatus(result);
      tokenrules::AfterWifi next = tokenrules::afterWifiTest(strcmp(result, "ok") == 0, hasToken());
      if (next != tokenrules::WIFI_NOT_SAVED) {
        store.saveLocal(pendingNet.ssid, pendingNet.pass);
        delay(1500);   // let the "ok" reach the phone
        if (next == tokenrules::WIFI_SAVED_RESTART) leave("network saved over Bluetooth");
      }
    }
#endif
#ifdef SIMULATED_READER
    serialToken();
#endif
    unsigned long now = millis();
    // Without a token, leaving would only bring the scanner back here (with
    // a new FitTap-Setup code): no time limit and no early exit then.
    bool tokenSet = hasToken();
    tokenrules::SetupLimits limits = tokenrules::setupLimits(tokenSet);
    tokenrules::setupTick(startedMs, now, tokenSet);   // the 5 minutes start once there is a token
    if (tokenrules::setupEnd(tokenSet, now - startedMs, false, false, false) == tokenrules::SETUP_END_TIME)
      leave("5 minutes are up");
    if (resultOnScreen && now - resultShownMs > RESULT_SHOW_MS) resultOnScreen = false;
    if (!resultOnScreen && now - lastScreen > 1000) { lastScreen = now; showScreen(); }
    if (now - lastHeap > 10000) { lastHeap = now; logHeap("setup"); }
    // A short press switches between the page and Bluetooth when they
    // cannot run together (not without a token: it needs the page).
    if (tokenSet && mode != MODE_SETUP_BOTH && setupButtonShortPress()) {
      WifiStore::setBootMode(mode == MODE_SETUP_PAGE ? MODE_SETUP_BLE : MODE_SETUP_PAGE);
      delay(300);
      ESP.restart();
    }
    // A saved network is back (e.g. the hotspot was turned on again) and
    // nobody is in the middle of setting up: go back to normal.
    if (limits.earlyExit && now - lastEarlyScan > EARLY_EXIT_SCAN_MS) {
      lastEarlyScan = now;
      bool busy = WiFi.softAPgetStationNum() > 0;
#ifndef FITTAP_NO_BLE
      busy |= bleConnected;
#endif
      if (!busy) {
        scan();
#ifndef FITTAP_NO_BLE
        bleUpdateNetworks();
#endif
        if (tokenrules::setupEnd(tokenSet, now - startedMs, true, savedNetworkVisible(), busy) ==
            tokenrules::SETUP_END_WIFI_BACK)
          leave("a saved network is back");
      }
    }
    delay(10);
  }
}

}  // namespace setupmode
