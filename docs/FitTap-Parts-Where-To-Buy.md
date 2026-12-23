# Where to buy the scanner parts

The parts for **one scanner, one spare and a few extras**. The main build
(changed 2026-12-23) uses a **30-pin ESP32 expansion board**: every part
plugs onto its pins with female-female wires, so there is no breadboard and
almost no soldering. The perfboard version stays an option for later
(Group 4). Wiring and building steps: [FitTap-Hardware-Phone.md](FitTap-Hardware-Phone.md)
and [FitTap-Complete.md](FitTap-Complete.md) section 9.

**Read this first**

- **Prices are estimates, not checked.** They are rough Shopee/Lazada ranges
  in pesos for 2026. Real prices change often.
- **Stock is not checked.** Nobody called the stores. Every row says
  "confirm by calling": call or message the store before you go.
- Tick the **Confirmed?** column when you know the price and that it is in
  stock.
- "Local store" means electronics parts stores, hardware stores or school
  supply stores in Cagayan de Oro.

## Group 1: order on Shopee or Lazada

These are hard to find in local stores. Order them first: shipping can take
3 to 10 days.

| Part | Qty | Est. price | Where to buy | Notes | Confirmed? |
|---|---|---|---|---|---|
| ESP32 DevKit V1, **30-pin**, ESP32-WROOM-32, **USB-C** | 3 | ₱250-450 each | Shopee/Lazada only (likely). Confirm by calling | The classic ESP32, **not** S2, S3 or C3. Must be the **30-pin** kind, to fit the expansion board | |
| **ESP32 expansion board, 30-pin**, with **G, V, S** pins and a 3.3 V / 5 V jumper | 2 | ₱150-300 each (unverified) | Shopee/Lazada only (likely). Confirm by calling | The ESP32 plugs into it. Every GPIO has three pins: **G** (ground), **V** (power), **S** (signal). It must be for **30 pins**, not 38 | |
| PN532 NFC module **V3** (red board) | 2 | ₱250-450 each | Shopee/Lazada only (likely). Confirm by calling | **Not** an RC522. Its pins come loose: you solder them on. Set its 2 small switches to SPI | |
| OLED 0.96", SSD1306, **128x64, I2C, 4 pins** | 2 | ₱150-250 each | Either. Confirm by calling | 4 pins (VCC, GND, SCL, SDA), not 7. **Some boards swap GND and VCC: read the printed names before wiring** | |
| NFC cards **NTAG215**, 13.56 MHz | 10-20 | ₱15-35 each | Shopee/Lazada only (likely). Confirm by calling | **Not** 125 kHz cards. Blank white cards are fine | |

Estimated total for this group: about **₱1,900 to ₱3,700**.

## Group 2: try a local store first

| Part | Qty | Est. price | Where to buy | Notes | Confirmed? |
|---|---|---|---|---|---|
| Buzzer **SFM-20B** (2 wires, continuous tone) | 2 | ₱30-80 each (unverified) | Either. Confirm by calling | Red wire = +, black = −. It sounds while its signal is HIGH, which is what the firmware does | |
| Push button **PBS-33B**, 12 mm, momentary | 2 | ₱15-40 each (unverified) | Local store likely. Confirm by calling | The setup button. Needs a 12 mm hole in the box | |
| LED 5 mm, green | 5 | ₱2-5 each | Local store likely. Confirm by calling | | |
| LED 5 mm, red | 5 | ₱2-5 each | Local store likely. Confirm by calling | | |
| Resistor 220 Ω | 10 | ₱1-3 each | Local store likely. Confirm by calling | One for each LED | |
| Jumper wires, **female-female**, 20 cm | 1 pack of 40 | ₱60-150 | Either. Confirm by calling | About 20 for one scanner | |
| 5 V **2 A** adapter with a **USB-C data** cable | 2 | ₱150-350 each | Either. Confirm by calling | Powers the scanner at the gym. The cable also uploads from the PC, so it must not be charge-only | |
| Plastic project box, about **158 × 90 × 60 mm** | 2 | ₱120-300 each (unverified) | Either. Confirm by calling | One for the scanner, one for the spare | |
| Heat-shrink tube set | 1 set | ₱60-150 | Either. Confirm by calling | For the buzzer and button wires | |
| M3 screws and plastic standoffs, double-sided foam tape | 1 set | ₱100-250 | Either. Confirm by calling | To hold the boards in the box | |
| Cable clips, mounting tape or wall screws | 1 set | ₱50-150 | Local store likely. Confirm by calling | Hardware store | |

Estimated total for this group: about **₱900 to ₱2,300**.

