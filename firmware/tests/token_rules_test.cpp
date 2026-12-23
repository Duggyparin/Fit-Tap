// PC test of firmware 1.6.0's token rules (gym_scanner_1_6/token_rules.h).
// No ESP32 needed. Build and run (any C++17 compiler), from the firmware folder:
//   zig c++ -std=c++17 -O1 -o token_rules_test.exe tests/token_rules_test.cpp
//   token_rules_test.exe
// The tokens below are made up for the test; they are not real tokens.
#include <cstdio>
#include <map>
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

int main() {
  std::string out;
  size_t count, badAt;
  char msg[160];

  // ---------- 1. Cleaning ----------
  expect(clean(B.c_str(), out, count, badAt) == CHECK_OK && out == B, "good token: accepted as it is");
  expect(clean((std::string("  ") + B.substr(0, 20) + " \r\n" + B.substr(20, 20) + "\t" + B.substr(40) + "\n").c_str(),
               out, count, badAt) == CHECK_OK && out == B,
         "pasted with spaces, tabs and line breaks: they are removed");
  expect(clean((std::string("\xC2\xA0") + B.substr(0, 24) + "\xE2\x80\x8B" + B.substr(24) + "\xEF\xBB\xBF").c_str(),
               out, count, badAt) == CHECK_OK && out == B,
         "invisible spaces from a phone (no-break, zero-width, BOM): removed");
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
  std::string upper = B;
  upper[10] = 'F';
  c = clean(upper.c_str(), out, count, badAt);
  describe(c, count, badAt, msg, sizeof(msg));
  expect(c == CHECK_BAD_CHAR && badAt == 11 && std::string(msg).find("small letters a-f") != std::string::npos,
         "capital F: refused, says character 11 and small letters a-f");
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

  // ---------- 2. No token ----------
  {
    FakeFlash f;
    State s = fresh(f);
    expect(effective(s, "<token from FitTap Admin>")[0] == 0, "no token in flash, placeholder in secrets.h: no token (setup mode)");
    expect(effective(s, nullptr)[0] == 0, "no token in flash, none in secrets.h: no token (setup mode)");
    expect(effective(s, A.c_str()) == A, "no token in flash: the valid one from secrets.h is used");
  }

  // ---------- 3. A new token on trial ----------
  {  // Accepted: keep the new one, delete the old one.
    FakeFlash f;
    State s = fresh(f);
    saveNew(f, s, A.c_str(), nullptr);
    onAnswer(f, s, 200);
    saveNew(f, s, B.c_str(), nullptr);
    expect(s.trial && std::string(s.old) == A && f.kv["tok_old"] == A, "new token: on trial, old token kept in flash");
    Verdict v = onAnswer(f, s, 200);
    State r = fresh(f);
    expect(v == V_CONFIRMED && std::string(r.active) == B && !r.trial && r.old[0] == 0 && !f.kv.count("tok_old"),
           "accepted (200): new token kept, old one deleted from flash");
  }
  {  // Refused with an old token: back to the old one, "Wrong token".
    FakeFlash f;
    State s = fresh(f);
    saveNew(f, s, A.c_str(), nullptr);
    onAnswer(f, s, 200);
    saveNew(f, s, B.c_str(), nullptr);
    Verdict v = onAnswer(f, s, 401);
    State r = fresh(f);
    expect(v == V_WRONG_TOKEN && std::string(r.active) == A && !r.trial && r.old[0] == 0,
           "refused (401) with an old token: back to the old one ('Wrong token')");
  }
  {  // Refused without an old token: keep the new one, "Not active yet", keep trying.
    FakeFlash f;
    State s = fresh(f);
    saveNew(f, s, B.c_str(), nullptr);
    Verdict v1 = onAnswer(f, s, 401);
    Verdict v2 = onAnswer(f, s, 401);
    State r = fresh(f);
    expect(v1 == V_NOT_ACTIVE && v2 == V_NOT_ACTIVE && std::string(r.active) == B && r.trial,
           "refused (401) without an old token: new one kept, 'Not active yet', still on trial");
    Verdict v3 = onAnswer(f, s, 200);
    expect(v3 == V_CONFIRMED && !fresh(f).trial, "...then moved to a gym (200): accepted");
  }
  {  // No internet: nothing changes.
    FakeFlash f;
    State s = fresh(f);
    saveNew(f, s, A.c_str(), nullptr);
    onAnswer(f, s, 200);
    saveNew(f, s, B.c_str(), nullptr);
    bool same = true;
    for (int code : {0, -1, 500, 503, 404}) same &= onAnswer(f, s, code) == V_NO_ANSWER;
    State r = fresh(f);
    expect(same && std::string(r.active) == B && r.trial && std::string(r.old) == A,
           "no internet or server error: nothing changes, keeps trying");
  }
  {  // An accepted token later refused: revoked (not reverted).
    FakeFlash f;
    State s = fresh(f);
    saveNew(f, s, A.c_str(), nullptr);
    onAnswer(f, s, 200);
    expect(onAnswer(f, s, 401) == V_REFUSED && std::string(fresh(f).active) == A,
           "accepted token refused later: 'Scanner revoked', token kept");
    expect(onAnswer(f, s, 200) == V_NONE, "200 with an accepted token: nothing to do");
  }
  {  // Two new tokens in a row: the old accepted one stays the one to go back to.
    FakeFlash f;
    State s = fresh(f);
    saveNew(f, s, A.c_str(), nullptr);
    onAnswer(f, s, 200);
    saveNew(f, s, B.c_str(), nullptr);
    saveNew(f, s, C.c_str(), nullptr);
    expect(std::string(s.old) == A && std::string(s.active) == C, "second new token while on trial: still goes back to the accepted one");
    expect(onAnswer(f, s, 401) == V_WRONG_TOKEN && std::string(fresh(f).active) == A, "...and a refusal goes back to it");
  }
  {  // The old token pasted again while a new one is on trial.
    FakeFlash f;
    State s = fresh(f);
    saveNew(f, s, A.c_str(), nullptr);
    onAnswer(f, s, 200);
    saveNew(f, s, B.c_str(), nullptr);
    saveNew(f, s, A.c_str(), nullptr);
    State r = fresh(f);
    expect(std::string(r.active) == A && !r.trial && r.old[0] == 0, "old token pasted again: back to it, not on trial");
  }
  {  // The same token again: nothing changes.
    FakeFlash f;
    State s = fresh(f);
    saveNew(f, s, A.c_str(), nullptr);
    onAnswer(f, s, 200);
    expect(!saveNew(f, s, A.c_str(), nullptr) && !s.trial, "the same token again: nothing changes");
  }
  {  // Built-in token (secrets.h) replaced by a pasted one, refused: back to the built-in one.
    FakeFlash f;
    State s = fresh(f);
    saveNew(f, s, B.c_str(), A.c_str());
    expect(s.trial && std::string(s.old) == A, "secrets.h token in use, new token pasted: on trial, secrets.h token kept as the old one");
    expect(onAnswer(f, s, 401) == V_WRONG_TOKEN && std::string(effective(fresh(f), A.c_str())) == A,
           "...refused: back to the secrets.h token");
  }
  {  // The built-in token pasted again: just stored, nothing to try out.
    FakeFlash f;
    State s = fresh(f);
    saveNew(f, s, A.c_str(), A.c_str());
    State r = fresh(f);
    expect(std::string(r.active) == A && !r.trial, "the secrets.h token pasted: stored, not on trial");
  }
  {  // Rubbish in flash is ignored.
    FakeFlash f;
    f.kv["tok"] = "not a token";
    f.kv["tok_trial"] = "1";
    State s = fresh(f);
    expect(s.active[0] == 0 && !s.trial, "a broken token in flash is ignored (no token: setup mode)");
  }

  // ---------- 4. Power cuts at every write ----------
  // "Never lose a token the server accepted": after a cut and a restart, the
  // token in use is the accepted one, or the new one on trial WITH the
  // accepted one kept to go back to (or the new one, once accepted).
  auto accepted = [](FakeFlash &f) {
    State s = fresh(f);
    saveNew(f, s, A.c_str(), nullptr);
    onAnswer(f, s, 200);
  };
  bool okSave = true, okConfirm = true, okRevert = true, okFallback = true;
  for (int cut = 0; cut <= 4; cut++) {
    {  // Cut while saving a new token.
      FakeFlash f;
      accepted(f);
      State s = fresh(f);
      f.writes = 0;
      f.budget = cut;
      saveNew(f, s, B.c_str(), nullptr);
      State r = fresh(f);
      bool oldInUse = std::string(r.active) == A && !r.trial;
      bool newWithOld = std::string(r.active) == B && r.trial && std::string(r.old) == A;
      bool oldOnTrialWithItself = std::string(r.active) == A && r.trial && std::string(r.old) == A;
      okSave &= oldInUse || newWithOld || oldOnTrialWithItself;
    }
    {  // Cut while confirming.
      FakeFlash f;
      accepted(f);
      State s = fresh(f);
      saveNew(f, s, B.c_str(), nullptr);
      f.writes = 0;
      f.budget = cut;
      onAnswer(f, s, 200);
      State r = fresh(f);
      okConfirm &= (std::string(r.active) == B && r.trial && std::string(r.old) == A) ||
                   (std::string(r.active) == B && !r.trial && r.old[0] == 0);
    }
    {  // Cut while going back to the old token.
      FakeFlash f;
      accepted(f);
      State s = fresh(f);
      saveNew(f, s, B.c_str(), nullptr);
      f.writes = 0;
      f.budget = cut;
      onAnswer(f, s, 401);
      State r = fresh(f);
      bool back = std::string(r.active) == A && !r.trial;
      bool stillTrial = std::string(r.active) == B && r.trial && std::string(r.old) == A;
      bool oldOnTrial = std::string(r.active) == A && r.trial && std::string(r.old) == A;
      okRevert &= back || stillTrial || oldOnTrial;
    }
    {  // Cut while replacing the secrets.h token.
      FakeFlash f;
      State s = fresh(f);
      f.budget = cut;
      saveNew(f, s, B.c_str(), A.c_str());
      State r = fresh(f);
      std::string use = effective(r, A.c_str());
      okFallback &= (use == A && !r.trial) || (use == B && r.trial && std::string(r.old) == A);
    }
  }
  expect(okSave, "power cut at any point while saving a new token: the accepted token is never lost");
  expect(okConfirm, "power cut at any point while accepting: new token, or still on trial with the old one kept");
  expect(okRevert, "power cut at any point while going back: the old token is never lost");
  expect(okFallback, "power cut while replacing the secrets.h token: secrets.h token, or new on trial with it kept");

  printf("\nToken rules: %d of %d checks failed\n", failures, checks);
  return failures ? 1 : 0;
}
