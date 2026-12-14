# FitTap Roadmap: Service Improvements

Source: Ken's "FitTap Service Improvement Tracker" sheet (Nov 26, 2026) plus
decisions made in chat. This file is the agreed plan for improving the service.
AI assistants: treat "Decided" items as fixed. Ask before changing them.

What is left, in order, with checkboxes: [remaining-tasks.md](remaining-tasks.md).
Learning the hardware side from zero: [iot-learning-guide.md](iot-learning-guide.md).

## Who uses FitTap

- Platform admin (Ken): onboards gyms, scanners, card orders, billing.
- Gym owner and staff: everything in the gym website.
- Members: tap a card at the door. NO member logins or member portal (dropped).

## Wave 1: before the first real gym

| # | Improvement | Area | Notes | Status |
|---|---|---|---|---|
| 11 | Treat stock cards as unknown, not disabled | Scanner | Part of the schema upgrade; fixes recent-taps linking | done (schema applied, tested) |
| 22 | Privacy notice at registration | Privacy | Data Privacy Act; shown with the consent checkbox | done (mock), text is a draft |
| 9 | Daily backups and a tested restore | Reliability | Free has no automatic backups: back up by hand with `npx supabase db dump` (see "Backups" in schema-todo.md). Daily backups come with Pro. Free projects also pause after 1 week without activity | done: `scripts/backup.ps1` (database + pictures) and `scripts/restore-test.ps1`; restore tested 2026-12-10, all 57 tables matched. Keep backing up weekly and before migrations |
| 27 | GCash/Maya QR code shown at payment | Payments | See "Payment QR codes" below | done (mock) |
| 3 | Onboarding checklist per gym | Onboarding | Admin area. "Scanner checked in at least once" stays ticked | done (mock) |
| 7 | Health alerts: scanner offline, gym inactive 3+ days, overdue | Reliability | Admin area. Real alerts need the #28 heartbeat | done (mock) |
| 1 | Hybrid pricing: setup fee + monthly subscription + annual prepay | Pricing | Validate prices with gym owners first | done (mock), prices not validated |
| 2 | On-site setup and 1-hour staff training | Onboarding | Not software |  |
| 5 | Support via Messenger with a promised reply time | Support | Not software |  |
| 24 | Owner feedback: quarterly call and a feedback button | Feedback | Feedback button in the website | done (mock), link is a placeholder |
| 28 | Scanner heartbeat | Scanner | The scanner pings the server every 2 minutes to update last_seen_at (offline after 5 minutes). The reply also says whether a link request is pending (used by #12). Schema and firmware step | server side done (schema applied, tested); firmware 1.4.0 heartbeat and check-in tested in the Wokwi simulator (2026-12-10, certificate check skipped there), not yet tested on hardware |
| 30 | Delete picture files that are no longer needed | Privacy | Data Privacy Act. The daily anonymize job left the photo file in storage. Now anonymizing lists the photo for deletion, a daily sweep lists every picture nothing uses (old anonymized photos, replaced QR codes, failed uploads), and the `storage-cleanup` Edge Function deletes them | done (written, tested on a local copy 2026-12-10); live after `db push`, deploying `storage-cleanup` and the Vault URL (go-live.md step 2) |
| 31 | Phone notifications live | Notifications | Already built; needs the VAPID keys, deploying `send-push` and the database webhook (go-live.md step 8) | open (setup only) |
| 36 | "FitTap-Setup" Wi-Fi page on the scanner, plus setup mode | Scanner | Build step (b): the scanner makes its own protected Wi-Fi with a setup page; works on any phone, including iPhone. Start only after #28 works on a real board (step a). See "Scanner Wi-Fi setup" below | built without hardware (2026-12-14): website page + firmware 1.5.0 setup mode written; firmware NOT compiled yet (disk space), not hardware-tested |
| 35 | Add, reorder, remove the scanner's Wi-Fi networks from the website (while online) | Scanner | Build step (c): up to 3 networks, picked up through the heartbeat; passwords write-only, in Vault. See "Scanner Wi-Fi setup" below | built without hardware (2026-12-14): migration (52/52 rules checks, local copy), check-in function (curl-tested locally), Settings > Scanner Wi-Fi, firmware 1.5.0 written. Migration applied, function deployed and website pushed 2026-12-14; firmware not compiled yet |
| 34 | Scanner Wi-Fi setup over Bluetooth from the website | Scanner | Build step (d): Web Bluetooth (Chrome on Android and computers), phone's own pairing prompt with the OLED code. See "Scanner Wi-Fi setup" below | built without hardware (2026-12-14): website Bluetooth flow (simulated scanner on sample data) + firmware NimBLE code written; firmware NOT compiled yet, not hardware-tested |
| 23 (minimal) | Anonymize member | Privacy | Owner only, with confirmation. Removes name, phone, email and photo; the name becomes "Former member #123". Payments, memberships and check-ins are kept | done (mock) |

## Wave 2: once one gym is using it

| # | Improvement | Area | Notes | Status |
|---|---|---|---|---|
| 15 | Freeze membership (injury, travel) | Members | See "Freeze membership" below | done: server side (schema applied, tested); website Freeze/Unfreeze on the member profile (2026-12-10, tested on sample data) |
| 14 | Renewal reminders by SMS | Members | See "Renewal reminders" below | phase 1 done (written, not yet applied): Send reminder on the dashboard's Expiring list and the member profile, recorded so it is not sent twice |
| 23 | Full data export per member and per gym, and per-gym deletion | Privacy | Data Privacy Act. "Anonymize member" is done in Wave 1 | |
| 21 | Monthly summary for the owner (income, check-ins, expiring) | Reports |  |  |
| 12 | Scanner shows "Tap card to link" while a link request waits | Scanner | Uses the #28 heartbeat reply, which says whether a link request is pending | server side done; firmware 1.4.0 shows "Link card / Tap card for <name>" (best effort, up to 2 minutes), not yet tested on hardware |
| 6 | Read-only "View as gym" for support | Support | Admin area | done (mock) |
| 13 | Rotate or revoke a scanner token | Scanner | Admin area | done (mock) |
| 4 | Owner guide in Filipino and Bisaya with short videos | Onboarding | Write after the website is final |  |
| 8 | Spare scanner swap within 24 to 48 hours | Reliability | Keep 1 spare per 5 gyms. Not software |  |
| 32 | Load each screen only when it is opened | Performance | Staff and owners never download the admin area. First download 610 KB -> about 495 KB; most of the rest is React and the Supabase library, which every screen needs | done (2026-12-10) |

## Wave 3: later

| # | Improvement | Area | Notes | Status |
|---|---|---|---|---|
| 10 | Offline mode on the scanner (cached list, queued check-ins) | Reliability | Build guide Step 8 |  |
| 20 | Online payments through a GCash/Maya provider | Payments | Blocked: needs ID and business verification. QR codes (#27) cover payments until then |  |
| 33 | Gyms pay their FitTap subscription in the website | Payments | Like card orders: your GCash/Maya number (Admin > Settings) plus a required receipt picture; you confirm, and the due date moves. Today the admin records these payments by hand. Later: when FitTap scales up |  |
| 29 | Owner "Report scanner lost or stolen" | Scanner | See "Report scanner lost or stolen" below. Rotating and revoking tokens stays admin only (#13) |  |

## Reserved numbers (plans to come)

| # | Improvement | Status |
|---|---|---|
| 37 | Support chat | reserved 2026-12-14; plan to come |
| 38 | Repair tickets | reserved 2026-12-14; plan to come |
| 39 | Email notifications | reserved 2026-12-14; plan to come |

## Ideas (not planned yet)

- 17: Bulk card registration from the supplier's list of chip UIDs, by CSV file upload. (Pasting "UID, number" lines in Register batch is **done (mock)**.) Not a card generator: every chip already has a factory UID. Ask the supplier if they can send the list.
- 18: Photo-printed cards as a premium option.
- 19: Printable payment receipt (not an official BIR receipt).
- 25: Multiple branches per owner.
- 26: Door lock or turnstile control, only after the scanner is proven reliable.

## Dropped

- 16: Member portal and member logins. Too much work for little benefit; members ask the front desk or see days left on the scanner screen.

## Details for decided features

### Payment QR codes (#27)
- In Settings, the owner uploads a picture of their GCash and/or Maya QR code.
- On Register member, Renew and Walk-in, choosing GCash or Maya shows that QR code large on screen with the amount to pay. Never on the admin payment form.
- The member scans it with their phone and pays. The money goes straight to the gym owner's own account; FitTap never handles money.
- Staff confirm the payment on the owner's phone and type the reference number (required for GCash/Maya, as now).
- Only the owner can change the QR code, and every change is written to the gym's activity log, a gym-level audit log for owner and staff actions (a swapped QR code is a fraud risk).
- Phase 1 works with mock data (image kept in memory). Real storage comes with Supabase (private storage bucket).

### Privacy notice and retention (#22, #23)
- Data requests go to the gym (owner name and contact from Settings), with FitTap support as backup: support@fittap.example (placeholder).
- Personal details are kept until 1 year after the membership ends, then anonymized automatically.
- The notice text is in one file (`src/lib/privacy.ts`) with a version number, marked "DRAFT - to be reviewed". Each member's accepted version is saved.

### Feedback (#24)
- "Send feedback" opens FEEDBACK_URL (`src/lib/config.ts`, a placeholder for the Messenger page); if empty, it emails the support address. An in-app form comes later.

### Pricing (#1)
- A one-time setup fee, plus a monthly subscription or annual prepay with a discount. Default amounts are placeholders until validated with gym owners.

### Freeze membership (#15, Wave 2)
- Owner or staff can freeze and unfreeze, with a reason (quick choices: Injury, Travel, Illness, Work schedule, or typed). The reason shows on the member profile but stays out of the activity log.
- Only a membership covering today can be frozen.
- Entry is denied only if the membership covering today is frozen.
- On unfreeze, end_date moves forward by the number of days frozen.

### Renewal reminders (#14)
- Phase 1 (free, no provider): each member on the "Expiring soon" list gets a "Send reminder" button. On a phone it opens the Messages app (sms: link) with the member's number and a ready-made text, for example: "Hi Juan, your Iron Republic Gym membership ends on Dec 3. Renew at the front desk. Salamat!" The owner taps Send and it uses their own load.
- Record that a reminder was sent (date and who), so staff don't send it twice.
- "Send reminder" appears on the Members "Expiring" filter, the member profile and the Dashboard, not only Reports.
- Phase 2 (later): automatic SMS through a provider, once registered; the cost goes into the subscription price.

### Scanner Wi-Fi setup (#34, #35, #36): DECIDED PLAN, not built (2026-12-14)

(The brief that asked for this called them #29, #30, #31; those numbers were
already used, so they are #34 Bluetooth setup, #35 networks from the website,
#36 FitTap-Setup page.) Must also work when the gym's only internet is a
phone hotspot (Android or iPhone). Online-only stays: no offline check-ins
here.

**Build order (Wave 1), each step only after the one before works:**
(a) firmware 1.4.0 tested on a real board (#28); (b) setup mode + #36
FitTap-Setup page; (c) #35 networks from the website; (d) #34 Bluetooth.
The decisions are listed in part 8.

#### 1. How it works for the owner

**Setup mode** (used by #34 and #36). The scanner enters it when:
- it has no saved network, or
- it cannot join any saved network for 2 minutes after starting, or
- the setup button (outside button on GPIO 4) is held 5 seconds.

The OLED then shows "Wi-Fi setup", a 6-digit code and the name
`FitTap-Setup-XXXX` (XXXX = end of the scanner's chip ID). Setup mode ends
after a network is saved, or after 5 minutes, and then restarts into normal
mode. While waiting, the scanner checks every 30 seconds whether a saved
network is back (for example the owner turned the hotspot on again). If one
is, it leaves setup mode early.

- **Android (Chrome), or a computer with Chrome/Edge: #34 Bluetooth**
  1. Website > Scanners > **Set up scanner Wi-Fi** > **Connect by Bluetooth**.
     Chrome shows nearby `FitTap-XXXX` scanners; pick the one whose code is on the OLED.
  2. The phone's own Bluetooth pairing prompt asks for the 6-digit code from
     the OLED (passkey pairing: the link is encrypted). A wrong code is
     refused. Only if a browser cannot pair does the website show its own
     code box, and then the scanner accepts no Wi-Fi password unless the
     link is encrypted (a password is never sent over an unencrypted link).
  3. The website shows the networks the scanner can see, strongest first,
     with a "2.4 GHz only" note; pick one (or type a hidden name) and type the password.
  4. The scanner tries the network right away and answers "Connected" or
     "Wrong password / not found" (nothing is saved on failure).
     On success it saves, restarts, and shows Online on the website within about 1 minute.
- **iPhone (any browser), Safari, Firefox: #36 FitTap-Setup page**
  The website detects that Bluetooth is not available and shows these steps
  instead:
  1. Phone Settings > Wi-Fi > join `FitTap-Setup-XXXX`. The password is the
     8-digit code on the OLED (WPA2; a new code every time setup mode starts).
  2. The setup page opens by itself (captive portal; if not, open
     `http://192.168.4.1`). It shows the same network list, password box and
     "Connected / Wrong password" check as #34.
  3. The owner rejoins their normal Wi-Fi or hotspot.
  - Hotspot on the same iPhone: the iPhone cannot share its hotspot while
    joined to FitTap-Setup, so the order is: (a) Personal Hotspot ON with
    Maximize Compatibility, note its name and password; (b) join
    FitTap-Setup and enter them; (c) back in Wi-Fi settings, leave
    FitTap-Setup. The scanner joins the hotspot within about 1 minute.
- **Any phone, scanner already online: #35 networks from the website**
  1. Settings > **Scanner Wi-Fi** (owner only): up to 3 networks in order,
     each shown as name + "password saved". Add, edit the password (never
     shown again: leave empty to keep), move up/down, remove.
     A network typed in setup mode shows separately as "Set on the scanner:
     <name>" with a **Forget** button (it is kept on the scanner, tried
     first, and never overwritten by this list).
  2. Warning box above the list: "Changing the hotspot name or password on
     your phone? Add the NEW details here FIRST, wait until every scanner
     shows 'Has the latest list', THEN change the phone. Otherwise the
     scanner goes offline and you need setup mode."
  3. Each scanner shows "Has the latest list" or "Gets it within 2 minutes",
     plus the network it is on and the signal strength.
- **Hotspot tips** (shown in both flows):
  - Android: Hotspot > AP band **2.4 GHz**; security **WPA2** (or
    WPA2/WPA3), not WPA3-only; turn OFF "Turn off hotspot automatically".
  - iPhone: Personal Hotspot > **Maximize Compatibility ON** (this makes it
    2.4 GHz); "Allow Others to Join" ON; keep the phone charging at the
    front desk. An iPhone hotspot name often contains a curly apostrophe
    ("Juan’s iPhone"), so pick it from the scanned list instead of typing it.
  - The scanner reconnects by itself when the hotspot comes back (it retries
    every network in order, forever, with back-off up to 30 seconds).

#### 2. Firmware (version 1.5.0)

- **Libraries**: NimBLE-Arduino 2.x (BLE only, much smaller than the built-in
  Bluedroid), and the ESP32 core's own `Preferences` (flash storage),
  `WebServer`, `DNSServer`. No WiFiManager: the built-in ones are small and
  let the page match FitTap.
- **Two boot modes**, chosen at start from a flag in flash:
  - *Normal*: Wi-Fi + HTTPS + PN532 + OLED, the same tap path as 1.4.0.
    Bluetooth memory is released at the very start (classic + BLE
    controller memory). It cannot come back until a restart, which is why
    setup always goes through a restart.
  - *Setup*: BLE advertising (#34) **and** the FitTap-Setup access point
    with its page (#36) at the same time, in AP+STA mode so it can scan and
    test a network, **if the measured free heap in setup mode stays above
    40 KB**. Otherwise one at a time: a short press of the setup button
    switches between "Bluetooth" and "FitTap-Setup page" (the OLED says
    which). No card reading and no HTTPS. Saving a network or the 5-minute
    timeout clears the flag and restarts into normal mode. Until #34 is
    built (step d), setup mode runs only the FitTap-Setup page.
  - Entering setup = save the flag + restart (button, "no network", or 2
    minutes without Wi-Fi).
- **BLE service** (`FitTap Setup`, own 128-bit UUID). Characteristics:
  - networks: read; the scan list as compact JSON, chunked
  - credentials: write, encrypted link only
  - status: notify; idle, trying, ok, wrong_password, not_found
  - command: write; rescan, save, cancel
- **Flash storage** (`Preferences`, namespace `fittap`):
  - `mode`
  - `net0..net2` as ssid + password, in order
  - `local` (the network entered in setup mode)
  - `wifi_ver` (the list version from the server)

  Wi-Fi passwords sit unencrypted in the ESP32's flash. Anyone who steals the
  scanner and reads the chip could get them. Decided: no flash encryption
  for now (permanent eFuses, harder updates). Instead the #29 lost/stolen
  procedure tells the owner to change their Wi-Fi/hotspot password.
- **Connecting**: try `local` first, then net0, net1, net2, each up to 15
  seconds; then wait with back-off (5 s, growing to 30 s) and repeat, forever.
  Set the Philippines country code (channels 1 to 13).
- **Setup button**: an outside push button on **GPIO 4** to GND, internal
  pull-up, active low (pressed = LOW); hold 5 seconds to enter setup mode.
  Debounce in software. Parts list: add 1 momentary push button.
- **Scanner token**: stays compiled in `secrets.h` (one build per scanner);
  revisit with over-the-air updates or after about 20 scanners.
- **Heap-friendly code**: replace `String` building in `loop()` and
  `showText()` with fixed `char` buffers; one `StaticJsonDocument` per
  request, freed when it goes out of scope; one `WiFiClientSecure` per
  request (as now).

#### 3. Memory plan (classic ESP32, about 320 KB usable RAM)

These numbers are estimates until measured on the real board:

| Moment | Expected free heap | Must stay above |
|---|---|---|
| Normal, after boot (Bluetooth released) | ~250 KB | |
| Normal, Wi-Fi connected | ~200 KB | |
| Normal, during an HTTPS tap (TLS handshake) | ~150 KB minimum | **40 KB** free, and **30 KB** largest block |
| Setup mode, BLE + access point + page | ~90 to 120 KB | 40 KB |

- **Measure**: print `ESP.getFreeHeap()`, `ESP.getMinFreeHeap()` and
  `ESP.getMaxAllocHeap()` (largest free block; TLS needs big blocks) at
  boot, after Wi-Fi, before/after each HTTPS request, and every 10 seconds in
  setup mode. Also send `heap_min` and `uptime` in every heartbeat, so the
  admin Scanners page can show them remotely, which makes the 24-hour test
  possible without a laptop attached.
- **Partition scheme**: Arduino IDE > Tools > Partition Scheme > **"Minimal
  SPIFFS (1.9MB APP with OTA/190KB SPIFFS)"** (Board: ESP32 Dev Module, 4 MB
  flash). It fits Wi-Fi + TLS + NimBLE + web page with room to grow, and
  keeps a second app slot for future over-the-air updates. Check the size
  line after compiling ("Sketch uses ... bytes (..%)"): stay under 85%.
- **If normal mode runs low**, in this order:
  1. Shrink `ca_roots.h` to the roots Supabase actually uses (GTS Root R4,
     GTS Root R1, ISRG Root X1); fewer parsed certificates mean less RAM during the handshake.
  2. Make sure nothing BLE-related is initialised in normal mode.
  3. Lower ArduinoJson document sizes.
  4. Last resort: move to an ESP32-S3 board (more RAM).

#### 4. Database (one new migration)

- `gym_wifi_network`: network_id, gym_id, position (1 to 3, unique per gym),
  ssid (1 to 32 bytes), `secret_id` (Supabase **Vault** secret holding the
  password; empty password = open network), updated_at, updated_by.
  - RLS: the gym's owner and staff may read `ssid`/`position` only; the
    `secret_id` column is not granted to the website.
  - Passwords never leave the database except to the Edge Function.
- `gym.wifi_version` integer: bumped on every change.
- `scanner`: new columns `wifi_version_applied`, `wifi_ssid`, `wifi_rssi`,
  `heap_min`, `uptime_s`, `local_ssid` (the name of the network typed in
  setup mode, never its password), all reported by the heartbeat; and
  `forget_local` (boolean, set by the owner's "Forget", cleared once the
  scanner reports `local_ssid` empty).
- `owner_forget_local_network(p_scanner_id)`: owner only, own gym; sets
  `forget_local`, logs `wifi_local_forgotten` in `gym_audit_log`.
- Functions:
  - `owner_save_wifi_networks(p_networks jsonb)`: owner only (`require_gym_writer(array['owner'])`).
    - Replaces the whole list; a null password keeps the saved one.
    - Checks the limits: ≤ 3 networks, SSID ≤ 32 bytes, password empty or 8 to 63 characters.
    - Writes Vault secrets, bumps `wifi_version`, logs `wifi_networks_changed` (network names only) in `gym_audit_log`.
  - `scanner_wifi_config(p_token_hash)`: service role only. Returns `{version, networks:[{ssid,password}]}` for the scanner's own gym only.
  - `scanner_heartbeat`: also stores the new scanner columns and returns `wifi_version`.

#### 5. Edge Function `checkin`

- Heartbeat body adds `wifi_version`, `wifi_ssid`, `wifi_rssi`, `heap_min`,
  `uptime`, `local_ssid`; the reply adds `"wifi_version": n` and
  `"forget_local": true|false`. On `forget_local` the scanner deletes its
  local network, and only if it is still connected through another one
  (otherwise it would cut itself off).
- New request type `{"type":"wifi_config"}` (same `x-scanner-token`),
  answered by `scanner_wifi_config`. The scanner asks only when the
  heartbeat's version differs from its own, saves the list, and reports the
  new version in its next heartbeat.
- Taps are unchanged.

#### 6. Website

- Settings > **Scanner Wi-Fi** (owner only; read-only for staff and "View as"):
  - the list editor, with write-only password fields
  - the order warning and the hotspot tips
  - per-scanner status
- Scanners > **Set up scanner Wi-Fi** (owner and staff):
  - **Browser check**: `navigator.bluetooth` exists and
    `navigator.bluetooth.getAvailability()` is true. iPhone/iPad (every
    browser there uses Safari's engine), Safari and Firefox fail, so they get the #36 steps.
  - **Bluetooth flow**: connect, code, network list, password, live status.
  - **FitTap-Setup steps**: numbered, with the iPhone hotspot order above.
- Data access stays in `src/lib/data.ts` (`useWifiNetworks`,
  `saveWifiNetworks`). Bluetooth code goes in a new `src/lib/bluetooth.ts`,
  loaded only on that screen.

#### 7. Risks and hardware tests (real ESP32 + a phone hotspot)

- **Heap**:
  - normal mode stays above 40 KB during a tap
  - setup mode with BLE + access point together
  - **24-hour test**: normal mode on an Android hotspot, 1 tap a minute
    (or the Wokwi-style Serial test mode), `heap_min` must not keep falling
    after the first hour. Then the same on an iPhone hotspot.
- **Hotspot**:
  - Android and iPhone hotspots both join (2.4 GHz settings)
  - turning the hotspot off for 1, 5 and 30 minutes: the scanner returns by itself
  - the phone moving away and back
  - the iPhone screen locked for an hour
- **#35**:
  - add a network, then change the hotspot in the warned order: no downtime
  - wrong order: the scanner falls into setup mode and is fixed with #34/#36
- **#34**:
  - Android Chrome, Windows Chrome/Edge, macOS Chrome
  - wrong code refused
  - wrong password reported, nothing saved
  - 5-minute timeout
- **#36**:
  - the iPhone captive page opens by itself
  - an Android phone
  - wrong password reported
- **Tap speed**: unchanged from 1.4.0 (time from tap to green LED).
- **Flash size**: under 85% on the new partition scheme.
- Wokwi cannot test Bluetooth or the access-point page, so all of #34/#36
  needs the real board.

#### 8. Decisions (made 2026-12-14)

1. **Wave 1**, in the order (a) 1.4.0 on a real board, (b) setup mode +
   #36, (c) #35, (d) #34. Do not start (b) until (a) works.
2. **Bluetooth**: the phone's own pairing prompt with the OLED code
   (encrypted link). The website code box is only a fallback, and a Wi-Fi
   password is never sent over an unencrypted link.
3. **FitTap-Setup network**: protected by the 8-digit OLED code.
4. **Setup mode**: Bluetooth and the setup page together if the measured
   free heap stays above 40 KB; otherwise one at a time, chosen with the
   button. The measured numbers go in schema-todo.md.
5. **Network typed in setup mode**: stays on the scanner as "local", tried
   first, never overwritten; the website shows its name with "Forget".
6. **No flash encryption now.** The #29 lost/stolen procedure tells the
   owner to change their Wi-Fi or hotspot password.
7. **Setup button**: outside button on GPIO 4 (pull-up, active low), hold 5 s.
8. **Scanner token** stays in `secrets.h`; revisit with OTA updates or
   after about 20 scanners.

### Report scanner lost or stolen (#29, Wave 3)
- Why: if a scanner is stolen or its token leaks at night, the owner should not have to wait for the admin to stop it.
- Owner only (not staff), on the Scanners page, with a confirmation and a reason (lost, stolen, token leaked).
- It turns the scanner off at once: taps and heartbeats with its token are refused. It is a pause, not a revoke, so the admin can turn it back on.
- The admin gets a notification and the action goes into the gym's activity log.
- The admin then rotates or revokes the token and reflashes the scanner (#13). Owners never see or change tokens.
- After reporting, the website tells the owner to **change their gym Wi-Fi or hotspot password too**: the scanner stores Wi-Fi passwords in its flash without encryption (decided 2026-12-14, #34 to #36), so a stolen scanner could reveal them. Then update the network list (#35) for the remaining scanners.
