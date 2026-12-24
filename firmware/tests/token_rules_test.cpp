// PC test of firmware 1.6.0's token and setup-mode rules
// (gym_scanner_1_6/token_rules.h). No ESP32 needed. Build and run (any C++17
// compiler), from the firmware folder:
//   zig c++ -std=c++17 -O1 -o token_rules_test.exe tests/token_rules_test.cpp
//   token_rules_test.exe
// The tokens below are made up for the test; they are not real tokens.
#include <cstdio>
#include <map>
#include <set>
#include <string>

#include "../gym_scanner_1_6/token_rules.h"

using namespace tokenrules;

static int failures = 0, checks = 0;
static void expect(bool ok, const char *what) {
  checks++;
  if (!ok) failures++;
  printf("%s  %s\n", ok ? "PASS" : "FAIL", what);
}

// Flash for the test: a map. After `budget` writes the "power is cut": later
// writes are lost, like on the scanner.
struct FakeFlash {
  std::map<std::string, std::string> kv;
  int budget = -1;  // -1 = no power cut
  int writes = 0;
  bool alive() { return budget < 0 || writes < budget; }
  size_t getStr(const char *key, char *buf, size_t size) {
    auto it = kv.find(key);
    std::string v = it == kv.end() ? "" : it->second;
    snprintf(buf, size, "%s", v.c_str());
    return v.size();
  }
  void putStr(const char *key, const char *value) { if (alive()) kv[key] = value; writes++; }
  bool getBool(const char *key, bool fallback) {
    auto it = kv.find(key);
    return it == kv.end() ? fallback : it->second == "1";
  }
  void putBool(const char *key, bool value) { if (alive()) kv[key] = value ? "1" : "0"; writes++; }
  void remove(const char *key) { if (alive()) kv.erase(key); writes++; }
};

// The website's Wi-Fi list version in the same flash ("ver", wifi_store.h):
// what the scanner's forget callback does, as one flash write.
static auto forgetIn(FakeFlash &f) {
  return [&f] { f.putStr("ver", "0"); };
}
static auto noForget = [] {};

static const std::string A(48, 'a');                     // an accepted token
static const std::string B = std::string(47, '1') + "f";  // a new token
static const std::string C(48, 'c');

static Check clean(const char *raw, std::string &out, size_t &count, size_t &badAt) {
  char buf[TOKEN_BUF];
  Check c = cleanToken(raw, buf, count, badAt);
  out = buf;
  return c;
}

static State fresh(FakeFlash &f) {
  State s;
  load(f, s);
  return s;
}

static bool has(const State &s, const std::string &t) { return std::string(s.active) == t || std::string(s.old) == t; }

// A scanner with A accepted.
static State withAccepted(FakeFlash &f) {
  State s = fresh(f);
  saveNew(f, s, A.c_str(), nullptr);
  onAnswer(f, s, 200, noForget);
  return s;
}

