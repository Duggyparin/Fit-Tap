# FitTap scanner firmware

`gym_scanner/` is the program for the scanner box: an ESP32 board with a
PN532 NFC reader (SPI), an optional 0.96" OLED (SSD1306, I2C), a green and a
red LED and a buzzer. Version **1.4.0**.

## What it does

- Reads a card and asks the FitTap server (the `checkin` Edge Function)
  whether the member may enter, then shows the answer with lights, beeps and
  text.
- Every 2 minutes it sends a **heartbeat**, so the website shows it as
  online even when nobody taps. If staff are linking a card, the screen
  shows **"Link card / Tap card for <name>"** (it can take up to 2 minutes to
  appear; tapping works right away either way).
- Checks the server's HTTPS certificate against `ca_roots.h` (public root
  certificates; no secrets).
- Online only: without internet it shows "Offline / See front desk" and staff
  check members in by hand on the website.

What the screen says:

| Situation | Screen |
|---|---|
| Allowed | Hi Juan · 23 days left (green, 1 beep) |
| Membership ended | Denied · Membership expired (red, 2 beeps) |
| Membership frozen | Denied · Membership frozen |
| Lost or disabled card | Denied · Card lost/disabled |
| Card not linked to anyone | Denied · Unknown card |
| Linking: success | Linked · Juan |
| Linking: card belongs to someone else | Not linked · Card already in use |
| Linking: card from another gym | Not linked · Other gym's card |
| Linking: lost or disabled card | Not linked · Card lost/disabled |
| Token wrong, rotated or revoked | Stopped · Scanner revoked |
| No internet | Offline · See front desk |
| Anything unexpected | Denied / Error · See front desk |

## Test it without hardware (Wokwi)

See [wokwi/README.md](wokwi/README.md): the firmware runs in the Wokwi
simulator with a typed-card test mode (`#define SIMULATED_READER` in
`secrets.h`, simulator only).

## Put it on a scanner

1. **Arduino IDE 2** (arduino.cc). In **Boards Manager**, install
   **esp32 by Espressif Systems**. Choose the board **ESP32 Dev Module**.
2. **Library Manager**: install **Adafruit PN532**, **Adafruit SSD1306**,
   **Adafruit GFX Library** and **ArduinoJson** (version 7).
3. **Get a token**: FitTap website as the platform admin, **Scanners >
   Register scanner**, choose the gym, name it (for example "Front door").
   Copy the token it shows once. (Lost it? **Rotate token** makes a new one;
   the old one stops working.)
4. In `gym_scanner/`, copy `secrets.example.h` to **`secrets.h`** and fill in
   the Wi-Fi name and password (2.4 GHz), `CHECKIN_URL`
   (`https://<project-ref>.supabase.co/functions/v1/checkin`) and the token.
   `secrets.h` is ignored by Git; never send it to anyone.
5. Open `gym_scanner/gym_scanner.ino`, connect the ESP32 by USB, choose its
   port, click **Upload**.
6. Open **Serial Monitor** (115200 baud). You should see "Wi-Fi OK" and the
   reader version. Within a few seconds the scanner shows **Ready**, and on
   the website (Scanners) it shows **Online** with firmware **1.4.0**.

## If something goes wrong

- **"HTTPS failed" in Serial Monitor, screen "Offline" while Wi-Fi works**:
  the server's certificate did not match `ca_roots.h`. Check `CHECKIN_URL`
  first. If it is right, Supabase may have changed certificate authority:
  tell the developer (the fix is a new `ca_roots.h`).
- **"Stopped / Scanner revoked"**: the token is wrong or was rotated or
  revoked. Register or rotate in the admin area, update `secrets.h`, upload.
- **"Reader not found"**: check the PN532 wiring and that its switches are
  set to SPI.
- **Website says offline**: the scanner sends a heartbeat every 2 minutes;
  the website calls it offline after 5 minutes without one.

## Not done yet

- Offline mode (checking members in without internet), roadmap #10.
- Not yet tested on real hardware with this version: expect small fixes on
  the first upload.
