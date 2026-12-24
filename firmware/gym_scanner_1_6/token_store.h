// =====================================================================
// FitTap 1.6.0: the scanner token in flash (Preferences "fittap"), using the
// rules in token_rules.h (tested on a PC: firmware/tests/token_rules_test.cpp).
//
// The token in flash comes first; SCANNER_TOKEN in secrets.h is only a
// fallback for scanners set up the old way. The token is never printed or
// shown: only "none / in flash / built in" and "on trial" are.
// =====================================================================
#pragma once
#include <Preferences.h>
#include "token_rules.h"

#ifdef SCANNER_TOKEN
const char *const BUILT_IN_TOKEN = SCANNER_TOKEN;   // optional in 1.6.0
#else
const char *const BUILT_IN_TOKEN = "";
#endif

// The KV interface token_rules.h expects, on Preferences. Every call opens
// and closes the namespace, like wifi_store.h, so each write is committed.
struct PrefsKV {
  size_t getStr(const char *key, char *buf, size_t size) {
    buf[0] = 0;
    Preferences p;
    if (!p.begin("fittap", true)) return 0;   // nothing saved yet
    size_t n = p.isKey(key) ? p.getString(key, buf, size) : 0;
    p.end();
    return n;
  }
  void putStr(const char *key, const char *value) {
    Preferences p;
    p.begin("fittap", false);
    p.putString(key, value);
    p.end();
  }
  bool getBool(const char *key, bool fallback) {
    Preferences p;
    if (!p.begin("fittap", true)) return fallback;
    bool v = p.isKey(key) ? p.getBool(key, fallback) : fallback;
    p.end();
    return v;
  }
  void putBool(const char *key, bool value) {
    Preferences p;
    p.begin("fittap", false);
    p.putBool(key, value);
    p.end();
  }
  void remove(const char *key) {
    Preferences p;
    p.begin("fittap", false);
    if (p.isKey(key)) p.remove(key);
    p.end();
  }
};

PrefsKV tokenKv;
tokenrules::State tokenState;

void loadToken() { tokenrules::load(tokenKv, tokenState); }

// The token to send ("" = none: the scanner goes to setup mode).
const char *currentToken() { return tokenrules::effective(tokenState, BUILT_IN_TOKEN); }
bool hasToken() { return currentToken()[0] != 0; }

// Where the token comes from, for the Serial Monitor (never the token).
const char *tokenSource() {
  if (tokenState.active[0]) return tokenState.trial ? "in flash, on trial" : "in flash";
  return hasToken() ? "built in (secrets.h)" : "none";
}
