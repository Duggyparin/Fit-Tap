# FitTap scanner: hardware on your phone

For shopping and building. Made from HANDOVER.md section D4 and
FitTap-Parts-Where-To-Buy.md. The pins come from the firmware code
(1.4.0 and 1.5.0).

- Prices are **estimates**, not checked. Call or message the store first.
- Quantities are for **1 scanner + 1 spare + a few extras**.
- **Shopee** = order online. **Local** = try a store in Cagayan de Oro.
  **Either** = both are fine.

## Shopping checklist

### Order on Shopee

- [ ] **ESP32 DevKit V1, 30-pin (ESP32-WROOM-32)**  
  Qty: 3  
  Price: ₱250-400 each (estimate)  
  Where: Shopee  
  Notes: the classic ESP32, not S2, S3 or C3. Check its USB plug.

- [ ] **PN532 NFC module V3 (red)**  
  Qty: 2  
  Price: ₱250-450 each (estimate)  
  Where: Shopee  
  Notes: not an RC522.

- [ ] **OLED 0.96", SSD1306, I2C, 4 pins**  
  Qty: 2  
  Price: ₱150-250 each (estimate)  
  Where: Either  
  Notes: 4 pins, not 7. Some boards swap GND and VCC: read the printed names before wiring.

- [ ] **WS2812 LED ring, 24 LEDs, 5 V**  
  Qty: 2  
  Price: ₱150-300 each (estimate)  
  Where: Shopee  
  Notes: for later. Measure its outer size.

- [ ] **Level shifter 74AHCT125**  
  Qty: 2  
  Price: ₱30-80 each (estimate)  
  Where: Shopee  
  Notes: for the ring's data wire.

- [ ] **Active buzzer module, 3 pins, "high level trigger"**  
  Qty: 2  
  Price: ₱30-60 each (estimate)  
  Where: Either  
  Notes: the firmware turns it on with HIGH. A "low level trigger" module beeps all the time.

- [ ] **Panel-mount USB-C socket**  
  Qty: 2  
  Price: ₱50-150 each (estimate)  
  Where: Shopee  
  Notes: with 5.1 kΩ CC resistors.

- [ ] **NFC cards NTAG215, 13.56 MHz**  
  Qty: 10-20  
  Price: ₱15-35 each (estimate)  
  Where: Shopee  
  Notes: not 125 kHz cards.

- [ ] **M2 and M3 standoff kit (screws, nuts)**  
  Qty: 1 kit  
  Price: ₱150-350 (estimate)  
  Where: Either  
  Notes: plastic ones near the antenna.

### Try a local store first

- [ ] **LED 5 mm, green**  
  Qty: 5  
  Price: ₱2-5 each (estimate)  
  Where: Local

- [ ] **LED 5 mm, red**  
  Qty: 5  
  Price: ₱2-5 each (estimate)  
  Where: Local

- [ ] **Resistor 220 Ω**  
  Qty: 10  
  Price: ₱1-3 each (estimate)  
  Where: Local  
  Notes: one for each LED.

- [ ] **Resistor 330 to 470 Ω**  
  Qty: 5  
  Price: ₱1-3 each (estimate)  
  Where: Local  
  Notes: for the ring's data wire.

- [ ] **Capacitor 1000 µF, 10 V or more**  
  Qty: 3  
  Price: ₱10-25 each (estimate)  
  Where: Local

- [ ] **Push button, momentary, panel-mount**  
  Qty: 2  
  Price: ₱20-60 each (estimate)  
  Where: Either  
  Notes: the setup button.

- [ ] **5 V 2 A adapter with a USB-C cable**  
  Qty: 2  
  Price: ₱150-350 each (estimate)  
  Where: Either

- [ ] **USB data cable for the ESP32**  
  Qty: 1  
  Price: ₱80-200 (estimate)  
  Where: Local  
  Notes: same plug as your ESP32. Not charge-only.

- [ ] **Breadboard, half size or larger**  
  Qty: 2  
  Price: ₱60-150 each (estimate)  
  Where: Either  
  Notes: two side by side; the ESP32 is too wide for one.

- [ ] **Jumper wires, male-male**  
  Qty: 1 set  
  Price: ₱60-120 (estimate)  
  Where: Either

