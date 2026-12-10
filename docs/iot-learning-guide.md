# IoT learning guide: from zero to a working FitTap scanner

For: the FitTap admin, starting with no electronics or IoT experience.
Goal: understand, build, flash and fix the FitTap scanner yourself.
Pace: about 2 to 4 weeks of evenings. Each stage ends with a small exercise;
do not skip ahead, every stage is used by the next.

Links were checked on 2026-12-10. YouTube videos sometimes disappear; if one
is gone, search YouTube for the same title.

---

## The big picture: what you are building

```
 NFC card  ──tap──>  PN532 reader  ──SPI wires──>  ESP32 (the small computer)
                                                     │  shows result on OLED,
                                                     │  LEDs and buzzer
                                                     │
                                         Wi-Fi + HTTPS (encrypted internet)
                                                     │
                                                     v
                          Supabase "checkin" function (the server)
                                                     │
                                       database: is this card's member allowed?
                                                     │
                                                     v
                               the FitTap website shows the check-in
```

"IoT" (Internet of Things) just means a small device that talks to a server
over the internet. In FitTap, the **ESP32** is the device. It does three
jobs: read a card (PN532), ask the server (Wi-Fi + HTTPS), and show the
answer (OLED, LEDs, buzzer). The website and database are already done.
You only need to learn the device side.

---

## Stage 0: electricity basics (2 evenings)

You need just enough to not break parts and to choose a resistor.

