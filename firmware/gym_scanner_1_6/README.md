# FitTap scanner firmware 1.5.0 (Wi-Fi setup)

Version 1.4.0 in `../gym_scanner/` stays the working fallback. This version
adds Wi-Fi setup without a laptop (roadmap #34, #35, #36). **Test steps:
[docs/hardware-test-guide.md](../../docs/hardware-test-guide.md), Part C.**

## Files

| File | What it is |
|---|---|
| `gym_scanner_1_5.ino` | Normal mode: taps (same flow as 1.4.0), networks in order, heartbeat with Wi-Fi status, setup button, memory log |
| `setup_mode.h` | Setup mode: "FitTap-Setup-XXXX" Wi-Fi with a setup page (#36) and Bluetooth (#34) |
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

  It ends after a network is saved, after 5 minutes, or when a saved network is visible again and nobody is connected.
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

**Compiled on 2026-12-15 without errors.** Not tested on a real board yet.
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
arduino-cli compile --fqbn esp32:esp32:esp32:PartitionScheme=min_spiffs firmware/gym_scanner_1_5
```

(`secrets.h` must exist in the folder first: copy `secrets.example.h`.)
The last line prints "Sketch uses N bytes (X%) of program storage space":
write N and X here and in docs/schema-todo.md. X should stay under 85%.

| Date | Build | Sketch size | % of 1.9 MB | Global variables | Core / NimBLE versions |
|---|---|---|---|---|---|
| 2026-12-15 | real (Bluetooth on) | 1,462,693 bytes | 74% | 65,260 bytes (19%) | esp32 4.0.0 / NimBLE 2.6.0 |
| 2026-12-15 | Wokwi (FITTAP_NO_BLE) | 1,189,333 bytes | 60% | 55,176 bytes (16%) | esp32 4.0.0 |
| 2026-12-15 | real + FITTAP_TEST_HANG (testing only) | 1,462,881 bytes | 74% | 65,260 bytes (19%) | esp32 4.0.0 / NimBLE 2.6.0 |

Other libraries: Adafruit PN532 1.3.4, Adafruit SSD1306 2.5.18, Adafruit GFX
2.0.1, Adafruit BusIO 1.17.4, ArduinoJson 7.4.3. Firmware 1.4.0 also compiles
with these versions.