- [ ] **Jumper wires, male-female**  
  Qty: 1 set  
  Price: ₱60-120 (estimate)  
  Where: Either

- [ ] **Jumper wires, female-female**  
  Qty: 1 set  
  Price: ₱60-120 (estimate)  
  Where: Either

- [ ] **Perfboard, about 5 × 7 cm**  
  Qty: 3  
  Price: ₱20-50 each (estimate)  
  Where: Either

- [ ] **Pin headers (strip)**  
  Qty: 2 strips  
  Price: ₱15-40 each (estimate)  
  Where: Either

- [ ] **Female header socket, 15 pins**  
  Qty: 4 (2 per board)  
  Price: ₱15-40 each (estimate, unverified)  
  Where: Either  
  Notes: the ESP32 plugs into them, so it can be taken out.

- [ ] **2-pin screw terminal (5 mm)**  
  Qty: 2  
  Price: ₱5-20 each (estimate, unverified)  
  Where: Either  
  Notes: power input on the perfboard.

- [ ] **Wire: thin for signals, 22 AWG for 5 V and GND**  
  Qty: 1 set  
  Price: ₱100-250 (estimate)  
  Where: Local  
  Notes: red = 5 V, black = GND.

- [ ] **Heat-shrink tube set**  
  Qty: 1 set  
  Price: ₱60-150 (estimate)  
  Where: Either

- [ ] **Rubber feet or bumpers**  
  Qty: 1 pack  
  Price: ₱30-80 (estimate)  
  Where: Local

- [ ] **ABS project box, about 150 × 90 × 50 mm**  
  Qty: 1  
  Price: ₱80-250 (estimate)  
  Where: Either  
  Notes: a 100 × 60 × 25 mm box is too low.

- [ ] **Cable clips, mounting tape or wall screws**  
  Qty: 1 set  
  Price: ₱50-150 (estimate)  
  Where: Local

### Estimated total

- Shopee parts: about ₱2,500 to ₱4,700
- Local parts: about ₱1,200 to ₱2,800
- **All parts: about ₱3,700 to ₱7,500** (estimate)
- Tools (next section): about ₱1,200 to ₱3,500 more

## Shopee search names

Copy one line at a time.

```
ESP32 DevKit V1 30 pin CP2102
PN532 NFC module V3
0.96 OLED SSD1306 I2C 4 pin
WS2812 24 LED ring
74AHCT125
active buzzer module 3 pin high level trigger
female header 15 pin 2.54
2 pin screw terminal 5mm
ABS project box 150x90x50
USB-C panel mount female 5.1k
NTAG215 cards 13.56MHz
M2 M3 nylon standoff kit
```

Before you pay, check:

- The ESP32 says **ESP32-WROOM-32** and **30 pin**.
- The cards say **13.56 MHz** and **NTAG215**.
- The OLED has **4 pins**. Read the order of GND and VCC on the board.
- The buzzer says **high level trigger**.
- The adapter says **5 V 2 A**.
- The seller ships from the Philippines and has a good rating.

## Tools

- [ ] **Soldering iron with stand**: ₱300-900 (estimate), Either
- [ ] **Solder wire, thin (0.8 mm)**: ₱80-200 (estimate), Either
- [ ] **Multimeter**: ₱300-900 (estimate), Either. Important: it must have the "beep" test.
- [ ] **Flush cutter**: ₱80-250 (estimate), Either
- [ ] **Wire stripper**: ₱100-300 (estimate), Either
- [ ] **Small screwdriver set**: ₱100-300 (estimate), Local
- [ ] **Safety glasses**: ₱50-150 (estimate), Local
- [ ] **Hot glue gun and sticks**: ₱100-250 (estimate), Local
- [ ] **Desoldering pump**: ₱80-200 (estimate), Either

## Wiring

"Part pin -> ESP32 pin". From the firmware code, unless it says **check**.

### PN532 NFC reader (SPI)

First set its 2 small switches to **SPI**.

- VCC -> 3V3 (**never 5 V**)
- GND -> GND
- SCK -> GPIO 18
- MISO -> GPIO 19
- MOSI -> GPIO 23
- SS -> GPIO 5

### OLED screen (I2C, address 0x3C)