## Group 3: tools

Buy these once. Borrow them if a classmate or a school lab has them.

| Part | Qty | Est. price | Where to buy | Notes | Confirmed? |
|---|---|---|---|---|---|
| Soldering iron with stand | 1 | ₱300-900 | Either. Confirm by calling | For the PN532's pins, the button and the buzzer wires | |
| Solder wire, thin (0.8 mm) | 1 roll | ₱80-200 | Either. Confirm by calling | | |
| Multimeter | 1 | ₱300-900 | Either. Confirm by calling | **Important.** Needs the "beep" test and a DC volts setting | |
| Flush cutter | 1 | ₱80-250 | Either. Confirm by calling | | |
| Wire stripper | 1 | ₱100-300 | Either. Confirm by calling | | |
| Small screwdriver set | 1 | ₱100-300 | Local store likely. Confirm by calling | | |
| Drill with 5 mm and 12 mm bits (or a step bit) | 1 | borrow | Hardware store | Holes for the LEDs, the button and the cable | |
| Safety glasses | 1 | ₱50-150 | Local store likely. Confirm by calling | | |
| Hot glue gun and sticks | 1 | ₱100-250 | Local store likely. Confirm by calling | School supply store | |
| Desoldering pump | 1 | ₱80-200 | Either. Confirm by calling | Helps with mistakes | |

Estimated total for tools: about **₱1,200 to ₱3,500**.

## Group 4: later options (do not buy for the first scanner)

**Perfboard version** (a soldered board instead of the expansion board; the
layout is in FitTap-Complete.md 9.3):

| Part | Qty | Est. price | Notes |
|---|---|---|---|
| Perfboard about 5 × 7 cm | 3 | ₱20-50 each | |
| Female header socket, 15 pins | 4 (2 per board) | ₱15-40 each (unverified) | The ESP32 plugs into them |
| 2-pin screw terminal (5 mm pitch) | 2 | ₱5-20 each (unverified) | Power input |
| Pin headers (strip) | 2 strips | ₱15-40 each | |
| Wire: thin for signals, 22 AWG for 5 V and GND | 1 set | ₱100-250 | Red = 5 V, black = GND |
| Panel-mount USB-C socket with 5.1 kΩ CC resistors | 2 | ₱50-150 each | |
| Breadboards (2) and male-male / male-female jumper wires | 1 set | ₱200-400 | Only for testing parts one by one |

**Light ring** (needs new firmware code, owner's decision 2026-12-15):
WS2812 ring 24 LEDs 5 V (₱150-300), level shifter 74AHCT125 (₱30-80),
resistor 330-470 Ω, capacitor 1000 µF 10 V or more.

## Buying tips

- **Check the seller.** Look for a rating of 4.8 or higher, many sold, and
  recent reviews with photos. Read the 1-star reviews.
- **Choose sellers in the Philippines.** Look for "Ships from: Metro Manila"
  or another local place, not "Overseas". Local sellers ship in days, not
  weeks.
- **Compare the photo with the name.** Check the pin count, the color and
  the chip name in the pictures.
- **Buy the ESP32 and the expansion board together**, from the same seller
  if you can, and check that both say **30 pin**.
- **Buy 1 or 2 spares of cheap parts**: LEDs, resistors, buttons, jumper
  wires, cards. Beginners break or lose small parts.
- **Ask the seller** if you are unsure. "Is this expansion board for the
  30-pin ESP32, with a 3.3 V / 5 V jumper?" is a normal question.
- **Keep the receipts** and the product pages, in case a part is wrong.

**Exact names to search**

| Part | Search for |
|---|---|
| ESP32 | `ESP32 DevKit V1 30 pin Type-C` |
| Expansion board | `ESP32 30 pin expansion board GVS` |
| NFC reader | `PN532 NFC module V3` |
| Screen | `0.96 OLED SSD1306 128x64 I2C 4 pin` |
| Buzzer | `SFM-20B buzzer` |
| Button | `PBS-33B push button 12mm` |
| Wires | `female to female jumper wire 20cm 40pcs` |
| Box | `ABS project box 158x90x60` |
| Cards | `NTAG215 cards 13.56MHz` |

**Before you pay, check**

- The ESP32 says **ESP32-WROOM-32**, **30 pin** and **Type-C**.
- The expansion board says **30 pin** and shows **G V S** pin rows and a
  **3.3V / 5V** jumper in the photos.
- The NFC card listing says **13.56 MHz** and **NTAG215**.
- The OLED has **4 pins**. Read the order of GND and VCC on the board.
- The adapter says **5 V 2 A**.
