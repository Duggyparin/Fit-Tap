# FitTap scanner firmware 1.6.0 (one program for every scanner)

Versions 1.4.0 (`../gym_scanner/`) and 1.5.0 (`../gym_scanner_1_5/`) stay the
working fallbacks. 1.6.0 is 1.5.0 (Wi-Fi setup, roadmap #34, #35, #36) plus:
the scanner token is pasted on the FitTap-Setup page and kept in flash, so the
same program goes on every scanner. **Not tested on a real board yet. Test
steps: [docs/hardware-test-guide.md](../../docs/hardware-test-guide.md),
Part F (after 1.4.0 in Part B and 1.5.0 in Parts C to E).**

## The token (new in 1.6.0)

- **Where it comes from:** FitTap Admin › Scanners › Register scanner (or
  Rotate token) shows it once. On the scanner's FitTap-Setup page, part 1
  "Scanner token", paste it and tap Save token. Only through the page, never
  over Bluetooth. `SCANNER_TOKEN` in `secrets.h` is an optional fallback for
  the old way; `CHECKIN_URL` stays in `secrets.h`.
- **The box:** spaces, line breaks and the invisible spaces phones add are
  removed, capitals become small letters, then it must be exactly 48
  characters of 0-9 and a-f; otherwise the page says why (too short, too
  long, character N not allowed).
- **Never shown:** not on the page (the box is always empty), not on the
  screen, not in the Serial Monitor (only "Token: none / in flash / in flash,
  on trial / built in").
- **No token:** setup mode with the page only, **no 5-minute limit and no
  early exit** (otherwise it would restart in a loop with a new FitTap-Setup
  code each time). The screen says "No token yet".
- **Token and Wi-Fi are saved separately:** a wrong Wi-Fi password never
  loses the token; a new token does not need the Wi-Fi password again
  (Finish). After the Wi-Fi is saved the scanner restarts only if it has a
  token. **Finish** restarts it.
- **Trial:** a new token is kept together with the old one until the server
  accepts one (200). The new one is tried first, then right away the old one.
  The accepted one stays, the other is deleted. Both refused (401): both kept,
  screen "Not active / Check FitTap Admin", tried again every 2 minutes (a
  scanner in stock is refused until it is moved to a gym). No answer or a 500
  changes nothing. Every flash write is ordered so a power cut never loses a
  token.
- **New gym:** when a new token is accepted, the website's Wi-Fi list is
  forgotten (version 0), because list numbers count per gym; the network set
  on the scanner itself stays.
- **Refused later:** when a token that worked before is refused (401: the
  scanner was moved to stock or repair, or the token was rotated or revoked),
  the screen says "Not active / Check FitTap Admin / Trying every 2 min / Hold
  button 5 s", in the heartbeat and after a tap. The token is never erased;
  the scanner keeps asking every 2 minutes and works again by itself once it
  is back at a gym. (1.4.0 and 1.5.0 show "Stopped / Scanner revoked" here.)
- **Screens:** "Token / Wrong token" (the new token was refused, the old one
  is back) for 1 minute; "Not active / Check FitTap Admin".
- **The rules** are in `token_rules.h` (plain C++), tested on a PC by
  `../tests/token_rules_test.cpp` (62 checks, including a power cut between
  every saving step and two scanners with different tokens). Build and run
  from the `firmware` folder with any C++17 compiler, for example
  `g++ -std=c++17 -o token_rules_test tests/token_rules_test.cpp`.

## Files

| File | What it is |
|---|---|
| `gym_scanner_1_6.ino` | Normal mode: taps (same flow as 1.4.0), networks in order, heartbeat with Wi-Fi status, the token trial, setup button, memory log |
| `setup_mode.h` | Setup mode: "FitTap-Setup-XXXX" Wi-Fi with a setup page (token, Wi-Fi #36, Finish) and Bluetooth (#34, Wi-Fi only) |
| `token_rules.h` | The token and setup-mode rules (plain C++, tested on a PC) |
| `token_store.h` | The token in flash (Preferences), never printed |
| `wifi_store.h` | Networks and the boot mode in flash (Preferences) |
| `ca_roots.h` | Public root certificates for HTTPS (same as 1.4.0) |
| `secrets.example.h` | Copy to `secrets.h` (never committed) |
| `wokwi/` | Simulator files: test build without Bluetooth, setup button on GPIO 4 |

## Build settings

- Board: **ESP32 Dev Module** (classic ESP32-WROOM-32, 4 MB flash).
- **Tools › Partition Scheme › "Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)"**
  (arduino-cli: `--fqbn esp32:esp32:esp32:PartitionScheme=min_spiffs`).
- Libraries: Adafruit PN532, Adafruit SSD1306, Adafruit GFX Library,
  ArduinoJson (7.x), NimBLE-Arduino (2.x).
- Size and versions of the last compile: see "Compile results" below.

## How it behaves

- **Networks, in order:**
  1. The "local" network set in setup mode.
  2. Up to 3 networks from the website (Settings › Scanner Wi-Fi).
  3. The optional `WIFI_SSID` in `secrets.h`.

  Each is tried for up to 15 s. After the whole list, it waits 5 s (growing to 30 s) and starts again, forever.
- **Setup mode** starts when:
  - there is no network at all,
  - no network worked for 2 minutes after starting, or
  - the setup button (GPIO 4 to GND) is held for 5 seconds.

  It ends after a network is saved (with a token), on Finish, after 5 minutes, or when a saved network is visible again and nobody is connected. Without a token none of these apply except Finish (which needs a token).
- **No token at all:** setup mode at once (page only, no time limit).
- **Memory:** in normal mode, Bluetooth memory is released at start. `[heap]`
  lines in the Serial Monitor show free / minimum / largest block. Bluetooth
  and the setup page run together only if the minimum stays above 40 KB.
- **Watchdog:** if the program hangs for 60 s, the board restarts by itself and
  prints `Restarted by the watchdog`. A stuck secure connection stops after 10 s.
- **Card reader check** every 30 s. While the PN532 does not answer: "Reader /
  not found", a new try every 5 s, and no heartbeats, so the website shows the
  scanner as offline. Tests: hardware-test-guide.md, C8.
- **Wi-Fi passwords** are stored without encryption in flash (decided). After a
  lost or stolen scanner, change the gym's Wi-Fi password.

## Bluetooth protocol

The same as `src/lib/wifiSetup.ts` (the website):
- service `6f1c0001-8b6e-4b8e-9c3a-2f7d0b5e4a10`
- networks `…0002` (read)
- credentials `…0003` (write; encrypted and authenticated, passkey on the OLED)
- status `…0004` (read, notify)
- command `…0005` (write)
- code `…0006` (write)

## Compile results

**Compiled on 2026-12-23 without errors.** Not tested on a real board yet.
There is one harmless warning: `NimBLEService::start()` is deprecated. It does
nothing in NimBLE-Arduino 2.6; the Bluetooth service starts by itself when
advertising starts.

In Arduino IDE: open the sketch, choose the board and partition scheme above,
press ✓ Verify. The first compile takes about 8 minutes. The full board package
needs about 5 to 6 GB; on the project PC only the parts for the classic ESP32
are installed (2.3 GB). With arduino-cli:

```
arduino-cli config set board_manager.additional_urls https://espressif.github.io/arduino-esp32/package_esp32_index.json
arduino-cli core update-index
arduino-cli core install esp32:esp32
arduino-cli lib install "Adafruit PN532" "Adafruit SSD1306" "Adafruit GFX Library" "ArduinoJson" "NimBLE-Arduino"
arduino-cli compile --fqbn esp32:esp32:esp32:PartitionScheme=min_spiffs firmware/gym_scanner_1_6
```

(`secrets.h` must exist in the folder first: copy `secrets.example.h`.)
The last line prints "Sketch uses N bytes (X%) of program storage space":
write N and X here and in docs/schema-todo.md. X should stay under 85%.

| Date | Build | Sketch size | % of 1.9 MB | Global variables | Core / NimBLE versions |
|---|---|---|---|---|---|
| 2026-12-23 | 1.6.0 real (Bluetooth on) | 1,469,833 bytes | 74% | 65,372 bytes (19%) | esp32 4.0.0 / NimBLE 2.6.0 |
| 2026-12-23 | 1.6.0 Wokwi (SIMULATED_READER, FITTAP_NO_BLE) | 1,197,401 bytes | 60% | 55,624 bytes (16%) | esp32 4.0.0 |
| 2026-12-15 | 1.5.0 real, for comparison | 1,462,693 bytes | 74% | 65,260 bytes (19%) | esp32 4.0.0 / NimBLE 2.6.0 |

The `!` test commands (`!token`, `!tokeninfo`, `!tokenclear`, `!nets`, ...)
are only in the Wokwi build: on 2026-12-23 the real .bin contained none of
them (searched for "!token", "!nets", "!hang"), the Wokwi .bin did.

Other libraries: Adafruit PN532 1.3.4, Adafruit SSD1306 2.5.18, Adafruit GFX
2.0.1, Adafruit BusIO 1.17.4, ArduinoJson 7.4.3. Firmware 1.4.0 and 1.5.0 also
compile with these versions (2026-12-23: 1.4.0 88% of its 1.3 MB default
scheme, 1.5.0 74%).
