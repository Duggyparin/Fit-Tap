# Testing the scanner in Wokwi (no hardware needed)

[Wokwi](https://wokwi.com) simulates the ESP32, the OLED, the LEDs and the
buzzer in your browser, with real internet. It has **no NFC reader**, so the
firmware's test mode lets you **type a card ID** in the Serial Monitor instead
of tapping a card.

What this tests: the firmware's logic, the screen messages, the LEDs and
beeps, Wi-Fi, the secure HTTPS connection to Supabase (`ca_roots.h`), the
heartbeat (Online on the website), link mode, and a revoked token.
What it cannot test: the PN532 reader, card range through the box, real Wi-Fi
conditions, wiring and power. Those need the real scanner
(see the test checklist in `docs/FitTap-Hardware-and-Integration-Guide.pdf`).

## Set up (once)

1. **Test scanner token**: FitTap website as platform admin, **Scanners >
   Register scanner**, choose your test gym, name it **Wokwi test**. Copy the
   token.
2. Go to **wokwi.com**, under **Start from scratch** choose **ESP32** (the free
   simulator; you do not need Wokwi Pro).
3. Replace the contents of the tabs, and add files with the small arrow next
   to the tabs (**New file...**):

   | Wokwi file | Copy from (this project) |
   |---|---|
   | `sketch.ino` | `firmware/gym_scanner/gym_scanner.ino` |
   | `diagram.json` | `firmware/wokwi/diagram.json` |
   | `libraries.txt` (new file) | `firmware/wokwi/libraries.txt` |
   | `ca_roots.h` (new file) | `firmware/gym_scanner/ca_roots.h` |
   | `secrets.h` (new file) | `firmware/wokwi/secrets.wokwi.h`, then fill in your project address and the test token |

4. Click the green **Start** (▶). The first start downloads the libraries and
   takes a minute.

**Do not save or share this Wokwi project while the token is in it**, and
**revoke the Wokwi test scanner** in Admin > Scanners when you finish.

## What to try

Watch the OLED, the LEDs and the Serial Monitor (bottom). Type a card ID and
press Enter to "tap" it.

| Try | Expected |
|---|---|
| Start | "Starting", "Wi-Fi...", then "Ready / Tap your card". Website: Scanners shows **Wokwi test Online**, firmware 1.4.0 |
| Type `04AAAAAAAAAAAA` (a new card) | Red LED, two beeps, "Denied / Unknown card". It appears in the website's *Choose from recent taps* |
| Website: a member > Link card > Tap on scanner > Start waiting, then type `04AAAAAAAAAAAA` | "Linked / name", green. Website shows the card linked |
| Type `04AAAAAAAAAAAA` again (after 3 seconds) | Green, "Hi name / N days left"; it appears in Check-ins |
| Same ID twice within 3 seconds | The second one is ignored |
| Admin: Rotate token for Wokwi test, then type a card ID | "Stopped / Scanner revoked" |
| Stop the simulation for 6+ minutes | Website shows Wokwi test **Offline** |

Card IDs are 8, 14 or 20 characters of 0-9 and A-F (for example
`04A1B2C3D4E5F6`). Spaces and colons are ignored.

## If something goes wrong

- **Serial Monitor: "HTTPS failed"** while "Wi-Fi OK" was shown: check
  `CHECKIN_URL` in `secrets.h`. If it is right, the certificate list may need
  an update: tell the developer.
- **"Stopped / Scanner revoked"** right away: the token in `secrets.h` is
  wrong, or the test scanner was revoked.
- **Stuck at "Wi-Fi..."**: the SSID must be exactly `Wokwi-GUEST` with an
  empty password.
