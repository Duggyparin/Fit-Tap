// =====================================================================
// FitTap 1.6.0: the scanner token rules and the setup-mode rules. Plain C++
// with no ESP32 code, so the same file is tested on a PC
// (firmware/tests/token_rules_test.cpp).
//
// One program for every scanner: each scanner's token is pasted on the
// FitTap-Setup page and kept in flash (Preferences "fittap", keys "tok",
// "tok_old", "tok_trial"). SCANNER_TOKEN in secrets.h is only a fallback
// when the flash has no token.
//
//  1. Cleaning: spaces, tabs, line breaks (and the invisible spaces phones
//     add when copying) are removed and capitals become small letters. Then
//     exactly 48 characters, only 0-9 and a-f, or a plain message says why.
//  2. Trial: a new token is "on trial" and the token it replaces is kept,
//     until the server accepts one of them (200):
//     - the new token is tried first. 200: it stays, the old one is
//       deleted, and the website's Wi-Fi list is forgotten (version 0: list
//       numbers count per gym, so another gym's list could have the same
//       number). The network set on the scanner itself stays.
//     - 401: the old token is tried right away. 200: it stays, the new one
//       is deleted ("Wrong token").
//     - both 401 (or 401 and there is no old token): both are kept, "Not
//       active / Check FitTap Admin", tried again at the next heartbeat (a
//       scanner in stock is refused until it is moved to a gym).
//     - no answer or a server error (500): nothing changes.
//  3. Power cuts: every change writes the flash keys in an order that can
//     be cut at any point without losing a token.
//  4. Setup mode: without a token there is no time limit, no early exit and
//     no Bluetooth (the token only goes in through the page); the token and
//     the Wi-Fi are saved separately.
//
// Never print or show a token: these functions only say what happened.
// =====================================================================
#pragma once
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

