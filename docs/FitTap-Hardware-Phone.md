# FitTap scanner: hardware on your phone

For shopping and building. Made from FitTap-Parts-Where-To-Buy.md. The pins
come from the firmware code (1.4.0 and 1.5.0); they did not change.

**The main build (2026-12-23): a 30-pin ESP32 expansion board.** The ESP32
plugs into the expansion board, and every part goes onto the board's pins
with female-female wires. No breadboard. The only soldering: the PN532's
pins, and the wires of the button and the buzzer. A soldered perfboard
version stays an option for later (FitTap-Complete.md 9.3).

- Prices are **estimates**, not checked. Call or message the store first.
- Quantities are for **1 scanner + 1 spare + a few extras**.
- **Shopee** = order online. **Local** = try a store in Cagayan de Oro.
  **Either** = both are fine.

## Shopping checklist

### Order on Shopee

- [ ] **ESP32 DevKit V1, 30-pin, ESP32-WROOM-32, USB-C**  
  Qty: 3  
  Price: ₱250-450 each (estimate)  
  Notes: the classic ESP32, not S2, S3 or C3. Must be **30-pin**.

- [ ] **ESP32 expansion board, 30-pin, G V S pins, 3.3 V / 5 V jumper**  
  Qty: 2  
  Price: ₱150-300 each (estimate, unverified)  
  Notes: must be for the **30-pin** ESP32.

- [ ] **PN532 NFC module V3 (red)**  
  Qty: 2  
  Price: ₱250-450 each (estimate)  
  Notes: not an RC522. You solder its pins on yourself.

- [ ] **OLED 0.96", SSD1306, 128x64, I2C, 4 pins**  
  Qty: 2  
  Price: ₱150-250 each (estimate)  
  Notes: 4 pins, not 7. Some boards swap GND and VCC: read the printed names.

- [ ] **NFC cards NTAG215, 13.56 MHz**  
  Qty: 10-20  
  Price: ₱15-35 each (estimate)  
  Notes: not 125 kHz cards.

### Try a local store first

- [ ] **Buzzer SFM-20B** (2 wires, continuous tone)  
  Qty: 2 · ₱30-80 each (estimate, unverified) · Either

- [ ] **Push button PBS-33B, 12 mm**  
  Qty: 2 · ₱15-40 each (estimate, unverified) · Local

- [ ] **LED 5 mm green** (5) and **red** (5) · ₱2-5 each · Local

- [ ] **Resistor 220 Ω** · 10 · ₱1-3 each · Local

- [ ] **Jumper wires, female-female, 20 cm** · 1 pack of 40 · ₱60-150 · Either

- [ ] **5 V 2 A adapter with a USB-C data cable** · 2 · ₱150-350 each · Either  
  Notes: the same cable uploads from the PC, so not charge-only.

- [ ] **Plastic project box, about 158 × 90 × 60 mm** · 2 · ₱120-300 each (estimate) · Either

- [ ] **Heat-shrink tube set** · 1 · ₱60-150 · Either

- [ ] **M3 screws, plastic standoffs, double-sided foam tape** · 1 set · ₱100-250 · Either

- [ ] **Cable clips, mounting tape or wall screws** · 1 set · ₱50-150 · Local

### Estimated total

- Shopee parts: about ₱1,900 to ₱3,700
- Local parts: about ₱900 to ₱2,300
- **All parts: about ₱2,800 to ₱6,000** (estimate)
- Tools (next section): about ₱1,200 to ₱3,500 more

## Shopee search names

Copy one line at a time.

```
ESP32 DevKit V1 30 pin Type-C
ESP32 30 pin expansion board GVS
PN532 NFC module V3
0.96 OLED SSD1306 128x64 I2C 4 pin
SFM-20B buzzer
PBS-33B push button 12mm
female to female jumper wire 20cm 40pcs
ABS project box 158x90x60
NTAG215 cards 13.56MHz
```

Before you pay, check:

- The ESP32 says **ESP32-WROOM-32**, **30 pin** and **Type-C**.
- The expansion board says **30 pin** and has **G V S** rows and a **3.3V / 5V** jumper.
- The cards say **13.56 MHz** and **NTAG215**.
- The OLED has **4 pins**. Read the order of GND and VCC on the board.
- The adapter says **5 V 2 A**.
- The seller ships from the Philippines and has a good rating.

## Tools

- [ ] **Soldering iron with stand**: ₱300-900 (estimate)
- [ ] **Solder wire, thin (0.8 mm)**: ₱80-200 (estimate)
- [ ] **Multimeter**: ₱300-900 (estimate). Important: "beep" test and DC volts.
- [ ] **Flush cutter**: ₱80-250 (estimate)
- [ ] **Wire stripper**: ₱100-300 (estimate)
- [ ] **Small screwdriver set**: ₱100-300 (estimate)
- [ ] **Drill with 5 mm and 12 mm bits** (or a step bit): borrow
- [ ] **Safety glasses**: ₱50-150 (estimate)
- [ ] **Hot glue gun and sticks**: ₱100-250 (estimate)
- [ ] **Desoldering pump**: ₱80-200 (estimate)

## How the expansion board works

- The ESP32 plugs into the two long sockets in the middle. **Match the
  printed names**: the ESP32's `3V3` pin must sit on the board's `3V3`, and
  `VIN` on `VIN`. Turned the wrong way round, it can break.