- VCC -> 3V3
- GND -> GND
- SDA -> GPIO 21 (the ESP32's standard I2C pin)
- SCL -> GPIO 22 (the ESP32's standard I2C pin)

### LEDs (now: 2 LEDs)

- Green LED long leg -> 220 Ω resistor -> GPIO 25
- Red LED long leg -> 220 Ω resistor -> GPIO 26
- Both short legs -> GND

### LED ring (later, no code yet)

- Ring 5V -> 5 V supply (**not** the 3V3 pin)
- Ring GND -> GND
- Ring DIN -> resistor -> level shifter -> GPIO 25: **check** (a proposal, not in any code yet)
- Capacitor 1000 µF across the ring's 5 V and GND: long leg (+) to 5 V

### Buzzer module

- Signal -> GPIO 27
- VCC -> 3V3
- GND -> GND

### Setup button (firmware 1.5.0 only)

- One leg -> GPIO 4
- Other leg -> GND
- No resistor needed: the code uses the internal pull-up.

### Power

- While testing: power comes from the PC's USB cable.
- In the box: 5 V adapter -> ESP32 **VIN / 5V** pin, and a separate wire pair to the ring's 5 V.
- Connect **all GND** together.
- Never connect the PC's USB **and** the 5 V adapter at the same time.

## Building steps

### A. Breadboard test

1. Unplug the USB cable.
2. Put two breadboards side by side and put the ESP32 across them (it is too wide for one).
3. Connect the green LED with its resistor (GPIO 25).
4. Plug in the USB cable.
5. Upload a "blink" test and check that the LED blinks.
6. Unplug the USB cable.
7. Connect the red LED with its resistor (GPIO 26).
8. Connect the OLED (4 wires).
9. Plug in and check that the screen turns on.
10. Unplug the USB cable.
11. Set the PN532 switches to SPI.
12. Connect the PN532 (6 wires).
13. Connect the buzzer (3 wires).
14. Plug in and upload firmware **1.4.0**.
15. Tap a card and check: screen, LED and beep.
16. Do Part B of the hardware test guide.
17. Unplug, then add the setup button (GPIO 4 and GND).
18. Upload **1.5.0** and do Parts C, D and E of the test guide.

### B. Solder on perfboard

1. Draw on paper where each part goes.
2. Solder two female 15-pin sockets for the ESP32, so it can be removed, and the 2-pin screw terminal for power.
3. Solder pin headers for the PN532 and the OLED.
4. Solder one wire at a time, following the wiring list.
5. Use red wire for 5 V and black wire for GND.
6. Put heat-shrink on every bare joint.
7. With the power **off**, check each connection with the multimeter's beep.
8. Check that 3V3 and GND do **not** beep together.
9. Put the parts in their headers.
10. Plug in and test again: tap a card.

### C. Put it in the case

1. Measure the real parts before drilling.
2. Mark where the screen, the USB-C socket and the button go.
3. Cut or drill the holes.
4. Fix the PN532 right under the lid, with plastic standoffs.
5. Fix the perfboard with standoffs.
6. Mount the USB-C socket and the button.
7. Tie the wires with clips or a dab of hot glue.
8. Close the lid.
9. Tap a card through the closed lid and check that it reads.
10. Add the rubber feet.
11. Run the durability checks in HANDOVER.md, D4.
12. Build the spare the same way.

## Safety and common mistakes

- **Unplug before you change any wire.** Every time.
- **PN532 and OLED take 3.3 V (3V3), never 5 V.** 5 V can break them.
- **The LED ring takes 5 V**, from the adapter, not from the 3V3 pin.
- **Capacitor direction matters.** The long leg (+) goes to 5 V. The stripe (−) goes to GND. Backwards, it can pop.
- **LED direction matters.** The long leg goes toward the GPIO pin.
- **Set the PN532 switches to SPI** before you connect it, or it will not be found.
- **Connect all GND together.**
- **Never use the PC's USB and the 5 V adapter at the same time.**
- **A charge-only USB cable cannot upload.** If the PC does not see the board, try another cable.
- **Use 13.56 MHz NTAG215 cards.** 125 kHz cards will not read.
- **Soldering iron:** always back in its stand. Wear safety glasses. Work with air flow.
- **Never put Wi-Fi passwords or tokens on paper or photos** of the board.