namespace tokenrules {

const size_t TOKEN_LEN = 48;
const size_t TOKEN_BUF = TOKEN_LEN + 1;

// ---------- 1. Cleaning a pasted token ----------

enum Check : uint8_t { CHECK_OK, CHECK_EMPTY, CHECK_TOO_SHORT, CHECK_TOO_LONG, CHECK_BAD_CHAR };

inline bool isTokenChar(char c) { return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'); }

// Bytes to skip at p: ASCII spaces and line breaks, and the UTF-8 invisible
// spaces phones add when copying (no-break space, zero-width spaces, BOM).
inline size_t skippable(const char *p) {
  unsigned char c = (unsigned char)p[0];
  if (c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == '\v' || c == '\f') return 1;
  if (c == 0xC2 && (unsigned char)p[1] == 0xA0) return 2;                      // no-break space
  if (c == 0xE2 && (unsigned char)p[1] == 0x80) {
    unsigned char d = (unsigned char)p[2];
    if (d == 0x8B || d == 0x8C || d == 0x8D || d == 0xAF) return 3;            // zero-width, narrow no-break
  }
  if (c == 0xEF && (unsigned char)p[1] == 0xBB && (unsigned char)p[2] == 0xBF) return 3;  // BOM
  return 0;
}

// out (TOKEN_BUF bytes) gets the cleaned token, or "" when it is not valid.
// count = characters left after cleaning; badAt = position (from 1) of the
// first character that is not 0-9 or a-f (after making capitals small), 0
// if none.
inline Check cleanToken(const char *raw, char *out, size_t &count, size_t &badAt) {
  count = 0;
  badAt = 0;
  out[0] = 0;
  char buf[TOKEN_BUF];
  size_t kept = 0;
  const char *p = raw ? raw : "";
  while (*p) {
    size_t skip = skippable(p);
    if (skip) { p += skip; continue; }
    char ch = *p;
    if (ch >= 'A' && ch <= 'Z') ch = (char)(ch - 'A' + 'a');   // capitals from auto-capitalize
    count++;
    if (!badAt && !isTokenChar(ch)) badAt = count;
    if (kept < TOKEN_LEN) buf[kept++] = ch;
    p++;
  }
  memset(buf + kept, 0, sizeof(buf) - kept);
  if (count == 0) return CHECK_EMPTY;
  if (badAt) { memset(buf, 0, sizeof(buf)); return CHECK_BAD_CHAR; }
  if (count < TOKEN_LEN) { memset(buf, 0, sizeof(buf)); return CHECK_TOO_SHORT; }
  if (count > TOKEN_LEN) { memset(buf, 0, sizeof(buf)); return CHECK_TOO_LONG; }
  memcpy(out, buf, TOKEN_LEN);
  out[TOKEN_LEN] = 0;
  memset(buf, 0, sizeof(buf));
  return CHECK_OK;
}

// A token as stored or built in: exactly 48 of 0-9 / a-f, nothing else.
inline bool isValidToken(const char *t) {
  if (!t) return false;
  size_t n = 0;
  for (; t[n]; n++) if (n >= TOKEN_LEN || !isTokenChar(t[n])) return false;
  return n == TOKEN_LEN;
}

// The message for the setup page (never contains the token).
inline void describe(Check c, size_t count, size_t badAt, char *out, size_t size) {
  switch (c) {
    case CHECK_OK:
      snprintf(out, size, "Token saved.");
      break;
    case CHECK_EMPTY:
      snprintf(out, size, "Paste the scanner token first.");
      break;
    case CHECK_TOO_SHORT:
      snprintf(out, size, "Too short: %u of 48 characters. Copy the whole token again.", (unsigned)count);
      break;
    case CHECK_TOO_LONG:
      snprintf(out, size, "Too long: %u characters, but a token has exactly 48. Copy only the token.",
               (unsigned)count);
      break;
    case CHECK_BAD_CHAR:
      snprintf(out, size,
               "Character %u is not allowed: a token has only the digits 0-9 and the letters a-f.",
               (unsigned)badAt);
      break;
  }
}

// ---------- 2. The token in use and its trial ----------

struct State {
  char active[TOKEN_BUF] = "";  // the token in flash ("" = none); the new one while on trial
  char old[TOKEN_BUF] = "";     // kept while `active` is on trial ("" = none)
  bool trial = false;           // `active` not yet accepted by the server
  bool tryingOld = false;       // memory only: the new one was refused, now asking with the old one
};

// The token to send: the old one right after the new one was refused, else
// the one in flash, else the built-in one (if valid), else "" (no token:
// setup mode).
inline const char *effective(const State &s, const char *fallback) {
  if (s.trial && s.tryingOld && s.old[0]) return s.old;
  if (s.active[0]) return s.active;
  return isValidToken(fallback) ? fallback : "";
}

enum Verdict : uint8_t {
  V_NONE,          // 200 with a token that was already accepted
  V_CONFIRMED,     // 200 for the new token: kept, the old one deleted, Wi-Fi list forgotten
  V_TRY_OLD,       // 401 for the new token: ask again right away with the old one
  V_WRONG_TOKEN,   // 200 for the old token: kept, the new one deleted
  V_NOT_ACTIVE,    // 401 for both (or no old one): both kept, try again later
  V_REFUSED,       // 401 with an accepted token (in stock, repair, rotated, revoked): kept, "Not active"
  V_NO_ANSWER,     // anything else: nothing changes, keep trying
};

// Flash keys. KV is anything with:
//   size_t getStr(const char *key, char *buf, size_t size)   ("" if missing)
//   void   putStr(const char *key, const char *value)
//   bool   getBool(const char *key, bool fallback)
//   void   putBool(const char *key, bool value)
//   void   remove(const char *key)
// (the scanner uses Preferences; the PC test uses a map that can "lose power").
// The Wi-Fi keys of wifi_store.h ("l_s", "l_p", "n0_s"..., "ncount", "ver",
// "mode") are different, so saving one never touches the other.
const char *const KEY_TOKEN = "tok";
const char *const KEY_OLD = "tok_old";
const char *const KEY_TRIAL = "tok_trial";

// Reads the state and repairs what a power cut can leave behind.
template <class KV>
void load(KV &kv, State &s) {
  kv.getStr(KEY_TOKEN, s.active, TOKEN_BUF);
  kv.getStr(KEY_OLD, s.old, TOKEN_BUF);
  s.trial = kv.getBool(KEY_TRIAL, false);
  s.tryingOld = false;
  if (!isValidToken(s.active)) s.active[0] = 0;
  if (!isValidToken(s.old)) s.old[0] = 0;
  if (!s.active[0] && s.old[0]) {              // cut while writing the new token
    strcpy(s.active, s.old);
    kv.putStr(KEY_TOKEN, s.active);
  }
  if (!s.active[0]) s.trial = false;           // nothing on trial
  if (s.trial && s.old[0] && strcmp(s.active, s.old) == 0) {
    s.trial = false;                           // going back to the old token was cut short
    kv.putBool(KEY_TRIAL, false);
  }
  if (!s.trial && s.old[0]) {                  // a confirm or a going back was cut short
    s.old[0] = 0;
    kv.remove(KEY_OLD);
  }
}

// Saves a cleaned, valid token from the setup page. Returns false when
// nothing changed (it is already the token in use or on trial). Touches only
// the token keys, never the Wi-Fi.
// Write order: the old token first, then "on trial", then the new token.
// A cut before the last write leaves the old token in use.
template <class KV>
bool saveNew(KV &kv, State &s, const char *token, const char *fallback) {
  if (!isValidToken(token)) return false;
  s.tryingOld = false;
  if (strcmp(s.active, token) == 0) return false;           // already in flash
  if (s.trial && s.old[0] && strcmp(s.old, token) == 0) {
    // The old token pasted again: simply go back to it, in the same safe
    // order as when the server accepts the old one.
    strcpy(s.active, s.old);
    kv.putStr(KEY_TOKEN, s.active);
    s.trial = false;
    kv.putBool(KEY_TRIAL, false);
    s.old[0] = 0;
    kv.remove(KEY_OLD);
    return true;
  }
  const char *current = effective(s, fallback);
  if (!s.active[0] && strcmp(current, token) == 0) {
    // The built-in token, now also in flash: nothing to try out.
    strcpy(s.active, token);
    kv.putStr(KEY_TOKEN, s.active);
    return true;
  }
  if (!s.trial) {
    // The token in use (flash or built in) becomes the one to go back to.
    strcpy(s.old, current);
    if (s.old[0]) kv.putStr(KEY_OLD, s.old);
    else kv.remove(KEY_OLD);
  }
  // On trial already: keep the old token, the one used before the trials.
  s.trial = true;
  kv.putBool(KEY_TRIAL, true);
  strcpy(s.active, token);
  kv.putStr(KEY_TOKEN, s.active);
  return true;
}

// The server's answer to a heartbeat (HTTP status; 0 = no answer).
// forgetWifiList() is called before a new token is marked accepted (so a
// power cut can never keep the token and the old gym's list together).
template <class KV, class ForgetList>
Verdict onAnswer(KV &kv, State &s, int httpCode, ForgetList forgetWifiList) {
  if (httpCode == 200) {
    if (!s.trial) return V_NONE;
    if (s.tryingOld && s.old[0]) {
      // The old token is accepted. Write order: the old token back first,
      // then "not on trial", then delete the copy.
      strcpy(s.active, s.old);
      kv.putStr(KEY_TOKEN, s.active);
      s.trial = false;
      kv.putBool(KEY_TRIAL, false);
      s.old[0] = 0;
      kv.remove(KEY_OLD);
      s.tryingOld = false;
      return V_WRONG_TOKEN;
    }
    // The new token is accepted. Write order: forget the Wi-Fi list, then
    // "not on trial", then delete the old token.
    forgetWifiList();
    s.trial = false;
    kv.putBool(KEY_TRIAL, false);
    s.old[0] = 0;
    kv.remove(KEY_OLD);
    s.tryingOld = false;
    return V_CONFIRMED;
  }
  if (httpCode == 401) {
    if (!s.trial) return V_REFUSED;
    if (!s.tryingOld && s.old[0]) {
      s.tryingOld = true;   // nothing is written: ask again now with the old one
      return V_TRY_OLD;
    }
    s.tryingOld = false;    // both refused: next time the new one first again
    return V_NOT_ACTIVE;
  }
  return V_NO_ANSWER;
}

// ---------- 3. Setup mode ----------

struct SetupLimits {
  bool timeLimit;   // ends after 5 minutes
  bool earlyExit;   // ends when a saved Wi-Fi is seen again
  bool bluetooth;   // Bluetooth may run (Wi-Fi only; never the token)
};

// Without a token, leaving setup mode would only bring the scanner straight
// back (with a new FitTap-Setup code each time): stay until there is one.
inline SetupLimits setupLimits(bool hasToken) { return SetupLimits{hasToken, hasToken, hasToken}; }

const unsigned long SETUP_TIME_LIMIT_MS = 5UL * 60UL * 1000UL;

// Called every loop: while there is no token the 5 minutes do not run (they
// start when a token is saved).
inline void setupTick(unsigned long &startMs, unsigned long nowMs, bool hasToken) {
  if (!setupLimits(hasToken).timeLimit) startMs = nowMs;
}

enum SetupEnd : uint8_t { SETUP_STAY, SETUP_END_TIME, SETUP_END_WIFI_BACK };

// Should setup mode end now? `scanned` = a fresh Wi-Fi scan was just made
// (every 30 s), `savedWifiSeen` = a saved network is in it, `someoneConnected`
// = a phone is on FitTap-Setup (or Bluetooth).
inline SetupEnd setupEnd(bool hasToken, unsigned long msSinceStart, bool scanned, bool savedWifiSeen,
                         bool someoneConnected) {
  SetupLimits l = setupLimits(hasToken);
  if (l.timeLimit && msSinceStart > SETUP_TIME_LIMIT_MS) return SETUP_END_TIME;
  if (l.earlyExit && scanned && savedWifiSeen && !someoneConnected) return SETUP_END_WIFI_BACK;
  return SETUP_STAY;
}

enum AfterWifi : uint8_t { WIFI_NOT_SAVED, WIFI_SAVED_STAY, WIFI_SAVED_RESTART };

// After the Wi-Fi test: save only a network that worked (a wrong password
// changes nothing, the token included); restart only when there is a token.
inline AfterWifi afterWifiTest(bool joined, bool hasToken) {
  if (!joined) return WIFI_NOT_SAVED;
  return hasToken ? WIFI_SAVED_RESTART : WIFI_SAVED_STAY;
}

enum FinishCheck : uint8_t { FINISH_OK, FINISH_NEED_TOKEN, FINISH_NEED_WIFI };

// "Finish": needs a token and a saved network (a new token does not need
// the Wi-Fi password again).
inline FinishCheck finishCheck(bool hasToken, bool anyNetwork) {
  if (!hasToken) return FINISH_NEED_TOKEN;
  if (!anyNetwork) return FINISH_NEED_WIFI;
  return FINISH_OK;
}

// The page's part 1: clean, check and save a pasted token. `msg` gets what
// to show (never the token). Returns the check; `changed` = something saved.
template <class KV>
Check pasteToken(KV &kv, State &s, const char *raw, const char *fallback, bool &changed, char *msg, size_t size) {
  char clean[TOKEN_BUF];
  size_t count = 0, badAt = 0;
  changed = false;
  Check c = cleanToken(raw, clean, count, badAt);
  describe(c, count, badAt, msg, size);
  if (c == CHECK_OK) {
    changed = saveNew(kv, s, clean, fallback);
    if (!changed) snprintf(msg, size, "This token is already saved.");
  }
  memset(clean, 0, sizeof(clean));
  return c;
}

}  // namespace tokenrules