- Next to the sockets, every GPIO has a row of three pins, marked with its
  number (for example `27`, or `D27` / `IO27`):
  - **S** = signal (the GPIO itself)
  - **V** = power
  - **G** = ground
- **The jumper chooses the voltage on all the V pins. Set it to 3.3 V, never
  5 V.** The reader and the screen take only 3.3 V. Check with the
  multimeter (DC volts) between a V and a G pin: about 3.3.
- All V pins are joined, and all G pins are joined. So "V" or "G" can be the
  pin next to the part's signal pin, whatever its number.

## Wiring

"Part pin -> expansion board pin". The GPIO numbers are the same as in the
firmware. Signal goes to **S** of that number, power to **V**, ground to
**G**.

### PN532 NFC reader (SPI)

First **solder its pins** (the 8-pin row: SCK, MISO, MOSI, SS, VCC, GND,
IRQ, RSTO; IRQ and RSTO stay unused). Then set its 2 small switches to
**SPI** (the board has a small printed table; for SPI it is usually
switch 1 OFF, switch 2 ON).

- SCK -> S of 18
- MISO -> S of 19
- MOSI -> S of 23
- SS -> S of 5
- VCC -> V (for example V of 5) (**3.3 V jumper**)
- GND -> G (for example G of 5)

### OLED screen (I2C, address 0x3C)

- SDA -> S of 21
- SCL -> S of 22
- VCC -> V of 21
- GND -> G of 21

### LEDs

Each LED uses 3 female-female wires, with the resistor between two of them
(push the resistor's legs into the wire ends):

- Green: S of 25 -> wire -> 220 Ω resistor -> wire -> green LED **long** leg.
  Green LED **short** leg -> wire -> G of 25.
- Red: S of 26 -> wire -> 220 Ω resistor -> wire -> red LED **long** leg.
  Red LED **short** leg -> wire -> G of 26.
- Wrap each resistor and bare leg in heat-shrink or tape, so nothing touches.

### Buzzer SFM-20B

- **Red -> S of 27**
- **Black -> G of 27**
- The buzzer sounds while GPIO 27 is HIGH. That is what the firmware
  already does, so the code does not change.
- Its wires are bare: cut one female-female wire in half, solder each half
  to a buzzer wire, and cover the joints with heat-shrink.
- It is quieter at 3.3 V than at 12 V. That is fine for a desk; check that
  it is loud enough at the door (unverified).

### Setup button PBS-33B (firmware 1.5.0)

- One lug -> S of 4
- Other lug -> G of 4
- No resistor: the code uses the internal pull-up.
- Solder half a female-female wire to each lug, with heat-shrink.

### Power

- **While testing:** the PC's USB cable in the ESP32's USB-C port.
- **At the gym:** the 5 V 2 A adapter with a USB-C cable, in the same
  ESP32 USB-C port.
- **Leave the expansion board's own power socket empty.** Never plug in two
  power sources at the same time.

### LED ring (later, no code yet)

- Needs new firmware code and 5 V. A proposal only: FitTap-Complete.md 9.6.

## Building steps

### A. First test on the desk

1. Unplug everything. Set the expansion board's jumper to **3.3 V**.
2. Plug the ESP32 into the expansion board (`3V3` on `3V3`).
3. Plug the USB cable into the ESP32 and the PC. Measure a V and a G pin:
   about 3.3 V. Unplug.
4. Connect the green LED with its resistor (S and G of 25).
5. Plug in, upload a "blink" test (GPIO 25), check that the LED blinks.
   Unplug.
6. Connect the red LED (26), the OLED (4 wires) and the buzzer (27).
7. Solder the PN532's pins, set its switches to SPI, connect it (6 wires).
8. Plug in and upload firmware **1.4.0**. Tap a card: screen, LED and beep.
9. Do Part B of the hardware test guide.
10. Unplug, connect the setup button (S and G of 4).
11. Upload **1.5.0** and do Parts C, D and E of the test guide.

### B. Put it in the box (158 × 90 × 60 mm)

1. Measure the real parts before drilling.
2. Lid: the PN532 goes right under the lid (cards are read through it); a
   window for the screen; two 5 mm holes for the LEDs; a 12 mm hole for the
   button.
3. Side: a hole for the USB-C cable, and a few small holes near the buzzer
   for the sound.
4. Fix the expansion board with standoffs or foam tape. Keep the ESP32's
   antenna end (the end without the USB port) away from metal.
5. Fix the PN532 under the lid with plastic standoffs or foam tape.
6. Push the LEDs and the button through their holes; a dab of hot glue holds
   the LEDs.
7. Check every wire is still on its pin (same list as above).
8. Close the lid, plug in, and tap a card through the closed lid.
9. Build the spare the same way.

## Safety and common mistakes

- **Unplug before you change any wire.** Every time.
- **The jumper must be on 3.3 V.** On 5 V, the reader and the screen can break.
- **Match `3V3` to `3V3`** when you plug the ESP32 into the expansion board.
- **LED direction matters.** The long leg goes toward S (through the resistor).
- **Set the PN532 switches to SPI** before you connect it, or it will not be found.
- **Never plug in two power sources.** Only the ESP32's USB-C.
- **A charge-only USB cable cannot upload.** If the PC does not see the board, try another cable.
- **Use 13.56 MHz NTAG215 cards.** 125 kHz cards will not read.
- **Soldering iron:** always back in its stand. Wear safety glasses. Work with air flow.
- **Never put Wi-Fi passwords or tokens on paper or photos** of the board.
