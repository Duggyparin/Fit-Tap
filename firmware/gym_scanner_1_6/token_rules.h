// =====================================================================
// FitTap 1.6.0: the scanner token rules. Plain C++ with no ESP32 code, so the
// same file is tested on a PC (firmware/tests/token_rules_test.cpp).
//
// One program for every scanner: each scanner's token is pasted on the
// FitTap-Setup page and kept in flash (Preferences "fittap", keys "tok",
// "tok_old", "tok_trial"). SCANNER_TOKEN in secrets.h is only a fallback
// when the flash has no token.
//
//  1. Cleaning: spaces, tabs, line breaks (and the invisible spaces phones
//     add when copying) are removed. Then exactly 48 characters, only 0-9
//     and a-f, or a plain message says why not.
//  2. Trial: a new token is "on trial" until the server answers a
//     heartbeat. The token it replaces stays in flash until then.
//     - 200: the new token stays; the old one is deleted.
//     - 401 and there is an old token: back to the old one ("Wrong token").
//     - 401 and no old token: the new one stays ("Not active yet"); keep
//       trying (a scanner in stock is refused until it is moved to a gym).
//     - No answer: nothing changes; keep trying.
//  3. Power cuts: every change writes the flash keys in an order that can
//     be cut at any point without losing a token the server accepted.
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
// first character that is not 0-9 or a-f, 0 if none.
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
    count++;
    if (!badAt && !isTokenChar(*p)) badAt = count;
    if (kept < TOKEN_LEN) buf[kept++] = *p;
    p++;
  }
  if (count == 0) return CHECK_EMPTY;
  if (badAt) return CHECK_BAD_CHAR;
  if (count < TOKEN_LEN) return CHECK_TOO_SHORT;
  if (count > TOKEN_LEN) return CHECK_TOO_LONG;
  memcpy(out, buf, TOKEN_LEN);
  out[TOKEN_LEN] = 0;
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
               "Character %u is not allowed: a token has only the digits 0-9 and the small letters a-f.",
               (unsigned)badAt);
      break;
  }
}

// ---------- 2. The token in use and its trial ----------

struct State {
  char active[TOKEN_BUF] = "";  // the token in flash ("" = none)
  char old[TOKEN_BUF] = "";     // kept while `active` is on trial ("" = none)
  bool trial = false;           // `active` not yet accepted by the server
};

// The token to send: the one in flash, else the built-in one (if valid),
// else "" (no token: setup mode).
inline const char *effective(const State &s, const char *fallback) {
  if (s.active[0]) return s.active;
  return isValidToken(fallback) ? fallback : "";
}

enum Verdict : uint8_t {
  V_NONE,          // 200 with a token that was already accepted
  V_CONFIRMED,     // 200: the new token is accepted, the old one deleted
  V_WRONG_TOKEN,   // 401 on trial: back to the old token
  V_NOT_ACTIVE,    // 401 on trial, no old token: keep it, keep trying
  V_REFUSED,       // 401 with an accepted token: revoked, rotated or in stock
  V_NO_ANSWER,     // anything else: nothing changes, keep trying
};

// Flash keys. KV is anything with:
//   size_t getStr(const char *key, char *buf, size_t size)   ("" if missing)
//   void   putStr(const char *key, const char *value)
//   bool   getBool(const char *key, bool fallback)
//   void   putBool(const char *key, bool value)
//   void   remove(const char *key)
// (the scanner uses Preferences; the PC test uses a map that can "lose power").
const char *const KEY_TOKEN = "tok";
const char *const KEY_OLD = "tok_old";
const char *const KEY_TRIAL = "tok_trial";

// Reads the state and repairs what a power cut can leave behind.
template <class KV>
void load(KV &kv, State &s) {
  kv.getStr(KEY_TOKEN, s.active, TOKEN_BUF);
  kv.getStr(KEY_OLD, s.old, TOKEN_BUF);
  s.trial = kv.getBool(KEY_TRIAL, false);
  if (!isValidToken(s.active)) s.active[0] = 0;
  if (!isValidToken(s.old)) s.old[0] = 0;
  if (!s.active[0]) s.trial = false;           // nothing on trial
  if (!s.trial && s.old[0]) {                  // a confirm or revert was cut short
    s.old[0] = 0;
    kv.remove(KEY_OLD);
  }
}

// Saves a cleaned, valid token from the setup page. Returns false when
// nothing changed (it is already the token in use or on trial).
// Write order: the old token first, then "on trial", then the new token.
// A cut before the last write leaves the old token in use.
template <class KV>
bool saveNew(KV &kv, State &s, const char *token, const char *fallback) {
  if (!isValidToken(token)) return false;
  if (strcmp(s.active, token) == 0) return false;           // already in flash
  if (s.trial && s.old[0] && strcmp(s.old, token) == 0) {
    // The old (accepted) token pasted again: simply go back to it, in the
    // same safe order as a refused trial.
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
  // On trial already: keep the old token that the server once accepted.
  s.trial = true;
  kv.putBool(KEY_TRIAL, true);
  strcpy(s.active, token);
  kv.putStr(KEY_TOKEN, s.active);
  return true;
}

// The server's answer to a heartbeat (HTTP status; 0 = no answer).
template <class KV>
Verdict onAnswer(KV &kv, State &s, int httpCode) {
  if (httpCode == 200) {
    if (!s.trial) return V_NONE;
    // Write order: "not on trial" first, then delete the old token.
    s.trial = false;
    kv.putBool(KEY_TRIAL, false);
    s.old[0] = 0;
    kv.remove(KEY_OLD);
    return V_CONFIRMED;
  }
  if (httpCode == 401) {
    if (s.trial && s.old[0]) {
      // Write order: the old token back first, then "not on trial", then
      // delete the copy. A cut leaves the old token in use.
      strcpy(s.active, s.old);
      kv.putStr(KEY_TOKEN, s.active);
      s.trial = false;
      kv.putBool(KEY_TRIAL, false);
      s.old[0] = 0;
      kv.remove(KEY_OLD);
      return V_WRONG_TOKEN;
    }
    if (s.trial) return V_NOT_ACTIVE;
    return V_REFUSED;
  }
  return V_NO_ANSWER;
}

}  // namespace tokenrules
