# Where to buy the scanner parts

The parts for **one scanner, one spare and a few extras**, from
[HANDOVER.md](HANDOVER.md), section D4. Wiring and building steps are there
too.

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
| ESP32 DevKit V1, 30-pin, ESP32-WROOM-32 | 3 | ₱250-400 each | Shopee/Lazada only (likely). Confirm by calling | The classic ESP32, **not** S2, S3 or C3. Check which USB plug it has (Micro-USB or USB-C) | |
| PN532 NFC module V3 (red board) | 2 | ₱250-450 each | Shopee/Lazada only (likely). Confirm by calling | **Not** an RC522. Set its 2 small switches to SPI | |
| OLED 0.96", SSD1306, I2C, 4 pins | 2 | ₱150-250 each | Either. Confirm by calling | 4 pins (VCC, GND, SCL, SDA), not 7. **Some boards swap GND and VCC: read the printed names before wiring** | |
| WS2812 LED ring, 24 LEDs, 5 V | 2 | ₱150-300 each | Shopee/Lazada only (likely). Confirm by calling | For later. Write down its outer size for the case | |
| Level shifter 74AHCT125 | 2 | ₱30-80 each | Shopee/Lazada only (likely). Confirm by calling | For the ring's data wire | |
| Active buzzer module, 3 pins, **"high level trigger"** | 2 | ₱30-60 each | Either. Confirm by calling | "Active" beeps by itself. The firmware turns it on with HIGH, so a "low level trigger" module would beep all the time | |
| Panel-mount USB-C socket | 2 | ₱50-150 each | Shopee/Lazada only (likely). Confirm by calling | Choose one with 5.1 kΩ CC resistors | |
| NFC cards NTAG215, 13.56 MHz | 10-20 | ₱15-35 each | Shopee/Lazada only (likely). Confirm by calling | **Not** 125 kHz cards. Blank white cards are fine | |
| M2 and M3 standoffs, screws and nuts kit | 1 kit | ₱150-350 | Either. Confirm by calling | Plastic ones near the antenna | |

Estimated total for this group: about **₱2,500 to ₱4,700**.

## Group 2: try a local store first

Common parts. A local store saves shipping time, and you can see them before
you buy.

| Part | Qty | Est. price | Where to buy | Notes | Confirmed? |
|---|---|---|---|---|---|
| LED 5 mm, green | 5 | ₱2-5 each | Local store likely. Confirm by calling | For the breadboard tests | |
| LED 5 mm, red | 5 | ₱2-5 each | Local store likely. Confirm by calling | | |
| Resistor 220 Ω | 10 | ₱1-3 each | Local store likely. Confirm by calling | One for each LED | |
| Resistor 330 to 470 Ω | 5 | ₱1-3 each | Local store likely. Confirm by calling | For the ring's data wire | |
| Capacitor 1000 µF, 10 V or more | 3 | ₱10-25 each | Local store likely. Confirm by calling | Mind + and − | |
| Push button, momentary, panel-mount | 2 | ₱20-60 each | Either. Confirm by calling | The setup button | |
| 5 V 2 A adapter with a USB-C cable | 2 | ₱150-350 each | Either. Confirm by calling | 2 A, for the ring | |
| USB **data** cable for the ESP32 | 1 | ₱80-200 | Local store likely. Confirm by calling | Same plug as your ESP32. Not a charge-only cable | |
| Breadboard, half size or larger | **2** | ₱60-150 each | Either. Confirm by calling | Two side by side: the ESP32 is too wide for one (added 2026-12-22) | |
| Jumper wires, male-male | 1 set | ₱60-120 | Either. Confirm by calling | | |
| Jumper wires, male-female | 1 set | ₱60-120 | Either. Confirm by calling | | |
| Jumper wires, **female-female** | 1 set | ₱60-120 | Either. Confirm by calling | Added 2026-12-22 | |
| Perfboard about 5 × 7 cm | 3 | ₱20-50 each | Either. Confirm by calling | For the soldered version | |
| Pin headers (strip) | 2 strips | ₱15-40 each | Either. Confirm by calling | | |
| **Female header socket, 15 pins** | 4 (2 per board) | ₱15-40 each (unverified) | Either. Confirm by calling | The ESP32 plugs into them on the perfboard, so it can be taken out (added 2026-12-22) | |
| **2-pin screw terminal** (5 mm pitch) | 2 | ₱5-20 each (unverified) | Either. Confirm by calling | Power input on the perfboard (added 2026-12-22) | |
| Wire: thin for signals, 22 AWG for 5 V and GND | 1 set | ₱100-250 | Local store likely. Confirm by calling | Several colors. Red = 5 V, black = GND | |
| Heat-shrink tube set | 1 set | ₱60-150 | Either. Confirm by calling | | |
| Rubber feet or bumpers | 1 pack | ₱30-80 | Local store likely. Confirm by calling | | |
| ABS project box, about **150 × 90 × 50 mm** | 1 | ₱80-250 | Either. Confirm by calling | A 100 × 60 × 25 mm box is too low (changed 2026-12-22) | |
| Cable clips, mounting tape or wall screws | 1 set | ₱50-150 | Local store likely. Confirm by calling | Hardware store | |