Read:
- SparkFun: [Voltage, Current, Resistance, and Ohm's Law](https://learn.sparkfun.com/tutorials/voltage-current-resistance-and-ohms-law/all): the one formula you need, V = I × R, and why an LED needs a resistor.
- SparkFun: [What is a Circuit?](https://learn.sparkfun.com/tutorials/what-is-a-circuit/all?print=1)
- University of Washington Makeability Lab: [Lesson 1: Voltage, Current, and Resistance](https://makeabilitylab.github.io/physcomp/electronics/electricity-basics.html) (a free course; the rest of it is good too).
- Raspberry Pi: [Electronics 101: electricity basics](https://www.raspberrypi.com/news/electronics-101-1-electricity-basics/). It works out an LED resistor value step by step.

What to remember for FitTap:
- The ESP32 and the PN532 run on **3.3 V**. Never connect 5 V to their signal pins.
- Every LED needs a resistor in series. **220 Ω** is the safe standard choice.
- Always unplug USB before changing wires.

Exercise: explain to yourself why a 220 Ω resistor protects an LED on a 3.3 V pin.

## Stage 1: tools: breadboard, multimeter, soldering (2 to 3 evenings)

- SparkFun: [How to Use a Breadboard](https://learn.sparkfun.com/tutorials/how-to-use-a-breadboard/all). You build the whole scanner on one before soldering anything.
- Multimeter videos (pick one):
  - [How to Use a Multimeter for Beginners: Voltage, Resistance, Continuity and Amps](https://www.youtube.com/watch?v=TdUK6RPdIrA)
  - [How To Use a Multimeter (For Beginners)](https://www.youtube.com/watch?v=ciyWwcKmPC4)
  - [How to Use a Digital Multimeter: Complete Guide For Beginners](https://www.youtube.com/watch?v=SyCS8vc0gkg)

  The most useful mode for you is **continuity** (the beep). It finds bad wires and bad solder joints.
- SparkFun: [How to Solder: Through-Hole Soldering](https://learn.sparkfun.com/tutorials/how-to-solder---through-hole-soldering/all). Many PN532 and OLED boards arrive with loose header pins you must solder on. Practice on a cheap board first.

Exercise: on a breadboard, power an LED + 220 Ω resistor from the ESP32's
3.3 V pin and GND (no code yet). Check the voltage with the multimeter.

## Stage 2: ESP32 and Arduino IDE (3 to 4 evenings)

Setup:
- Random Nerd Tutorials: [Installing ESP32 Board in Arduino IDE 2](https://randomnerdtutorials.com/installing-esp32-arduino-ide-2-0/). If Windows shows no COM port, install the **CP210x** (or **CH340**, depending on your board) USB driver mentioned there.

Learn (watch at least one series from the start):
- DroneBot Workshop: [Getting Started with the ESP32](https://dronebotworkshop.com/esp32-intro/) (article with code). The matching YouTube series is listed at [Class Central: Introduction to ESP32 – Getting Started](https://classcentral.com/course/youtube-introduction-to-esp32-getting-started-129034).
- [ESP32 Tutorial for Beginners](https://www.youtube.com/playlist?list=PL2NeaKs4fcMzFLZ_7MP8Pd75mSjpxnyXi) (YouTube playlist: Arduino IDE setup, GPIO, PWM, sensors).
- [How to Use ESP32 with Arduino IDE](https://www.youtube.com/watch?v=lhwalq4lIqM) and [ESP32 First Program: LED Blink](https://www.youtube.com/watch?v=Yh9PsNiD99c) (short videos).
- Makeability Lab: [Lesson 1: Intro to the ESP32](https://makeabilitylab.github.io/physcomp/esp32/esp32.html) (written course).
- Paul McWhorter's channel, [Paul McWhorter Teaches Technology](https://m.youtube.com/@paulmcwhorter): slow, very beginner-friendly Arduino lessons. Good if the faster videos lose you.

Key ideas to understand: `setup()` runs once, `loop()` runs forever;
`pinMode`, `digitalWrite`, `delay`; the **Serial Monitor** (set it to
**115200** baud, the speed FitTap uses).

Exercise: blink an LED on **GPIO 25**. That is exactly FitTap's green LED.
Then print "hello" to the Serial Monitor every second.

## Stage 3: practise without hardware in Wokwi (1 to 2 evenings)

Wokwi is the free online simulator you already used for FitTap.
- Wokwi docs: [ESP32 Simulation guide](https://docs.wokwi.com/guides/esp32).
- [Wokwi IoT Training Series](https://www.youtube.com/playlist?list=PLpaRDLHwFLO6YrJh9icsfQUu8ppcss7Lf) (YouTube playlist).
- [How to Send & Receive Serial Data with ESP32 in Wokwi Simulator](https://www.youtube.com/watch?v=kAKGynbu3Kg). That is how FitTap's test mode reads typed card IDs.

Exercise: open the FitTap Wokwi project again (`firmware/wokwi/README.md`)
and change the text the OLED shows while idle. Do not save a project that
contains a scanner token.

## Stage 4: the OLED screen (1 to 2 evenings)

- Random Nerd Tutorials: [ESP32 OLED Display with Arduino IDE](https://randomnerdtutorials.com/esp32-ssd1306-oled-display-arduino-ide/).
  Uses the same two libraries as FitTap (Adafruit SSD1306 + Adafruit GFX),
  the same pins (**SDA 21, SCL 22**) and usually address **0x3C**.

Exercise: show your name on the real OLED. If it stays black, check the
address (0x3C vs 0x3D) and that SDA/SCL are not swapped.

## Stage 5: reading NFC cards with the PN532 (3 to 4 evenings): the core

Read:
- Adafruit: [PN532 RFID/NFC Breakout and Shield guide](https://learn.adafruit.com/adafruit-pn532-rfid-nfc). Same library as FitTap (Adafruit_PN532). It explains the **mode switches/jumpers**: the board must be set to **SPI**.
- Elechouse: [Getting Started with PN532: Beginner Guide for Arduino and ESP32](https://www.elechouse.com/?p=5934). Elechouse makes the common red PN532 board. Its troubleshooting table covers "ESP32 not finding the module".
- How2Electronics: [Interfacing PN532 NFC RFID Module with Arduino](https://how2electronics.com/interfacing-pn532-nfc-rfid-module-with-arduino/) (all three modes: UART, I2C, SPI).
- University of the Arts London: [Using a PN532 RFID reader](https://lab.arts.ac.uk/books/physical-computing/page/using-an-pn532-rfid-reader).

Watch:
- [PN532 NFC/RFID with ESP32: SPI Protocol Deep Dive](https://www.youtube.com/watch?v=hMIoHCHLVj4)
- [RFID/NFC reader & writer with PN532 ft. Arduino and ESP](https://www.youtube.com/watch?v=2qf6gIqhWNA)
- [ESP32 with NFC Module (PN532) read UID](https://www.youtube.com/watch?v=HRG-oy65oXY)

FitTap wiring (SPI): **SCK 18, MISO 19, MOSI 23, SS 5**, 3.3 V, GND.

Good to know:
- Many tutorials use the **MFRC522** reader instead (for example Random
  Nerd Tutorials' [ESP32 with MFRC522](https://randomnerdtutorials.com/esp32-mfrc522-rfid-reader-arduino/)).
  It is a *different* module. The ideas are the same, but FitTap's firmware is
  written for the **PN532**, so buy a PN532.
- FitTap identifies cards by their **UID** (the chip's factory ID). Phones
  show a different random UID each time, so a phone cannot replace the card.
- 125 kHz cards do not work; use 13.56 MHz cards such as **NTAG215**.

Exercise: print the UID of each card in the Serial Monitor (the library's
`readMifare`/`iso14443a_uid` example). Write the UIDs down: these are what you
register in FitTap Admin > Card orders > Register batch.

## Stage 6: Wi-Fi and HTTPS: talking to the server (2 to 3 evenings)

- Random Nerd Tutorials: [ESP32/ESP8266 with HTTPS and SSL/TLS Encryption: Basic Concepts](https://randomnerdtutorials.com/esp32-esp8266-https-ssl-tls/).
  This explains what a **root certificate** is, which is what FitTap's `ca_roots.h` holds.
- Random Nerd Tutorials: [ESP32 HTTPS Requests (Arduino IDE)](https://randomnerdtutorials.com/esp32-https-requests/).
  Uses `WiFiClientSecure` + `HTTPClient` with `setCACert`, exactly like FitTap's `postJson()`.

Remember: `setInsecure()` (skipping the certificate check) is only for
testing. FitTap uses it only in the Wokwi test mode (`TEST_SKIP_CERT_CHECK`).

Exercise: make your ESP32 fetch any HTTPS page and print the status code.

## Stage 7: read the FitTap firmware (2 evenings)

Open `firmware/gym_scanner/gym_scanner.ino` and find each piece you learned:

| You learned | In the FitTap firmware |
|---|---|
| Stage 2: pins, `loop()` | `setup()`, `loop()`, `signal()` (LEDs + buzzer on GPIO 25/26/27) |
| Stage 4: OLED | `showText()`, `showIdle()` |
| Stage 5: PN532 | `readCard()` |
| Stage 6: Wi-Fi + HTTPS | `startWifi()`, `keepWifiAlive()`, `postJson()` with `setCACert(CA_ROOTS)` |
| The server's answer | `checkOnline()`, `sendHeartbeat()`, `handleResult()` |

Then follow `firmware/README.md` to flash it, and Part B of
[remaining-tasks.md](remaining-tasks.md) to test it.

## Stage 8: make it a real device

- Move from breadboard to a soldered perfboard (Stage 1 soldering skills).
- Use a 5 V USB phone charger for power; the ESP32 board makes its own 3.3 V.
- Use a plastic enclosure. Metal in front of the PN532 antenna blocks the cards.
- Keep the USB port reachable so you can update the firmware later.

---

## When something goes wrong

| What you see | Usually means | Try |
|---|---|---|
| No COM port in Arduino IDE | USB driver missing, or a charge-only cable | Install CP210x/CH340 driver; use a data USB cable |
| `Failed to connect to ESP32` when uploading | Board not in upload mode | Hold the **BOOT** button while uploading starts |
| `PN532 not found` | Mode switches not on SPI, or a wire wrong | Check the switches; check SCK/MISO/MOSI/SS with continuity beep |
| OLED stays black | Wrong address or SDA/SCL swapped | Try 0x3C/0x3D; swap 21/22 |
| Same card reads different UIDs | It is a phone, or a 125 kHz card | Use NTAG215 / MIFARE 13.56 MHz cards |
| `HTTPS failed` + `TLS: ...` | Certificate or internet problem | Note the exact `TLS:` line; check Wi-Fi name/password in `secrets.h` |
| `Heartbeat: token refused` | Token wrong, rotated or revoked | Copy the current token from Admin > Scanners into `secrets.h` |

---

## Studies and papers (for your thesis "related literature")

- **Systematic literature review:** [IoT Based Smart Attendance System Using RFID: A Systematic Literature Review](https://arxiv.org/pdf/2308.02591) (arXiv 2308.02591). It surveys many RFID attendance builds, most using ESP-family controllers. The best single starting point.
- **ESP32 + RFID + cloud records:** an RC522 reader with an ESP32 sending attendance to Google Sheets, with an RFID vs NFC comparison. [FUDMA Journal of Engineering and Technology](https://fjet.fudutsinma.edu.ng/index.php/fjet/article/download/145/135/270).
- **RFID registration and identity checking:** [Journal of Engineering Science and Technology, Vol. 18 Issue 1 (Feb 2023), Taylor's University](https://jestec.taylors.edu.my/Vol%2018%20Issue%201%20February%20%202023/18_1_18.pdf). It focuses on confirming the person checking in is the card owner, which FitTap handles with the member photo on manual check-in.
- **Simulation-tested RFID check-in:** [AIoT based Smart Education System](https://arxiv.org/pdf/2510.26999) (arXiv 2510.26999). It tested simulated RFID events and Wi-Fi check-in in Wokwi, the same approach you used.
- **ESP8266 RFID attendance:** [RFID Attendance Management System using ESP8266 (IRJET)](https://issuu.com/irjet/docs/rfid_attendance_management_system_using_esp8266).
- **Project write-up:** [RFID Attendance IoT System (Electronics For You)](https://www.electronicsforu.com/electronics-projects/super-innovative-projects/rfid-attendance-iot-system).

Find more on [Google Scholar](https://scholar.google.com) or IEEE Xplore
with searches like `RFID attendance ESP32`, `NFC access control IoT`,
`gym membership management system`, `IoT attendance cloud database`.

How FitTap differs from most of these papers (useful for your
"significance" section):
- The server, not the device, decides who may enter. The scanner keeps no
  member list, and a stolen scanner is shut out by revoking its token.
- Scanner tokens are stored on the server only as hashes, and the scanner
  checks the server's HTTPS certificate against a short list of trusted root
  certificates (`ca_roots.h`).
- Multi-gym (one platform, many gyms) with row-level security.
- Data Privacy Act features: consent, automatic anonymizing, photo deletion.

---

## Words you will see

- **ESP32**: a cheap microcontroller (tiny computer) with Wi-Fi built in.
- **GPIO**: a pin you can switch on/off or read from code.
- **SPI / I2C**: two ways chips talk over a few wires. The PN532 uses SPI, the OLED uses I2C.
- **UID**: the factory ID number inside an NFC card.
- **NFC / RFID (13.56 MHz)**: short-range radio used by tap cards.
- **Serial Monitor**: the Arduino IDE window where the ESP32 prints messages.
- **Firmware**: the program running on the ESP32.
- **HTTPS / TLS**: encrypted web traffic. The **root certificate** proves the server is really Supabase.
- **Token**: the scanner's password for the FitTap server.
- **Heartbeat**: a "still here" message the scanner sends every 2 minutes.
