# FitTap hardware test guide

For: you, when the parts arrive, working alone or with GitHub Copilot.
Follow the parts in order: 1.4.0 first, then 1.5.0, then 1.6.0. **Do not start
Part C until Part B works, nor Part F until Parts C to E work.**
Each step says what to do, what you should see, and what to try if you
don't. Write your results in the boxes and tables as you go.

- Part A: prepare the server and the PC (once)
- Part B: firmware **1.4.0** on the real board (the working fallback)
- Part C: firmware **1.5.0** (Wi-Fi setup: #36 page, #35 website list, #34 Bluetooth)
- Part D: phone hotspot tests
- Part E: 24-hour memory test
- Part F: firmware **1.6.0** (one program for every scanner: the token is pasted on the setup page)
- Part G: when something goes wrong (failure table)
- Part H: asking Copilot for help

Background reading if something is unclear:
[iot-learning-guide.md](iot-learning-guide.md) (beginner stages) and
[roadmap.md](roadmap.md) "Scanner Wi-Fi setup" (how the features are meant to work).

---

## What you need

- **Main build (2026-12-23): a 30-pin ESP32 expansion board**, not a
  breadboard. Parts: ESP32 DevKit V1 30-pin (ESP32-WROOM-32, USB-C), 30-pin
  expansion board with G, V and S pins, PN532 NFC module V3 (red, pins
  soldered on), 0.96" SSD1306 OLED (128x64, I2C, 4 pins), SFM-20B buzzer,
  PBS-33B 12 mm push button (the setup button), green and red LED with
  2 × 220 Ω resistors, female-female wires, a USB-C **data** cable.
  Shopping and building: [FitTap-Hardware-Phone.md](FitTap-Hardware-Phone.md).
  The perfboard version is an option for later.
- 2 or 3 test cards (NTAG215, 13.56 MHz).
- A Windows PC with Arduino IDE 2, and the FitTap website open as admin.
- An Android phone and/or an iPhone (for the hotspot and setup tests).
- A multimeter (DC volts and the beep test).

### Before you power it

- The expansion board's jumper is on **3.3 V, never 5 V**. Measure a V and a
  G pin with the USB cable in: about 3.3 V.
- The ESP32 sits in the expansion board with `3V3` on `3V3`.
- The PN532's two switches are on **SPI**.
- Only one power source: the ESP32's USB-C. The expansion board's own power
  socket stays empty.

### Wiring (same for 1.4.0 and 1.5.0, plus the button for 1.5.0)

The GPIO numbers are the same as in the firmware. Signal goes to pin **S**
of that number on the expansion board, power to **V**, ground to **G**.

| Part pin | Expansion board pin | Note |
|---|---|---|
| PN532 SCK / MISO / MOSI / SS | S of 18 / S of 19 / S of 23 / S of 5 | switches on **SPI** |
| PN532 VCC / GND | V / G (for example of 5) | V = **3.3 V** (jumper) |
| OLED SDA / SCL | S of 21 / S of 22 | address 0x3C |
| OLED VCC / GND | V of 21 / G of 21 | read the printed names: some OLEDs swap them |
| Green LED | S of 25 -> 220 Ω -> long leg; short leg -> G of 25 | |
| Red LED | S of 26 -> 220 Ω -> long leg; short leg -> G of 26 | |
| Buzzer SFM-20B | **red -> S of 27, black -> G of 27** | sounds while GPIO 27 is HIGH: no code change |
| **Setup button** (1.5.0) | S of 4 and G of 4 | no resistor needed (internal pull-up) |

---|---|---|
| PN532 VCC / GND | 3V3 / GND | **3.3 V, never 5 V** |
| PN532 SCK / MISO / MOSI / SS | GPIO 18 / 19 / 23 / 5 | PN532 switches set to **SPI** (see the board's printed table) |
| OLED VCC / GND | 3V3 / GND | |
| OLED SDA / SCL | GPIO 21 / 22 | address 0x3C |
| Green LED (long leg) | GPIO 25 through 220 Ω | short leg to GND |
| Red LED (long leg) | GPIO 26 through 220 Ω | short leg to GND |
| Buzzer + | GPIO 27 | − to GND |
| **Setup button** (1.5.0) | GPIO 4 and GND | one leg to GPIO 4, the other to GND; no resistor needed |

---

## Part A: prepare (once)

### A1. Arduino IDE and libraries

1. Install **Arduino IDE 2** from arduino.cc.
2. File › Preferences › *Additional boards manager URLs*: add
   `https://espressif.github.io/arduino-esp32/package_esp32_index.json`
3. Tools › Board › Boards Manager: install **esp32 by Espressif Systems**
   (the version used to compile 1.5.0 is written in
   `firmware/gym_scanner_1_5/README.md`).
4. Sketch › Include Library › Manage Libraries: install **Adafruit PN532**,
   **Adafruit SSD1306**, **Adafruit GFX Library**, **ArduinoJson** and (for
   1.5.0) **NimBLE-Arduino**.
5. Plug in the ESP32. Tools › Port: a COM port must appear. If none: see
   Part G, "No COM port".

### A2. A test scanner and its token

1. Website › Admin › Scanners › **Register scanner** for your test gym, named
   "Bench test". Copy the token shown **once**.
2. Keep it only in `secrets.h` (never in chats, screenshots or Git).
3. After all tests, **Revoke** it (or rotate it and reuse it for the real scanner).

### A3. Server update for 1.5.0 (do this before Part C)

1.5.0 also works with the current server (its extra parts just stay off),
but Parts C3 to C5 need the new database and function:

1. **Back up first**: `powershell -ExecutionPolicy Bypass -File scripts\backup.ps1`
   (Docker Desktop running).
2. `npx supabase db push --remote`: applies
   `20261214000000_scanner_wifi.sql`.
3. **Then** `npx supabase functions deploy checkin --no-verify-jwt`
   (add `--use-api` if Avast causes a certificate error). The order matters:
   the new function needs the new database.
4. Check with the curl script, using the test token:
   `URL=https://<project-ref>.supabase.co/functions/v1/checkin TOKEN=<token> bash supabase/tests/checkin_wifi_curl.sh`
   Every line should match the "->" expectation printed above it.

---

## Part B: firmware 1.4.0 (do this first)

### B1. Upload

1. Open `firmware/gym_scanner/gym_scanner.ino`.
2. Copy `secrets.example.h` to `secrets.h` in the same folder and fill in
   the Wi-Fi name and password (2.4 GHz), `CHECKIN_URL` and the token.
3. Tools › Board: **ESP32 Dev Module**. Partition scheme: Default is fine for 1.4.0.
4. Upload (→). If it says "Connecting…" for long: hold the **BOOT** button
   on the ESP32 until "Writing" appears.

### B2. What the Serial Monitor (115200 baud) should show

```
Found PN532, firmware 1.6
Wi-Fi OK
Heartbeat: ok
```

The OLED shows **Ready / Tap your card**. The website › Admin › Scanners shows
the test scanner **Online**, firmware **1.4.0**.

- [ ] B2 passed  Date: ________

### B3. Card tests (1.4.0)

Register your test cards first (Admin › Card orders › Register batch, "UID,
number" lines). To read a card's UID, tap it once: the Serial Monitor prints
`Card: 04....`.

| Test | Expected | Result |
|---|---|---|
| Card linked to a member with time left | green LED, 1 beep, "Hi <name> / N days left" | |
| Unknown card | red, 2 beeps, "Denied / Unknown card" | |
| Member with an expired membership | "Denied / Membership expired" | |
| Frozen member | "Denied / Membership frozen" | |
| Link card: website › member › Link card, then tap a stock card | "Linked / <name>" | |
| Unplug the router or hotspot for 1 minute | "Offline / See front desk", then back to "Ready" by itself | |

If HTTPS fails, see Part G ("HTTPS failed" / "TLS:" lines).

- [ ] Part B passed. **1.4.0 is now your fallback**: keep this `secrets.h`.

---

## Part C: firmware 1.5.0

### C0. Compile first

1.5.0 compiled without errors on 2026-12-15 (74% of the space, esp32 4.0.0,
NimBLE-Arduino 2.6.0). Check that it also compiles in your Arduino IDE:

1. Keep at least 3 GB free on C:. On a new PC you need about 8 GB for the
   ESP32 package.
2. Arduino IDE: open `firmware/gym_scanner_1_5/gym_scanner_1_5.ino`, create
   `secrets.h` from `secrets.example.h`, choose ESP32 Dev Module and the
   **Minimal SPIFFS** partition scheme, press **✓ Verify**. The first time
   takes about 8 minutes.
3. A warning about `NimBLEService::start()` is harmless. If you see errors,
   compare your library versions with `firmware/gym_scanner_1_5/README.md`
   first. Then give Copilot the full error text and the file (Part H).
4. When it compiles, write the size line ("Sketch uses … bytes (…%)") into
   the table in `firmware/gym_scanner_1_5/README.md`. Under 85% is fine.

### C0b. Optional: Wokwi check (no hardware needed)

Same steps as 1.4.0's `firmware/wokwi/README.md`, with the files in
`firmware/gym_scanner_1_5/wokwi/` (diagram with the setup button, the test
`secrets.h`; Library Manager: the four libraries in `libraries.txt`).
Copy `gym_scanner_1_5.ino`, `setup_mode.h`, `wifi_store.h` and `ca_roots.h`
as files of the Wokwi project. Use a TEST scanner token and don't save the project.

| Test in the Serial Monitor | Expected |
|---|---|
| Start | `Networks to try (1): 1) "Wokwi-GUEST"`, `Wi-Fi OK`, `Heartbeat: ok`, OLED "Ready" |
| Type `!add Fake1,password1` then press ↺ restart | `Networks to try (2): 1) "Fake1" 2) "Wokwi-GUEST"`, then `"Fake1" did not work (reason 201)`, then `Wi-Fi OK: "Wokwi-GUEST"` |
| Type `!local Fake2,password2`, restart | Fake2 is tried first, then Fake1, then Wokwi-GUEST |
| Type `04BBBBBBBBBBBB` (a test card) | `Card: …`, `Allowed: …` or `Denied: …` |
| Type `!heap` | a `[heap]` line |
| Type `!reader` | within about 35 s: `Reader: no answer`, OLED "Reader / not found"; type `!reader` again: `Reader: working again` |
| Type `!hang` | about 60 s later it restarts with `Restarted by the watchdog` (**unverified** that Wokwi simulates this) |
| Hold the blue setup button 5 s | `Entering Wi-Fi setup mode: setup button`, restart, `Setup mode 2` (page only in the Wokwi build) |

Wokwi **cannot** test: Bluetooth (#34), the FitTap-Setup access point and page
(#36), real memory numbers with Bluetooth, real hotspots, tap speed with a
real PN532, or the HTTPS certificate check (skipped there). Those are the
real-board tests below. After testing, `!clear` and `!forget`, and revoke the
test token.

### C1. Upload 1.5.0

1. Open `firmware/gym_scanner_1_5/gym_scanner_1_5.ino`.
2. Copy `secrets.example.h` to `secrets.h` in that folder. Fill in
   `CHECKIN_URL` and the token. **Leave WIFI_SSID out** for this test, so
   the scanner has no network and starts in setup mode.
3. Tools › Board **ESP32 Dev Module**, and
   **Tools › Partition Scheme › "Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)"**.
   (With the default scheme the sketch is too big: "Sketch too big" means
   this setting is wrong.)
4. Upload.

Expected Serial Monitor output:

```
FitTap 1.5.0, boot mode 0
[heap] boot           free=... min=... largest=...
[heap] bt released    free=... min=... largest=...
Found PN532, firmware 1.6
Networks to try (0):
Entering Wi-Fi setup mode: no saved network
...
FitTap 1.5.0, boot mode 1
Setup mode 1 (1 both, 2 page, 3 Bluetooth)
Setup: 5 networks seen
Setup: Wi-Fi "FitTap-Setup-7A3C" on, page at http://192.168.4.1
Setup: Bluetooth on as FitTap-7A3C
[heap] setup running  free=... min=... largest=...
```

The OLED shows **Wi-Fi setup**, `FitTap-Setup-XXXX`, `Wi-Fi code ########`
and `BT ######  4:59`.

If it says `Setup: low memory with both on; switching to the page only`,
memory is too tight for both together. That is allowed (decided rule): it
restarts with the page only, and a short press of the setup button switches
to Bluetooth.

### C2. Record the memory numbers

Copy the `[heap]` numbers into the table in
[schema-todo.md](schema-todo.md) ("Measured heap"), with the date:

| Moment | Where to read it |
|---|---|
| Normal, after boot | `[heap] bt released` |
| Normal, Wi-Fi connected | `[heap] wifi up` |
| Normal, during an HTTPS tap | the lowest `min=` after `[heap] after https` |
| Setup, together | `[heap] setup running` and the `[heap] setup` lines (every 10 s) |

Rules:
- **Normal mode:** `min` must stay above **40000** and `largest` above
  **30000** during taps.
- **Setup together:** `min` above 40000. Otherwise one at a time is used, and
  that's fine.

### C3. #36 FitTap-Setup page

**iPhone:**
1. Settings › Wi-Fi › join `FitTap-Setup-XXXX`; the password is the 8-digit
   code on the OLED.
2. The setup page should open by itself. If not, Safari › `http://192.168.4.1`.
3. Pick your network, type a **wrong** password, press Connect. Expect
   "Wrong password. Nothing was saved."
4. Type the right password. Expect "Connected!…". The scanner restarts:
   `boot mode 0`, `Networks to try (1): 1) "<your network>"`, `Wi-Fi OK`,
   `Heartbeat: ok`.
5. Website › Settings › Scanner Wi-Fi shows the scanner with
   "Set on the scanner: <your network>".

**Android:** the same; when the phone says "No internet", choose **Stay
connected**.

- [ ] C3 iPhone passed   - [ ] C3 Android passed

### C4. #35 networks from the website (needs Part A3)

1. Website › Settings › Scanner Wi-Fi › Add network: your phone hotspot
   (2.4 GHz settings, see Part D). Save.
2. Within about 2 minutes the Serial Monitor shows
   `Heartbeat: new Wi-Fi list (version N)` and
   `Wi-Fi list version N saved (1 networks)`; the website then says
   **Has the latest list** for this scanner.
3. **Forget test**: press **Forget** next to "Set on the scanner". While the
   scanner is still on that network, Serial shows
   `Forget requested, but it is the network in use: waiting`. Turn the
   router off: the scanner moves to your hotspot (`Wi-Fi OK: "<hotspot>"`), then
   `Forgetting the local network`, and the website stops showing it.
4. **Order warning test**: change the hotspot password on the website FIRST,
   wait for "Has the latest list", then change it on the phone. The scanner
   should be back online within about 1 minute.

### C5. #34 Bluetooth (Chrome on Android, or Chrome/Edge on a computer)

1. Hold the setup button 5 seconds (Serial: `Entering Wi-Fi setup mode: setup button`).
2. Website › Scanners › **Set up scanner Wi-Fi** › Bluetooth › Connect by
   Bluetooth. Pick `FitTap-XXXX` (same as the OLED).
3. The network list appears. Pick one, type the password, press Send.
4. The **phone/computer asks for a code**: type the 6-digit `BT` code from the OLED.
5. Expect "Connected to …" and the scanner restarts into normal mode.

| Test | Expected | Result |
|---|---|---|
| Wrong code in the pairing prompt | the website shows "did not finish the secure Bluetooth pairing… NOT sent" | |
| Wrong Wi-Fi password | "the password is wrong. Nothing was saved." | |
| Right code + password | "Connected to …", Online within 1 minute | |
| Android Chrome | works | |
| Windows Chrome or Edge | works (pairing prompts can be flaky on Windows; note what happened) | |

### C6. Setup mode rules

| Test | Expected | Result |
|---|---|---|
| Hold the setup button 5 s | restarts into setup mode | |
| Leave setup mode alone for 5 minutes | `Setup: leaving (5 minutes are up)`, normal mode | |
| In setup mode, turn on a saved hotspot (and nobody connected) | within about 30 s: `Setup: leaving (a saved network is back)` | |
| Start with all saved networks off | after 2 minutes: `Entering Wi-Fi setup mode: no Wi-Fi for 2 minutes` | |

### C7. Tap speed and card tests on 1.5.0

Repeat the B3 table on 1.5.0. Tap speed (tap → green LED) must feel the same
as 1.4.0. Arduino IDE › Serial Monitor › clock icon ("Show timestamp")
shows the time between `Card:` and `Allowed:`. Note both:

| Firmware | Card → Allowed (ms) |
|---|---|
| 1.4.0 | |
| 1.5.0 | |

### C8. Watchdog and card reader check (1.5.0)

Do this after C7. Before you touch a wire, unplug the USB cable, unless the
step says "while it runs".

| Test | Expected | Result |
|---|---|---|
| Normal start | `Watchdog: on` in the Serial Monitor | |
| Add `#define FITTAP_TEST_HANG` to `secrets.h`, upload, wait | after 1 minute: `TEST: hanging on purpose`; about 60 s later it restarts and prints `Restarted by the watchdog` | |
| **Remove** `FITTAP_TEST_HANG` again and upload | runs for 10 minutes without a restart | |
| While it runs, pull only the PN532's **SS** wire (GPIO 5) | within about 35 s: `Reader: no answer`, OLED "Reader / not found", one red signal | |
| Leave it like that for 6 minutes | the website shows the scanner as **Offline** | |
| Put the wire back | within about 5 s: `Reader: working again`, OLED "Ready", Online again | |
| Turn the router off for 5 minutes, then on | no watchdog restart (no new `boot mode` line); it reconnects | |

---

## Part D: phone hotspot tests (1.5.0)

Set up the hotspot first:
- **Android:** AP band 2.4 GHz; WPA2 (or WPA2/WPA3); "Turn off hotspot automatically" OFF.
- **iPhone:** Personal Hotspot; Maximize Compatibility ON; Allow Others to Join ON; phone charging.

Add the hotspot in Settings › Scanner Wi-Fi (C4) or in setup mode (C3/C5).

| Test (Android hotspot, then iPhone hotspot) | Expected | Android | iPhone |
|---|---|---|---|
| Hotspot off 1 minute, then on | back online by itself within about 1 minute | | |
| Hotspot off 5 minutes, then on | back online by itself | | |
| Hotspot off 30 minutes, then on | back online by itself (it never gives up) | | |
| Walk away with the phone, come back | back online by itself | | |
| iPhone: screen locked 1 hour, scanner idle | still online (heartbeats keep it awake) | n/a | |
| Website shows "On: <hotspot>" with a signal word | yes | | |

When a test fails, keep the Serial lines from `Wi-Fi lost` to `Wi-Fi OK` (or
the last 30 lines) for Part H.

---

## Part E: 24-hour memory test (1.5.0)

1. Leave the scanner running on the hotspot for 24 hours, laptop attached
   with the Serial Monitor open, or not: the heartbeat sends `heap_min`
   and `uptime` to the server anyway.
2. Tap a card now and then (the heartbeat alone makes 720 HTTPS requests a day).
3. Read the numbers in the Supabase SQL Editor:
   ```sql
   select scanner_name, firmware_version, heap_min, uptime_s / 3600 as hours,
          wifi_ssid, wifi_rssi, last_seen_at
   from public.scanner where scanner_name = 'Bench test';
   ```
   Run it after 1 hour and after 24 hours.
4. **Pass**: `heap_min` after 24 h is within about 5 KB of the 1-hour value,
   and `hours` keeps growing. A `hours` that dropped back to 0 means the
   scanner restarted by itself: see Part G, "Restarts by itself".
5. Write the 1 h and 24 h values in the schema-todo.md table.

---

## Part F: firmware 1.6.0 (one program for every scanner)

Start this only when Parts B to E pass. **Test order on the board: 1.4.0
(Part B), then 1.5.0 (Parts C to E), then 1.6.0 (this part).** 1.4.0 and
1.5.0 stay the fallbacks: if 1.6.0 fails, upload 1.5.0 again.

New in 1.6.0: the scanner token is no longer in `secrets.h`. You paste it on
the scanner's FitTap-Setup page and the scanner keeps it in its flash. So the
same program (the same `secrets.h`) goes on every scanner. The token is never
shown again: not on the page, not on the screen, not in the Serial Monitor.

### F0. Compile first (and the PC test)

1.6.0 compiled without errors on 2026-12-23: 1,469,833 bytes (74%), esp32
4.0.0, NimBLE-Arduino 2.6.0. In your Arduino IDE:

1. Open `firmware/gym_scanner_1_6/gym_scanner_1_6.ino`.
2. Copy `secrets.example.h` to `secrets.h` in that folder. Fill in **only**
   `CHECKIN_URL`. Leave `SCANNER_TOKEN` and `WIFI_SSID` with the `//` in
   front: this scanner should start with no token and no Wi-Fi.
3. ESP32 Dev Module, **Minimal SPIFFS** partition scheme, press **✓ Verify**.
   Under 85% is fine; write the size line into
   `firmware/gym_scanner_1_6/README.md`.

The token rules were also tested on a PC (no board needed):
`firmware/tests/token_rules_test.cpp`, result "0 of 62 checks failed".

### F0b. Optional: Wokwi check

Like C0b, with the files in `firmware/gym_scanner_1_6/` (also copy
`token_rules.h` and `token_store.h`) and `gym_scanner_1_6/wokwi/`. Leave the
token in the Wokwi `secrets.h` as it is (not a real token). Use a TEST
scanner token and don't save the project.

| Test in the Serial Monitor | Expected |
|---|---|
| Start | `Token: none`, `No token yet: setup mode ...`, `Setup mode 2` |
| Type anything | `Setup mode (test): type !token <token>` |
| Type `!token` and 40 characters | `Too short: 40 of 48 characters ...`; still in setup mode |
| Type `!token` and the test token | `Token saved. Token: in flash, on trial`, restart, `Wi-Fi OK`, `Token: the new token is accepted ...`, `Heartbeat: ok` |
| Type `!tokeninfo` | `Token: in flash` (never the token itself) |
| Type `!token` and 48 made-up characters (0-9, a-f) | `Heartbeat: the new token was refused; trying the old token`, then `Token: the new token was refused, the old token is accepted and stays`; OLED "Token / Wrong token" for 1 minute |
| Type `!tokenclear` | `Token in flash deleted. Token: none`, setup mode again |

The `!` commands exist only in the Wokwi build; the real program does not
contain them (checked in the .bin file).

### F1. A new scanner with no token

1. On your phone: FitTap Admin › Scanners › **Register scanner**, gym: your
   test gym, name "Bench test 1.6". The token window opens: tap **Copy token**.
   Keep that phone for the next steps.
2. Upload 1.6.0 (F0). Expected Serial Monitor output:

```
FitTap 1.6.0, boot mode 0
Token: none
No token yet: setup mode until a token is pasted on the setup page
Setup mode 2 (1 both, 2 page, 3 Bluetooth)
Setup: Wi-Fi "FitTap-Setup-7A3C" on, page at http://192.168.4.1
```

   The OLED shows **Setup mode**, `FitTap-Setup-XXXX`, `Wi-Fi code ########`
   and **No token yet**. No Bluetooth without a token (the token only goes
   in through the page).
3. Write down the Wi-Fi code. **Wait 6 minutes.** It must still be in
   setup mode with the **same** code (no 5-minute limit, no restart).

   Same code after 6 minutes: ☐ yes ☐ no
4. On the phone: Settings › Wi-Fi › `FitTap-Setup-XXXX`, type the code. The
   setup page opens (iPhone: if not, Safari › `http://192.168.4.1`). It has
   **1. Scanner token**, **2. Wi-Fi**, **3. Finish**.
5. Part 1: paste the token (add a space or a new line on purpose) and tap
   **Save token**. Expected: "Token saved. Now choose the Wi-Fi below.",
   OLED "Token / Saved". Serial: `Setup: token saved (in flash, on trial)`.
   Check that the token itself is nowhere in the Serial Monitor: ☐ not there
6. Part 2: choose the gym Wi-Fi and type a **wrong** password, tap
   **Connect**. Expected: "Wrong password. Nothing was saved." and on the
   OLED "Wi-Fi / Wrong password / Nothing saved". Part 1 still says "Saved".
7. Same again with the right password. The OLED shows "Wi-Fi OK / Saved /
   Restarting..." (read it there if the phone lost the FitTap-Setup Wi-Fi).
   After the restart:

```
FitTap 1.6.0, boot mode 0
Token: in flash, on trial
Wi-Fi OK: "<gym Wi-Fi>" (-55 dBm)
Token: the new token is accepted; the old token and the website's Wi-Fi list are deleted
Heartbeat: ok
```

   OLED **Ready**. Admin › Scanners shows "Bench test 1.6" online.
8. Tap a test card: the same answers and speed as in C7.
9. Record the memory: `[heap]` lines during setup and around a tap; the
   minimum must stay above 40 KB.

| Step | Result |
|---|---|
| F1.3 no restart for 6 min | |
| F1.5 token saved, not printed | |
| F1.6 wrong password: token kept | |
| F1.7 online, "accepted" | |
| F1.9 lowest `[heap] min` | |

### F2. The token box

Hold the button 5 s for setup mode (now with a token: 5-minute limit, and
Bluetooth too). On the page, part 1:

| Paste | Expected message |
|---|---|
| Only the first 40 characters | "Too short: 40 of 48 characters ..." |
| `Token: ` and the token | "Character 1 is not allowed ..." |
| The token in CAPITALS | saved (capitals become small letters) |
| Nothing | "Paste the scanner token first." |
| The same token again | "This token is already saved." |

Then tap **Finish**: it restarts and is online again (no Wi-Fi password
needed). On an iPhone, check that the box does not start with a capital
letter and does not "correct" the token.

### F3. Changing the token

1. **Rotate:** Admin › Scanners › Rotate token, copy it. Hold the button 5 s,
   paste it in part 1, **Save token**, **Finish**. Expected:
   `Token: the new token is accepted ...`, Ready. (The old token stopped
   working at Rotate, so the scanner shows "Not active / Check FitTap Admin"
   until you paste it.)
2. **Wrong token:** hold 5 s, paste the token of another test scanner (or 48
   made-up characters 0-9/a-f), **Finish**. Expected:
   `the new token was refused; trying the old token`, then
   `the old token is accepted and stays`. OLED "Token / Wrong token / The old
   token is / back in use" for 1 minute, then Ready.
3. **Both refused:** register a second scanner as **No gym yet (in stock)**
   and copy its token. Rotate "Bench test 1.6"'s token in Admin but do not
   paste the new one, so the token in the scanner is now refused. Paste the
   in-stock token, Finish. Expected: both refused, OLED "Not active / Check
   FitTap Admin / Trying every 2 min / Hold button 5 s". Then in Admin, Move
   the in-stock scanner to your test gym: within 2 minutes
   `Token: the new token is accepted`, Ready.
4. **Power cut:** during 1., pull the USB cable right after **Save token**,
   and again right after the restart (before "accepted"). Plug back in each
   time: it must come back with a working token (Ready, or "Not active" only if
   the token you pasted was rotated away), **never "No token yet"**.
5. **Moved to another gym:** after a new gym's token is accepted, the
   Serial Monitor shows the network list without the old gym's networks,
   and `Heartbeat: new Wi-Fi list (version N)` if the new gym has a list.

### F4. In stock, in repair or revoked

1. Admin › Scanners › Move "Bench test 1.6" to **In stock**. Within 2 minutes
   the OLED shows "Not active / Check FitTap Admin / Trying every 2 min / Hold
   button 5 s", and Serial: `token refused; not active (token kept ...)`.
   Tap a card: the same screen comes back after the red light (no check-in).
2. Move it back to your test gym. Within 2 minutes: Ready, without pasting
   anything (the token was kept).
3. Last: Admin › Scanners › Revoke a test scanner. Within 2 minutes the OLED
   shows "Not active / Check FitTap Admin". It never works again (revoked
   tokens stay refused); register a new one and paste its token.

### F5. Two scanners, one program (if you have a second ESP32)

Upload the **same** program (same `secrets.h`, no token) to both. Give each
its own token on its own setup page (F1). Both must be online in Admin under
their own names, and taps must show the right scanner in Check-ins.

**Going back to 1.5.0:** upload `firmware/gym_scanner_1_5/` with a
`secrets.h` that has the token. 1.5.0 ignores the token in flash.

---

## Part G: when something goes wrong

| What you see | What it means | What to try |
|---|---|---|
| No COM port in Arduino IDE | USB driver missing, or a charge-only cable | Install the CP210x or CH340 driver (search the chip name printed near the USB port); try another cable |
| `Failed to connect to ESP32` / stuck on "Connecting…" | the board is not in upload mode | Hold **BOOT** while the upload starts |
| `Sketch too big` (1.5.0) | wrong partition scheme | Tools › Partition Scheme › **Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)** |
| `PN532 not found` | SPI switches, a wire or its soldered pins | Set the PN532 switches to SPI; check the wires on S of 18, 19, 23 and 5, and 3.3 V between V and G; look at the solder joints on its pins |
| OLED stays black | wrong address, SDA/SCL swapped, or VCC/GND swapped | Swap the wires on S of 21 and S of 22; check VCC and GND against the OLED's printed names; some boards use 0x3D (change `0x3C` in the code) |
| Reader or screen broke, or gets hot | the expansion board's jumper was on 5 V | Unplug at once; set the jumper to 3.3 V; measure V to G (about 3.3) before plugging parts back in |
| No beep | buzzer wires swapped, or not on 27 | Red on S of 27, black on G of 27; the SFM-20B only sounds one way round |
| `Wi-Fi: "<name>" did not work (reason 201)` | network not found | It's 5 GHz, off, or too far. Use 2.4 GHz (Part D settings) |
| `... (reason 202)` or `(reason 15)` | wrong password (or WPA3-only) | Fix the password; set the hotspot to WPA2 |
| `HTTPS failed` + `TLS: ...X509 - Certificate verification failed` | the server's certificate is not trusted by `ca_roots.h` | Note the TLS line; the certificate authority must be added to `ca_roots.h` (ask Copilot with the line) |
| `HTTPS failed: connection refused` / `connection lost` | no internet behind the Wi-Fi | Open a website on the phone using the same Wi-Fi |
| `Heartbeat: token refused` / OLED "Stopped" (1.4.0, 1.5.0) or "Not active" (1.6.0) | wrong, rotated or revoked token, or the scanner is in stock or in repair | 1.4.0/1.5.0: copy the current token from Admin › Scanners into `secrets.h` and upload again. 1.6.0: hold the button 5 s and paste it on the setup page |
| 1.6.0: OLED "No token yet" stays | no token saved yet | Join FitTap-Setup-…, paste the token in part 1; read the message (too short, character N not allowed) |
| 1.6.0: OLED "Token / Wrong token" | the pasted token is not this scanner's (or was rotated); the old token is back in use | Copy the scanner's current token in Admin (Rotate token if lost) and paste it again |
| 1.6.0: OLED "Not active / Check FitTap Admin" | the server refuses both tokens: the scanner is in stock, or both were rotated or revoked | Admin › Scanners: move it to a gym, or Rotate token and paste the new one; it tries again every 2 minutes |
| 1.6.0: the page stops answering after Connect | the phone left FitTap-Setup while the scanner tested the Wi-Fi | Read the result on the scanner's screen; join FitTap-Setup again if needed |
| `Heartbeat: no answer (400)` after the update | the function is new but the database is old | Run `npx supabase db push --remote` (Part A3, step 2) |
| Website never says "Has the latest list" | the scanner is offline, or runs 1.4.0, or Part A3 was skipped | Check firmware 1.5.0 and Online; check Part A3 |
| `Setup: low memory with both on` | not enough memory for Bluetooth + page | Allowed: one at a time (short press switches). Record the numbers |
| `Restarted by the watchdog` | the program hung for 60 s | Note the lines above it and what you did; check that `FITTAP_TEST_HANG` is not in `secrets.h` |
| `Reader: no answer` while it runs | a loose PN532 wire or weak power | Check the wires and 3.3 V; the scanner starts it again by itself |
| Restarts by itself (`boot mode 0` again, `uptime` back to 0) | crash, often memory or power | Note the lines above `rst:`; check `[heap] min`; use a 2 A USB charger and a short cable |
| iPhone doesn't open the setup page | captive page not detected | Safari › `http://192.168.4.1` |
| Bluetooth: no "FitTap-…" in the list | not in setup mode, Bluetooth build off, or too far | Hold the setup button 5 s; check `Setup: Bluetooth on`; move closer |
| Bluetooth: no code prompt, "did not finish the secure pairing" | the browser/OS could not pair | Try Android Chrome; otherwise use the FitTap-Setup page (it always works) |

**Going back to 1.4.0** at any time: open `firmware/gym_scanner/gym_scanner.ino`
with its own `secrets.h` and upload. The Wi-Fi networks saved by 1.5.0 stay in
flash but 1.4.0 ignores them.

---

## Part H: asking Copilot for help

GitHub Copilot Chat (in VS Code) works best with exact text. Give it:

1. The step you are on (for example "hardware-test-guide.md C3 step 4").
2. **The Serial Monitor lines**, copied as text (Ctrl+A, Ctrl+C in the Serial
   Monitor), from the restart up to the problem.
3. What you expected (copy the expected block from this guide).
4. The file to look at: `firmware/gym_scanner_1_5/gym_scanner_1_5.ino` (normal
   mode), `setup_mode.h` (setup mode), `wifi_store.h` (saved networks).

Example: *"I'm on hardware-test-guide.md C1. Expected 'Setup: Bluetooth on as
FitTap-…' but the Serial Monitor shows: <paste>. The code is in
firmware/gym_scanner_1_5. What does this mean and what should I check?"*

Never paste `secrets.h`, the scanner token or a Wi-Fi password into a chat.