Estimated total for this group: about **₱1,200 to ₱2,800**.

## Group 3: tools

Buy these once. Borrow them if a classmate or a school lab has them.

| Part | Qty | Est. price | Where to buy | Notes | Confirmed? |
|---|---|---|---|---|---|
| Soldering iron with stand | 1 | ₱300-900 | Either. Confirm by calling | Adjustable temperature is easier | |
| Solder wire, thin (0.8 mm) | 1 roll | ₱80-200 | Either. Confirm by calling | | |
| Multimeter | 1 | ₱300-900 | Either. Confirm by calling | **Important.** Needs the "beep" test | |
| Flush cutter | 1 | ₱80-250 | Either. Confirm by calling | | |
| Wire stripper | 1 | ₱100-300 | Either. Confirm by calling | | |
| Small screwdriver set | 1 | ₱100-300 | Local store likely. Confirm by calling | | |
| Safety glasses | 1 | ₱50-150 | Local store likely. Confirm by calling | | |
| Hot glue gun and sticks | 1 | ₱100-250 | Local store likely. Confirm by calling | School supply store | |
| Desoldering pump | 1 | ₱80-200 | Either. Confirm by calling | Helps with mistakes | |

Estimated total for tools: about **₱1,200 to ₱3,500**.

## Buying tips

- **Check the seller.** Look for a rating of 4.8 or higher, many sold, and
  recent reviews with photos. Read the 1-star reviews.
- **Choose sellers in the Philippines.** Look for "Ships from: Metro Manila"
  or another local place, not "Overseas". Local sellers ship in days, not
  weeks.
- **Compare the photo with the name.** Check the pin count, the color and
  the chip name in the pictures.
- **Buy 1 or 2 spares of cheap parts**: LEDs, resistors, buttons, jumper
  wires, cards. Beginners break or lose small parts.
- **Ask the seller** if you are unsure. "Is this the 30-pin version with
  CP2102?" is a normal question.
- **Keep the receipts** and the product pages, in case a part is wrong.

**Exact names to search**

| Part | Search for |
|---|---|
| ESP32 | `ESP32 DevKit V1 30 pin CP2102` |
| NFC reader | `PN532 NFC module V3` |
| Screen | `0.96 OLED SSD1306 I2C 4 pin` |
| LED ring | `WS2812 24 LED ring` |
| Level shifter | `74AHCT125` |
| Buzzer | `active buzzer module 3 pin high level trigger` |
| ESP32 sockets | `female header 15 pin 2.54` |
| Power terminal | `2 pin screw terminal 5mm` |
| Box | `ABS project box 150x90x50` |
| USB-C socket | `USB-C panel mount female 5.1k` |
| Cards | `NTAG215 cards 13.56MHz` |
| Standoffs | `M2 M3 nylon standoff kit` |

**Before you pay, check**

- The ESP32 says **ESP32-WROOM-32** and **30 pin**.
- The NFC card listing says **13.56 MHz** and **NTAG215**.
- The OLED has **4 pins**. Read the order of GND and VCC on the board.
- The buzzer module says **high level trigger**.
- The adapter says **5 V 2 A**.
