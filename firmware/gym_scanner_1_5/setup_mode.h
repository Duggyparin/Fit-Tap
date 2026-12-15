// =====================================================================
// FitTap 1.5.0: Wi-Fi SETUP MODE (#36 FitTap-Setup page, #34 Bluetooth).
//
// Entered only by restarting with the boot mode saved in flash (see
// wifi_store.h). No card reading and no HTTPS here, so Bluetooth, the access
// point and the web page have the memory to themselves.
//
//  - Access point "FitTap-Setup-XXXX", WPA2 with an 8-digit code shown on
//    the OLED (new each time). A captive page (http://192.168.4.1) lists the
//    networks the scanner sees, takes a password and TESTS it before saving.
//  - Bluetooth (NimBLE) as "FitTap-XXXX", the protocol in
//    src/lib/wifiSetup.ts. The credentials need an encrypted, authenticated
//    link: the phone asks for the 6-digit passkey on the OLED.
//  - Both run together if free memory stays above 40 KB; otherwise one at
//    a time and a short press of the setup button switches.
//  - Ends after a network is saved (restart), after 5 minutes, or early
//    when a saved network can be seen again (and nobody is connected).
// =====================================================================
#pragma once
#include <WiFi.h>
#include <WebServer.h>
#include <DNSServer.h>
#include <ArduinoJson.h>
#include "wifi_store.h"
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

const unsigned long SETUP_TIMEOUT_MS = 5UL * 60UL * 1000UL;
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
const char *tryNetwork(const WifiNet &net) {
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
input[type=text],input[type=password]{width:100%;box-sizing:border-box;min-height:48px;font-size:16px;padding:0 12px;
border:1px solid #dbe3ec;border-radius:10px}button,a.b{display:block;width:100%;min-height:48px;margin-top:12px;
border:0;border-radius:10px;background:#2563EB;color:#fff;font-size:16px;font-weight:600;text-align:center;
line-height:48px;text-decoration:none}a.s{background:#fff;color:#2563EB;border:1px solid #dbe3ec}
.msg{padding:12px;border-radius:10px;margin:12px 0;background:#fff;border:2px solid #b45309}.ok{border-color:#15803d}
small{color:#64748b}</style></head><body><h1>FitTap scanner Wi-Fi</h1>)HTML";

void sendPage(const char *message, bool good) {
  String html;
  html.reserve(3000);
  html += FPSTR(PAGE_HEAD);
  if (message) {
    html += good ? "<p class=\"msg ok\">" : "<p class=\"msg\">";
    html += message;
    html += "</p>";
  }
  html += "<form method=\"post\" action=\"/connect\"><p>Networks this scanner can see (2.4 GHz):</p>";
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
          "<p><small>The scanner tries the network before saving. Nothing is saved if it fails.</small></p></body></html>";
  web.send(200, "text/html; charset=utf-8", html);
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
  if (strcmp(result, "ok") == 0) {
    store.saveLocal(pendingNet.ssid, pendingNet.pass);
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
  // Phones check these addresses to detect a sign-in page.
  web.on("/hotspot-detect.html", HTTP_GET, handleRoot);   // iPhone
  web.on("/generate_204", HTTP_GET, handleRedirect);       // Android
  web.on("/gen_204", HTTP_GET, handleRedirect);
  web.on("/connecttest.txt", HTTP_GET, handleRedirect);    // Windows
  web.onNotFound(handleRedirect);
  web.begin();
  Serial.printf("Setup: Wi-Fi \"%s\" on, page at http://%s\n", apName, WiFi.softAPIP().toString().c_str());
}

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
  if (ble) snprintf(l4, sizeof(l4), "BT %06lu  %lu:%02lu", (unsigned long)passkey, left / 60, left % 60);
  else snprintf(l4, sizeof(l4), "Time left %lu:%02lu", left / 60, left % 60);
  showLines("Wi-Fi setup", l2, l3, l4);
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
      if (strcmp(result, "ok") == 0) {
        store.saveLocal(pendingNet.ssid, pendingNet.pass);
        delay(1500);   // let the "ok" reach the phone
        leave("network saved over Bluetooth");
      }
    }
#endif
    unsigned long now = millis();
    if (now - startedMs > SETUP_TIMEOUT_MS) leave("5 minutes are up");
    if (now - lastScreen > 1000) { lastScreen = now; showScreen(); }
    if (now - lastHeap > 10000) { lastHeap = now; logHeap("setup"); }
    // A short press switches between the page and Bluetooth when they
    // cannot run together.
    if (mode != MODE_SETUP_BOTH && setupButtonShortPress()) {
      WifiStore::setBootMode(mode == MODE_SETUP_PAGE ? MODE_SETUP_BLE : MODE_SETUP_PAGE);
      delay(300);
      ESP.restart();
    }
    // A saved network is back (e.g. the hotspot was turned on again) and
    // nobody is in the middle of setting up: go back to normal.
    if (now - lastEarlyScan > EARLY_EXIT_SCAN_MS) {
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
        if (savedNetworkVisible()) leave("a saved network is back");
      }
    }
    delay(10);
  }
}

}  // namespace setupmode
