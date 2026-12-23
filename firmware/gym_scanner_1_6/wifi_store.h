// =====================================================================
// FitTap 1.5.0: Wi-Fi networks and the boot mode, kept in the ESP32's flash
// (Preferences / NVS, namespace "fittap"). Survives restarts and power cuts.
//
//   local   the network typed on the scanner in setup mode (#34/#36).
//           Tried FIRST, never overwritten by the website list (decided
//           2026-12-14). Cleared only by the owner's "Forget".
//   server  up to 3 networks from the website (#35), in order, with the
//           list version they came with.
//   mode    0 = normal, 1 = setup (Bluetooth + page), 2 = setup (page
//           only), 3 = setup (Bluetooth only). Setup is always entered by
//           saving the mode and restarting.
//
// Passwords are stored WITHOUT encryption (no flash encryption, decided
// 2026-12-14): after a lost or stolen scanner, change the Wi-Fi password.
// Passwords are never printed to the Serial Monitor.
// =====================================================================
#pragma once
#include <Preferences.h>

struct WifiNet {
  char ssid[33];   // up to 32 bytes + end
  char pass[64];   // up to 63 characters + end ("" = open network)
};

const uint8_t MAX_SERVER_NETS = 3;

enum BootMode : uint8_t {
  MODE_NORMAL = 0,
  MODE_SETUP_BOTH = 1,
  MODE_SETUP_PAGE = 2,
  MODE_SETUP_BLE = 3,
};

struct WifiStore {
  WifiNet  local;                       // ssid[0] == 0 = none
  WifiNet  server[MAX_SERVER_NETS];
  uint8_t  serverCount = 0;
  uint32_t version = 0;                 // the website list version we have

  void load() {
    Preferences p;
    p.begin("fittap", true);
    readNet(p, "l", local);
    serverCount = p.getUChar("ncount", 0);
    if (serverCount > MAX_SERVER_NETS) serverCount = MAX_SERVER_NETS;
    for (uint8_t i = 0; i < serverCount; i++) {
      char key[3] = {'n', char('0' + i), 0};
      readNet(p, key, server[i]);
    }
    version = p.getUInt("ver", 0);
    p.end();
  }

  void saveLocal(const char *ssid, const char *pass) {
    copyNet(local, ssid, pass);
    Preferences p;
    p.begin("fittap", false);
    writeNet(p, "l", local);
    p.end();
  }

  void clearLocal() {
    local.ssid[0] = 0;
    local.pass[0] = 0;
    Preferences p;
    p.begin("fittap", false);
    p.remove("l_s");
    p.remove("l_p");
    p.end();
  }

  // Replaces the whole website list (version + up to 3 networks).
  void saveServer(uint32_t newVersion, const WifiNet *nets, uint8_t count) {
    if (count > MAX_SERVER_NETS) count = MAX_SERVER_NETS;
    Preferences p;
    p.begin("fittap", false);
    for (uint8_t i = 0; i < MAX_SERVER_NETS; i++) {
      char key[3] = {'n', char('0' + i), 0};
      if (i < count) {
        server[i] = nets[i];
        writeNet(p, key, server[i]);
      } else {
        char ks[5] = {'n', char('0' + i), '_', 's', 0};
        char kp[5] = {'n', char('0' + i), '_', 'p', 0};
        p.remove(ks);
        p.remove(kp);
      }
    }
    serverCount = count;
    version = newVersion;
    p.putUChar("ncount", count);
    p.putUInt("ver", newVersion);
    p.end();
  }

  static BootMode bootMode() {
    Preferences p;
    p.begin("fittap", true);
    uint8_t m = p.getUChar("mode", MODE_NORMAL);
    p.end();
    return m <= MODE_SETUP_BLE ? (BootMode)m : MODE_NORMAL;
  }

  static void setBootMode(BootMode m) {
    Preferences p;
    p.begin("fittap", false);
    p.putUChar("mode", (uint8_t)m);
    p.end();
  }

  static void copyNet(WifiNet &n, const char *ssid, const char *pass) {
    strlcpy(n.ssid, ssid ? ssid : "", sizeof(n.ssid));
    strlcpy(n.pass, pass ? pass : "", sizeof(n.pass));
  }

 private:
  // Keys: "<prefix>_s" (name) and "<prefix>_p" (password).
  static void readNet(Preferences &p, const char *prefix, WifiNet &n) {
    char ks[8], kp[8];
    snprintf(ks, sizeof(ks), "%s_s", prefix);
    snprintf(kp, sizeof(kp), "%s_p", prefix);
    n.ssid[0] = 0;
    n.pass[0] = 0;
    p.getString(ks, n.ssid, sizeof(n.ssid));
    p.getString(kp, n.pass, sizeof(n.pass));
  }
  static void writeNet(Preferences &p, const char *prefix, const WifiNet &n) {
    char ks[8], kp[8];
    snprintf(ks, sizeof(ks), "%s_s", prefix);
    snprintf(kp, sizeof(kp), "%s_p", prefix);
    p.putString(ks, n.ssid);
    p.putString(kp, n.pass);
  }
};