int main() {
  std::string out;
  size_t count, badAt;
  char msg[160];

  // ---------- Point 5: cleaning the token box ----------
  expect(clean(B.c_str(), out, count, badAt) == CHECK_OK && out == B, "good token: accepted as it is");
  expect(clean((std::string("  ") + B.substr(0, 20) + " \r\n" + B.substr(20, 20) + "\t" + B.substr(40) + "\n").c_str(),
               out, count, badAt) == CHECK_OK && out == B,
         "pasted with spaces, tabs and line breaks: they are removed");
  expect(clean((std::string("\xC2\xA0") + B.substr(0, 24) + "\xE2\x80\x8B" + B.substr(24) + "\xEF\xBB\xBF").c_str(),
               out, count, badAt) == CHECK_OK && out == B,
         "invisible spaces from a phone (no-break, zero-width, BOM): removed");
  std::string upper = B;
  for (char &ch : upper) ch = (char)toupper(ch);
  expect(clean(upper.c_str(), out, count, badAt) == CHECK_OK && out == B, "capitals (iPhone auto-capitals): made small, accepted");
  Check c = clean(B.substr(0, 40).c_str(), out, count, badAt);
  describe(c, count, badAt, msg, sizeof(msg));
  expect(c == CHECK_TOO_SHORT && count == 40 && out.empty() && std::string(msg).find("40 of 48") != std::string::npos,
         "too short: refused, says 40 of 48");
  c = clean((B + "ab").c_str(), out, count, badAt);
  describe(c, count, badAt, msg, sizeof(msg));
  expect(c == CHECK_TOO_LONG && count == 50 && out.empty() && std::string(msg).find("50 characters") != std::string::npos,
         "too long: refused, says 50 characters");
  c = clean(("Token: " + B).c_str(), out, count, badAt);
  expect(c == CHECK_BAD_CHAR && badAt == 1 && out.empty(), "extra words: refused at character 1");
  std::string bad = B;
  bad[10] = 'g';
  c = clean(bad.c_str(), out, count, badAt);
  describe(c, count, badAt, msg, sizeof(msg));
  expect(c == CHECK_BAD_CHAR && badAt == 11 && std::string(msg).find("0-9 and the letters a-f") != std::string::npos,
         "letter g: refused, says character 11 and 0-9 / a-f");
  c = clean("  \r\n ", out, count, badAt);
  describe(c, count, badAt, msg, sizeof(msg));
  expect(c == CHECK_EMPTY && std::string(msg).find("Paste") != std::string::npos, "only spaces: 'Paste the scanner token first'");
  expect(clean(nullptr, out, count, badAt) == CHECK_EMPTY, "nothing at all: empty");
  bool leak = false;
  for (Check k : {CHECK_OK, CHECK_EMPTY, CHECK_TOO_SHORT, CHECK_TOO_LONG, CHECK_BAD_CHAR}) {
    describe(k, 47, 3, msg, sizeof(msg));
    leak |= std::string(msg).find("111") != std::string::npos;
  }
  expect(!leak, "messages never contain the token");
  expect(!isValidToken("<token from FitTap Admin>") && isValidToken(A.c_str()),
         "the placeholder in secrets.example.h is not a token; a real-looking one is");

  // ---------- No token ----------
  {
    FakeFlash f;
    State s = fresh(f);
    expect(effective(s, "<token from FitTap Admin>")[0] == 0, "no token in flash, placeholder in secrets.h: no token (setup mode)");
    expect(effective(s, nullptr)[0] == 0, "no token in flash, none in secrets.h: no token (setup mode)");
    expect(effective(s, A.c_str()) == A, "no token in flash: the valid one from secrets.h is used");
  }

  // ---------- Point 2 and 3: a new token on trial ----------
  {  // New accepted: kept, old deleted, website Wi-Fi list forgotten, local network kept.
    FakeFlash f;
    State s = withAccepted(f);
    f.kv["ver"] = "7";
    f.kv["l_s"] = "GymLocal";
    saveNew(f, s, B.c_str(), nullptr);
    expect(s.trial && std::string(s.old) == A && f.kv["tok_old"] == A && effective(s, nullptr) == B,
           "new token: on trial and tried first, old token kept in flash");
    Verdict v = onAnswer(f, s, 200, forgetIn(f));
    State r = fresh(f);
    expect(v == V_CONFIRMED && std::string(r.active) == B && !r.trial && r.old[0] == 0 && !f.kv.count("tok_old"),
           "new token accepted (200): kept, old one deleted from flash");
    expect(f.kv["ver"] == "0" && f.kv["l_s"] == "GymLocal",
           "new token accepted: website Wi-Fi list version 0, the scanner's own network kept");
  }
  {  // New refused: the old one right away; old accepted: kept, new deleted, list kept.
    FakeFlash f;
    State s = withAccepted(f);
    f.kv["ver"] = "7";
    saveNew(f, s, B.c_str(), nullptr);
    Verdict v1 = onAnswer(f, s, 401, forgetIn(f));
    expect(v1 == V_TRY_OLD && effective(s, nullptr) == A && has(fresh(f), B) && has(fresh(f), A),
           "new token refused (401): old token tried right away, both still in flash");
    Verdict v2 = onAnswer(f, s, 200, forgetIn(f));
    State r = fresh(f);
    expect(v2 == V_WRONG_TOKEN && std::string(r.active) == A && !r.trial && r.old[0] == 0 && !has(r, B),
           "...old token accepted (200): old kept, new deleted ('Wrong token')");
    expect(f.kv["ver"] == "7", "...same gym: the website Wi-Fi list stays");
  }
  {  // Both refused: both kept, "Not active", next round the new one first again.
    FakeFlash f;
    State s = withAccepted(f);
    saveNew(f, s, B.c_str(), nullptr);
    Verdict v1 = onAnswer(f, s, 401, noForget);
    Verdict v2 = onAnswer(f, s, 401, noForget);
    State r = fresh(f);
    expect(v1 == V_TRY_OLD && v2 == V_NOT_ACTIVE && has(r, A) && has(r, B) && r.trial,
           "both refused (401, 401): both kept, 'Not active / Check FitTap Admin'");
    expect(effective(s, nullptr) == B, "...next try (2 minutes later): the new one first again");
    Verdict v3 = onAnswer(f, s, 401, noForget);
    Verdict v4 = onAnswer(f, s, 200, noForget);
    expect(v3 == V_TRY_OLD && v4 == V_WRONG_TOKEN && std::string(fresh(f).active) == A,
           "...then the old one becomes active again: it is kept");
  }
  {  // Both refused, then the new one is moved to a gym: accepted.
    FakeFlash f;
    State s = withAccepted(f);
    saveNew(f, s, B.c_str(), nullptr);
    onAnswer(f, s, 401, noForget);
    onAnswer(f, s, 401, noForget);
    Verdict v = onAnswer(f, s, 200, noForget);
    expect(v == V_CONFIRMED && std::string(fresh(f).active) == B && !has(fresh(f), A),
           "both refused, later the new one is accepted: new kept, old deleted");
  }
  {  // No old token: refused = kept, "Not active", keep trying.
    FakeFlash f;
    State s = fresh(f);
    saveNew(f, s, B.c_str(), nullptr);
    Verdict v1 = onAnswer(f, s, 401, noForget);
    Verdict v2 = onAnswer(f, s, 401, noForget);
    State r = fresh(f);
    expect(v1 == V_NOT_ACTIVE && v2 == V_NOT_ACTIVE && std::string(r.active) == B && r.trial,
           "first token refused (in stock): kept, 'Not active', still on trial");
    expect(onAnswer(f, s, 200, noForget) == V_CONFIRMED && !fresh(f).trial, "...then moved to a gym (200): accepted");
  }
  {  // No answer or a server error changes nothing (also while trying the old one).
    FakeFlash f;
    State s = withAccepted(f);
    saveNew(f, s, B.c_str(), nullptr);
    bool same = true;
    for (int code : {0, -1, 500, 503, 404}) same &= onAnswer(f, s, code, noForget) == V_NO_ANSWER;
    same &= effective(s, nullptr) == B;
    onAnswer(f, s, 401, noForget);
    for (int code : {0, 500}) same &= onAnswer(f, s, code, noForget) == V_NO_ANSWER;
    same &= effective(s, nullptr) == A;
    State r = fresh(f);
    expect(same && std::string(r.active) == B && r.trial && std::string(r.old) == A,
           "no answer or a 500: nothing changes, keeps trying (both kept)");
  }
  {  // An accepted token refused later: revoked, kept.
    FakeFlash f;
    State s = withAccepted(f);
    expect(onAnswer(f, s, 401, noForget) == V_REFUSED && std::string(fresh(f).active) == A,
           "accepted token refused later: 'Scanner revoked', token kept");
    expect(onAnswer(f, s, 200, noForget) == V_NONE, "200 with an accepted token: nothing to do");
  }
  {  // Two new tokens in a row: the token used before stays the one to go back to.
    FakeFlash f;
    State s = withAccepted(f);
    saveNew(f, s, B.c_str(), nullptr);
    saveNew(f, s, C.c_str(), nullptr);
    expect(std::string(s.old) == A && std::string(s.active) == C, "second new token while on trial: A still kept");
    onAnswer(f, s, 401, noForget);
    expect(onAnswer(f, s, 200, noForget) == V_WRONG_TOKEN && std::string(fresh(f).active) == A, "...C refused, A accepted: A kept");
  }
  {  // The old token pasted again while a new one is on trial.
    FakeFlash f;
    State s = withAccepted(f);
    saveNew(f, s, B.c_str(), nullptr);
    saveNew(f, s, A.c_str(), nullptr);
    State r = fresh(f);
    expect(std::string(r.active) == A && !r.trial && r.old[0] == 0, "old token pasted again: back to it, not on trial");
  }
  {
    FakeFlash f;
    State s = withAccepted(f);
    expect(!saveNew(f, s, A.c_str(), nullptr) && !s.trial, "the same token again: nothing changes");
  }
  {  // secrets.h token replaced by a pasted one.
    FakeFlash f;
    State s = fresh(f);
    saveNew(f, s, B.c_str(), A.c_str());
    expect(s.trial && std::string(s.old) == A, "secrets.h token in use, new token pasted: on trial, secrets.h token kept");
    onAnswer(f, s, 401, noForget);
    expect(onAnswer(f, s, 200, noForget) == V_WRONG_TOKEN && std::string(effective(fresh(f), A.c_str())) == A,
           "...refused, secrets.h token accepted: that one stays");
  }
  {
    FakeFlash f;
    State s = fresh(f);
    saveNew(f, s, A.c_str(), A.c_str());
    State r = fresh(f);
    expect(std::string(r.active) == A && !r.trial, "the secrets.h token pasted: stored, not on trial");
  }
  {
    FakeFlash f;
    f.kv["tok"] = "not a token";
    f.kv["tok_trial"] = "1";
    State s = fresh(f);
    expect(s.active[0] == 0 && !s.trial, "a broken token in flash is ignored (no token: setup mode)");
  }

  // ---------- Power cuts between every saving step (point 2) ----------
  // After a cut and a restart, no token that can still be accepted is lost,
  // and an accepted new token never keeps the old gym's Wi-Fi list.
  bool okSave = true, okConfirm = true, okOld = true, okFallback = true, okList = true;
  for (int cut = 0; cut <= 5; cut++) {
    {  // Saving a new token.
      FakeFlash f;
      State s = withAccepted(f);
      f.writes = 0;
      f.budget = cut;
      saveNew(f, s, B.c_str(), nullptr);
      State r = fresh(f);
      okSave &= has(r, A) && (std::string(r.active) == A || (r.trial && std::string(r.active) == B));
    }
    {  // The new token accepted.
      FakeFlash f;
      State s = withAccepted(f);
      f.kv["ver"] = "7";
      saveNew(f, s, B.c_str(), nullptr);
      f.writes = 0;
      f.budget = cut;
      onAnswer(f, s, 200, forgetIn(f));
      State r = fresh(f);
      okConfirm &= std::string(r.active) == B && (r.trial ? std::string(r.old) == A : r.old[0] == 0);
      okList &= r.trial || f.kv["ver"] == "0";   // accepted => list forgotten
    }
    {  // The new one refused, the old one accepted.
      FakeFlash f;
      State s = withAccepted(f);
      saveNew(f, s, B.c_str(), nullptr);
      onAnswer(f, s, 401, noForget);
      f.writes = 0;
      f.budget = cut;
      onAnswer(f, s, 200, noForget);
      State r = fresh(f);
      okOld &= has(r, A) && (std::string(r.active) == A ? true : (r.trial && std::string(r.old) == A));
    }
    {  // Replacing the secrets.h token.
      FakeFlash f;
      State s = fresh(f);
      f.budget = cut;
      saveNew(f, s, B.c_str(), A.c_str());
      State r = fresh(f);
      std::string use = effective(r, A.c_str());
      okFallback &= (use == A && !r.trial) || (use == B && r.trial && std::string(r.old) == A);
    }
  }
  expect(okSave, "power cut at every step of saving a new token: the old token is never lost");
  expect(okConfirm, "power cut at every step of accepting the new token: it is never lost, the old one kept until done");
  expect(okList, "power cut while accepting: never the new token with the old gym's Wi-Fi list");
  expect(okOld, "power cut at every step of keeping the old token: it is never lost");
  expect(okFallback, "power cut while replacing the secrets.h token: never lost");
  {  // A restart between "new refused" and "try the old one": the new one first again, nothing lost.
    FakeFlash f;
    State s = withAccepted(f);
    saveNew(f, s, B.c_str(), nullptr);
    onAnswer(f, s, 401, noForget);
    State r = fresh(f);
    expect(effective(r, nullptr) == B && has(r, A) && r.trial, "restart while trying the old token: both kept, new first again");
  }

  // ---------- Two scanners, same program, different tokens ----------
  {
    // The server: which token belongs to which gym (the scanner in stock has none yet).
    std::map<std::string, std::string> server = {{A, "gym 1"}, {B, "gym 2"}};
    auto answer = [&](const char *token) { return server.count(token) ? 200 : 401; };
    FakeFlash f1, f2;
    State s1 = fresh(f1), s2 = fresh(f2);
    expect(effective(s1, nullptr)[0] == 0 && effective(s2, nullptr)[0] == 0, "two new scanners, same program: no token, both in setup mode");
    saveNew(f1, s1, A.c_str(), nullptr);
    saveNew(f2, s2, B.c_str(), nullptr);
    Verdict v1 = onAnswer(f1, s1, answer(effective(s1, nullptr)), forgetIn(f1));
    Verdict v2 = onAnswer(f2, s2, answer(effective(s2, nullptr)), forgetIn(f2));
    expect(v1 == V_CONFIRMED && v2 == V_CONFIRMED && std::string(fresh(f1).active) == A && std::string(fresh(f2).active) == B,
           "each scanner gets its own token pasted: both accepted, each keeps its own");
    expect(!has(fresh(f1), B) && !has(fresh(f2), A), "a scanner never holds the other's token");
    // Scanner 1 moves to gym 2 and gets a new token C there.
    server.erase(A);
    server[C] = "gym 2";
    f1.kv["ver"] = "3";   // gym 1's list was version 3; gym 2's list is also version 3
    saveNew(f1, s1, C.c_str(), nullptr);
    Verdict v3 = onAnswer(f1, s1, answer(effective(s1, nullptr)), forgetIn(f1));
    expect(v3 == V_CONFIRMED && std::string(fresh(f1).active) == C && f1.kv["ver"] == "0",
           "scanner 1 moved with a new token: accepted, list version 0, so gym 2's list (also 3) is fetched");
    expect(std::string(fresh(f2).active) == B, "scanner 2 is not affected");
  }

  // ---------- Point 1: setup mode without a token ----------
  {
    unsigned long start = 1000;
    bool stays = true;
    for (unsigned long t = 1000; t <= 1000 + 30UL * 60UL * 1000UL; t += 10000) {
      setupTick(start, t, false);
      stays &= setupEnd(false, t - start, true, true, false) == SETUP_STAY;
    }
    expect(stays, "no token: stays in setup mode for 30 minutes, also with a saved Wi-Fi in sight");
    SetupLimits l = setupLimits(false);
    expect(!l.timeLimit && !l.earlyExit && !l.bluetooth, "no token: no 5-minute limit, no early exit, page only");
    // Token pasted after 20 minutes: the 5 minutes start then.
    unsigned long t = start + 20UL * 60UL * 1000UL;
    setupTick(start, t, false);
    setupTick(start, t + 10, true);
    expect(setupEnd(true, (t + 60000) - start, false, false, false) == SETUP_STAY,
           "token pasted after 20 minutes: does not end at once");
    expect(setupEnd(true, (t + 6UL * 60000UL) - start, false, false, false) == SETUP_END_TIME,
           "...ends 5 minutes after the token was saved");
    expect(setupEnd(true, 1000, true, true, false) == SETUP_END_WIFI_BACK && setupEnd(true, 1000, true, true, true) == SETUP_STAY,
           "with a token: early exit when a saved Wi-Fi is back, not while a phone is connected");
  }

  // ---------- Point 4: token and Wi-Fi are saved separately ----------
  {
    // Wi-Fi keys of wifi_store.h, as they would be in flash.
    const char *wifiKeys[] = {"l_s", "l_p", "n0_s", "n0_p", "ncount", "ver", "mode"};
    std::set<std::string> tokenKeys = {KEY_TOKEN, KEY_OLD, KEY_TRIAL};
    bool disjoint = true;
    for (const char *k : wifiKeys) disjoint &= !tokenKeys.count(k);
    expect(disjoint, "the token keys and the Wi-Fi keys in flash are different");

    FakeFlash f;
    for (const char *k : wifiKeys) f.kv[k] = std::string("wifi-") + k;
    State s = fresh(f);
    bool changed = false;
    char m[160];
    Check pc = pasteToken(f, s, (" " + upper + "\n").c_str(), nullptr, changed, m, sizeof(m));
    bool wifiSame = true;
    for (const char *k : wifiKeys) wifiSame &= f.kv[k] == std::string("wifi-") + k;
    expect(pc == CHECK_OK && changed && std::string(fresh(f).active) == B && wifiSame,
           "pasting a token saves it and leaves the Wi-Fi untouched (no Wi-Fi password needed again)");
    expect(finishCheck(true, true) == FINISH_OK, "...and Finish works with the Wi-Fi already saved");

    int before = f.writes;
    pc = pasteToken(f, s, "too short", nullptr, changed, m, sizeof(m));
    expect(pc != CHECK_OK && !changed && f.writes == before && std::string(fresh(f).active) == B,
           "a wrong token saves nothing and keeps the saved token");

    // A Wi-Fi test with a wrong password: nothing saved, the token kept.
    expect(afterWifiTest(false, true) == WIFI_NOT_SAVED && std::string(fresh(f).active) == B,
           "wrong Wi-Fi password: nothing saved, the token kept");
    expect(afterWifiTest(true, true) == WIFI_SAVED_RESTART, "Wi-Fi works with a token: saved, restart");
    expect(afterWifiTest(true, false) == WIFI_SAVED_STAY, "Wi-Fi works without a token: saved, stays (paste the token next)");
    expect(finishCheck(false, true) == FINISH_NEED_TOKEN && finishCheck(true, false) == FINISH_NEED_WIFI,
           "Finish without a token or without a Wi-Fi: says what is missing");
  }

  printf("\nToken rules: %d of %d checks failed\n", failures, checks);
  return failures ? 1 : 0;
}
