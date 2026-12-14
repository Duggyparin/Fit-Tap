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

**Not compiled yet (2026-12-14).** The ESP32 board package (esp32 4.0.0, about
5 to 6 GB with its compilers) did not fit on the PC: the install stopped with
"not enough space on the disk" and was removed again. The code was checked by
reading it, not by a compiler, so expect the first compile to point out a few
small things (most likely in the NimBLE calls in `setup_mode.h`, whose API
changed between NimBLE-Arduino versions).

To compile it yourself once about 8 GB is free (Arduino IDE: open the sketch,
choose the board and partition scheme above, press ✓ Verify). With arduino-cli:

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
| | real (Bluetooth on) | | | | |
| | Wokwi (FITTAP_NO_BLE) | | | | |
