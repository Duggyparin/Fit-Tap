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
| 36 | "FitTap-Setup" Wi-Fi page on the scanner, plus setup mode | Scanner | Build step (b): the scanner makes its own protected Wi-Fi with a setup page; works on any phone, including iPhone. Start only after #28 works on a real board (step a). See "Scanner Wi-Fi setup" below | built without hardware (2026-12-14): website page + firmware 1.5.0 setup mode written; firmware compiles (2026-12-15), not hardware-tested |
| 35 | Add, reorder, remove the scanner's Wi-Fi networks from the website (while online) | Scanner | Build step (c): up to 3 networks, picked up through the heartbeat; passwords write-only, in Vault. See "Scanner Wi-Fi setup" below | built without hardware (2026-12-14): migration (52/52 rules checks, local copy), check-in function (curl-tested locally), Settings > Scanner Wi-Fi, firmware 1.5.0 written. Migration applied, function deployed and website pushed 2026-12-14; firmware compiles (2026-12-15), not hardware-tested |
| 34 | Scanner Wi-Fi setup over Bluetooth from the website | Scanner | Build step (d): Web Bluetooth (Chrome on Android and computers), phone's own pairing prompt with the OLED code. See "Scanner Wi-Fi setup" below | built without hardware (2026-12-14): website Bluetooth flow (simulated scanner on sample data) + firmware NimBLE code written; firmware compiles (2026-12-15), not hardware-tested |
| 23 (minimal) | Anonymize member | Privacy | Owner only, with confirmation. Removes name, phone, email and photo; the name becomes "Former member #123". Payments, memberships and check-ins are kept | done (mock) |
| 42 | Admin income dashboard + "Mark gym as lost" | Admin | See "Admin income dashboard" below | built 2026-12-22 on branch `redesign-and-notices` (0 of 194 rules checks failed on a local copy); database live 2026-12-22, website live after the merge |
| 43 | Walk-in price on the Walk-in screen + receipt picture for member GCash/Maya payments | Payments | See "Walk-in price and receipt pictures" below | built 2026-12-23 on branch `walkin-price-and-proof` (migration `20261226000000`, 0 of 306 rules checks failed on a local copy, browser 59/59 at 390 and 1280 px); live 2026-12-23 |
| 41 | Daily cash closing report | Payments | See "Daily cash closing" below | built 2026-12-22 on branch `redesign-and-notices` (0 of 180 rules checks failed on a local copy); database live 2026-12-22, website live after the merge |
| 40 | Card sharing protection | Scanner | See "Card sharing protection" below. Server only, no firmware change | built 2026-12-22 on branch `redesign-and-notices` (0 of 153 rules checks failed on a local copy, browser 30/30); database live 2026-12-22, website live after the merge |

## Wave 2: once one gym is using it

| # | Improvement | Area | Notes | Status |
|---|---|---|---|---|
| 15 | Freeze membership (injury, travel) | Members | See "Freeze membership" below | done: server side (schema applied, tested); website Freeze/Unfreeze on the member profile (2026-12-10, tested on sample data) |
| 14 | Renewal reminders by SMS | Members | See "Renewal reminders" below | phase 1 live (2026-12-10): Send reminder on the dashboard's Expiring list and the member profile, recorded so it is not sent twice. Update 2026-12-22 (branch `redesign-and-notices`, not live): renamed **Text**, only with the member's consent, owner-editable template |
| 23 | Full data export per member and per gym, and per-gym deletion | Privacy | Data Privacy Act. "Anonymize member" is done in Wave 1 | part done 2026-12-22 (branch `redesign-and-notices`): gym CSV export of payments, check-ins and members with a date range, confirm step and logging. Per-member export and per-gym deletion still open |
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
| 33 | Gyms pay their FitTap subscription in the website | Payments | Built 2026-12-24 as Part B "Billing between FitTap and the gyms" (see the details below): More > FitTap plan, Send receipt (picture or reference number), Admin > Payments to check, reminders, one grace period, automatic pause | built 2026-12-24 (migration 20261227000000); both switches OFF at go-live |
| 25 | Multiple branches per owner | Owners | Plan in `docs/multi-branch-plan.md` (2026-12-22): owner↔gyms list and a branch switcher; the current branch stays in `app_user.gym_id`, so the existing security rules keep working. Staff, scanners and members stay in one branch; "All branches" report; billing per branch | plan written; build on a new branch `multi-branch` from `main` after `redesign-and-notices` is merged |
| 29 | Owner "Report scanner lost or stolen" | Scanner | See "Report scanner lost or stolen" below. Rotating and revoking tokens stays admin only (#13) |  |

## Reserved numbers (plans to come)

| # | Improvement | Status |
|---|---|---|
| 37 | Support chat (owner ↔ platform admin) | Wave 1. Built 2026-12-14 (migration 20261214040000, Support > Chat, Admin > Support chat); live 2026-12-15 |
| 38 | Scanner repair tickets | Wave 1. Built 2026-12-14 (website + migration 20261214020000, 72/72 rules checks and 25/25 browser checks); live 2026-12-15 |
| 39 | Email notifications to the platform admin | Wave 1. Built 2026-12-14 (migration 20261214030000, `send-email` function, Admin > Settings); live 2026-12-15, Resend key still to set |

## Ideas (not planned yet)

- 17: Bulk card registration from the supplier's list of chip UIDs, by CSV file upload. (Pasting "UID, number" lines in Register batch is **done (mock)**.) Not a card generator: every chip already has a factory UID. Ask the supplier if they can send the list.
- 18: Photo-printed cards as a premium option.
- 19: Printable payment receipt (not an official BIR receipt).
- 26: Door lock or turnstile control, only after the scanner is proven reliable.

## Dropped

- 16: Member portal and member logins. Too much work for little benefit; members ask the front desk or see days left on the scanner screen.

## Details for decided features

### Payment QR codes (#27)
- In Settings, the owner uploads a picture of their GCash and/or Maya QR code.
- On Register member, Renew and Walk-in, choosing GCash or Maya shows that QR code large on screen with the amount to pay. Never on the admin payment form.
- The member scans it with their phone and pays. The money goes straight to the gym owner's own account; FitTap never handles money.
- Staff confirm the payment on the owner's phone, then take a picture of the receipt or type the reference number (one of the two for GCash/Maya; changed by #43 on 2026-12-23).
- Only the owner can change the QR code, and every change is written to the gym's activity log, a gym-level audit log for owner and staff actions (a swapped QR code is a fraud risk).
- Phase 1 works with mock data (image kept in memory). Real storage comes with Supabase (private storage bucket).

### Privacy notice and retention (#22, #23)
- Data requests go to the gym (owner name and contact from Settings), with FitTap support as backup: the address in `src/lib/config.ts`.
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
- Update (decided 2026-12-22): the button is called **Text**. It shows only for members who ticked "May we text you reminders?" (registration and member profile, unticked by default) and have a valid mobile number (09XXXXXXXXX or +639XXXXXXXXX); otherwise it says why. The owner edits the message in Settings (must keep `<first name>`, `<gym name>`, `<date>`); FitTap writes "ends on" or "ended on". Each tap is logged (who, when, member), never the text. Automatic SMS (for example Semaphore) only after DTI registration, because PH networks require a registered sender name.

### Admin income dashboard (#42): DECIDED 2026-12-22
- Cards: gyms by status (lost counted separately), expected this month, collected this month, overdue amount counted from the due date, gyms lost this month. A 6-month collected chart; gyms due in the next 14 days with "Send access notice".
- "Mark gym as lost": date + reason, admin only, logged; can be undone. It does not change status, scanner or billing.
- Collected = subscriptions and setup fees; card orders are not included.

### Daily cash closing (#41): DECIDED 2026-12-22
- Owner: any day. Totals by method (Cash, GCash, Maya), by type (new members, renewals, walk-ins) and by the staff member who recorded each payment, plus every payment. Card sales and "other" are left out until something records them.
- "Count the cash": owner or staff enter the counted cash; expected vs counted and the difference; saved as the day's closing with who and when (a recount replaces it).
- Payments added after closing are marked "changed after closing".
- Staff: submit the count and see their own totals for today only. Footer: "FitTap records are not official receipts."

### Card sharing protection (#40): DECIDED 2026-12-22
- Goal: stop members lending their card without ever locking out a real member because of a scanner glitch.
- Same card within 10 seconds = the same tap (ignored, no flag). Failed taps are not saved, so a retry is a normal first tap.
- Under 2 minutes after a successful check-in: "already checked in", green, no flag.
- 2 minutes up to the owner's window (default 30, 5 to 120): Off / **Flag only (default)** / Block. Flag: allowed, amber "Second tap in X min – check the face" with a large photo on Check-ins. Block: red on the scanner; staff get "Allow anyway", which checks the member in and logs who allowed it.
- Never block because of a scanner error or timeout. Every Check-ins row shows a bigger photo.
- Report "Repeat taps" per card, last 30 days: owner and admin only; staff see the flag on Check-ins but not the report.
- No firmware change: the scanner shows reason `repeat` as "Denied / See front desk".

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

### Walk-in price and receipt pictures (#43): DECIDED 2026-12-23
- Walk-in screen: "Price: ₱100"; the owner (only) has **Change price** (a small window, the new price shows at once; database function `set_walk_in_price`, above zero, gym activity log). Staff see the price without the button. The amount can still be changed for one guest; the price also stays in Settings.
- Register member, Renew and Walk-in, GCash/Maya only: under the QR code, **Picture of the receipt** (Take picture / Choose from photos, then Retake / Remove) and **Reference number (optional)**. At least one of the two; cash needs neither. The whole picture is kept (no square), back camera first, long side up to 1280 px, about 120 KB.
- The picture is uploaded first; if that fails nothing is saved, the form stays filled in, and the screen says "The picture could not be uploaded. Try again, or type the reference number."
- Private bucket `member-payment-proofs` (folder = gym id, JPEG/PNG, 500 KB). Owner and staff upload; **only the gym's owner opens** (not staff, other gyms, the admin, nor View as gym). The link is made only when the owner taps **Picture**.
- Owner sees it in Cash closing > Every payment (filter All, Cash, GCash, Maya), Member profile > Payments and today's walk-ins; grey "No picture" on GCash/Maya without one. Staff only see "Picture added". CSV export: last column "Picture" (yes/no).
- Deleted 90 days after the payment (daily job); the payment stays and shows "Picture deleted after 90 days". Anonymizing a member deletes their pictures too. Privacy notice draft5.
- FitTap's own billing (card orders, admin gym payments) is unchanged: the reference number stays required there.

### Billing between FitTap and the gyms (#33, Part B): DECIDED and BUILT 2026-12-24
- Reminders 7, 3 and 1 days before and on the due date (D); yearly plans also 30 days before. Each goes out once.
- ONE grace period: the first time a gym is late it gets 7 days (scanner stops D+8 at 8:00 AM); after that, no grace (stops D+1 at 8:00 AM). `gym.grace_used_for`; Admin can give it back (reason) or give more time (a new stop date up to 30 days, reason).
- A receipt sent on or before D counts as on time; a waiting receipt holds the pause up to 3 days; "Not received" after the stop date pauses at once.
- The pause is status `suspended`; the scanner is not revoked: taps get allowed=false, reason `paused` ("See front desk"). Owner and staff can still look members up. Paying (Confirm) ends it by itself; paused days are not charged.
- Owner: More > FitTap plan; late banner on every owner screen. Staff never see billing. Admin: Payments to check; Settings switches **Pause automatically** and **Email owners** (both OFF at go-live; owner emails only after the Resend domain is verified).
- New gyms: "Free until" (default 30 days) as the first due date; suggested fees setup ₱2,500, monthly ₱599. Existing gyms keep their fees and no end date.
- Never paused automatically: test gyms, lost gyms, trials without "Free until". Everything is in the audit log.

### Support chat, repair tickets, email (#37, #38, #39): DECIDED (2026-12-14)

**Decisions (2026-12-14), these override the open questions below:**
1. Staff can use the chat and create tickets. Owners may close their own tickets ("Solved, thanks"); staff cannot close.
2. **Support replaces "Contact FitTap"**; the contact details move inside it.
   Built as a page `/support` (tabs Chat / Tickets / Contact), which is full-screen on a phone, so bell
   notifications and ticket links can open it directly.
3. All three in **Wave 1**. Build order, committing after each: #38 tickets, then #39 email, then #37 chat.
4. **Automatic tickets**: scanner offline more than 30 minutes, only between 6 AM and 10 PM
   Manila, one ticket per outage (no duplicates). When it comes back online, the ticket gets a
   "Back online at <time>" event but stays open for the admin to close.
5. Email through **Resend** (free tier), sending to the admin's own email; the API key is a
   Supabase function secret only.
6. Notification address: a field in Admin › Settings (stored in `notify_setting`, which only the
   admin can read; `platform_setting` is readable by every signed-in user).
7. Limits as proposed:
   - 5 tickets an hour per gym
   - 30 messages an hour per gym
   - 10 comments an hour per ticket
   - 3 photos of up to 2 MB each
   - 90 emails a day

   Photos are compressed on the phone before upload.
8. Retention: chats and tickets 2 years. Ticket and chat photos are deleted 1 year after
   closing (chat: 1 year after sending), through the #30 storage cleanup. Add a line about
   support chats and photos to the privacy notice draft.
9. Owners may close their own tickets; the admin can reopen any ticket. A ticket in
   Resolved for 7 days with no reply closes automatically.

Original plan (part 7's questions are answered above):

(The brief suggested #33-#35; those numbers are taken, and #37-#39 were
reserved for these.) Mock data first, then Supabase. Open questions are
marked **[decide]** and listed in part 7.

#### 1. Screens and flows

**Owner (and staff [decide]):**
- Sidebar (desktop) and More (phone): **Support**, replacing or next to
  "Contact FitTap" [decide]. It opens a sheet: full-screen on a phone,
  a dialog of about 640 px on a desktop. Two tabs:
  - **Chat**: one ongoing conversation per gym.
    - Bubbles with the sender's name and the time in Manila ("Today 3:41 PM", "Dec 12, 9:05 AM").
    - A text box, a photo button (camera or gallery, up to 3 photos, resized like member photos), and Send.
    - "FitTap usually replies within …" (from the #5 support promise).
    - A note under the photo button: "Don't send photos of members."
    - Unread admin replies show a badge on Support and the bell.
  - **Tickets**: the gym's tickets (newest first, open ones on top) with
    severity and status badges, plus **New ticket**. Tapping a ticket opens its
    timeline (status changes, comments, "Spare scanner sent") and a comment box.
- **New ticket** form, opened from Support or from Scanners ("Report a problem" on a scanner card):
  1. Category, as big buttons:
     - Scanner not working
     - Scanner offline
     - Card or linking problem
     - Website problem
     - Billing
     - Other
  2. Severity: suggested from the category and changeable, with its target shown:

     | Severity | Meaning | Target |
     |---|---|---|
     | Critical | scanner down, members can't enter | same day; spare swap 24–48 h |
     | High | scanner unreliable or linking broken | 1 business day |
     | Medium | website problem with a workaround | 2–3 days |
     | Low | question or request | within a week |

     Suggested severity per category:

     | Category | Suggested |
     |---|---|
     | Scanner not working | Critical |
     | Scanner offline | High, or Critical if offline over 30 minutes |
     | Card or linking problem | High |
     | Website problem | Medium |
     | Billing | Low |
     | Other | Low |
  3. Title (up to 80 characters), description (up to 2,000), up to 3 photos.
  4. From a scanner, a read-only box attaches what FitTap knows: name, online or
     offline, last seen ("offline for 2 h 15 min"), firmware, and with 1.5.0
     the Wi-Fi network and signal.
  5. Submit shows "Ticket #12 sent. Target: same day." and opens the ticket.
- Scanners page: an open ticket shows on its scanner's card ("Ticket #12 · In progress").

**Platform admin:**
- `/admin/support`: inbox of all gyms' conversations, unread first, then newest.
  Each row: gym name, last message (1 line), time, unread count. Opens the
  conversation with the same bubbles, plus a link to the gym and "View as gym".
- `/admin/tickets`: list sorted by severity, then age (oldest first).
  - Filters: severity, status, gym; "Open only" on by default.
  - Each row: #, gym, title, severity, status, age, and an "over target" mark
    when the target time has passed.
  - Ticket page:
    - the timeline;
    - **Reply** (comment), **Status** (Open, In progress, Waiting for owner, Resolved, Closed),
      **Spare scanner sent** (with a note, e.g. courier and tracking);
    - the attached scanner details;
    - a link to the scanner in Admin › Scanners.
- Admin overview: counts of open Critical/High tickets and unread chats. Menu
  items "Support" and "Tickets" (on a phone under More), each with a badge.
- Phone: the same pages as lists; filters in a sheet.

**Updates:** both sides poll every 10 s while the sheet or page is open, and
otherwise use the existing 15 s / 5 min refresh. Supabase Realtime comes later.

#### 2. Database (one migration, then the revoke/grant pattern)

Tables (all with RLS on; the browser only reads; every write is a function):

- `support_conversation`:
  - conversation_id, gym_id (unique: one per gym), created_at
  - last_message_at, last_message_preview (up to 120 characters)
  - owner_read_at, admin_read_at (unread = messages after these)
- `support_message`:
  - message_id, conversation_id, gym_id, sender_id (app_user)
  - sender_role ('gym' | 'admin'), body (1 to 2,000 characters)
  - attachment_paths text[] (up to 3), created_at
- `support_ticket`:
  - ticket_id, ticket_number (per gym, like member numbers), gym_id
  - created_by, category, severity, title, description, status
  - scanner_id (nullable)
  - scanner_snapshot jsonb (name, online, last_seen_at, offline_minutes, firmware, wifi_ssid, wifi_rssi, taken at creation)
  - attachment_paths text[]
  - spare_sent_at, created_at, updated_at, resolved_at
  - target_at (from the severity table, recomputed when the severity changes)
- `ticket_event`:
  - event_id, ticket_id, gym_id, actor_id
  - kind ('created' | 'comment' | 'status' | 'severity' | 'spare_sent')
  - from_value, to_value, body, attachment_paths, created_at
  - Each change and comment is one row (the timeline).
- `email_outbox`:
  - email_id, kind ('ticket_new' | 'ticket_owner_update' | 'chat_digest')
  - gym_id, ticket_id / conversation_id
  - subject, body_text, link (to /admin/...)
  - send_after, status ('pending' | 'sent' | 'failed' | 'skipped')
  - attempts, last_error, provider_id, created_at, sent_at

  This is both the queue and the log for throttling and debugging. The brief's
  `email_notification_log` is this table.
- `platform_setting`: add `notify_email` (where emails go; empty = no emails) and
  `notify_paused` (boolean).

RLS (read):
- conversation, message, ticket, event: rows of the reader's own gym
  (`my_gym_id()`), or everything for the platform admin.
- `email_outbox`: platform admin only.
- Staff: the same as the owner, if staff are allowed [decide].

Functions (security definer, each checks the role):
- Gym side:
  - `send_support_message(body, attachment_paths)`
  - `mark_support_read()`
  - `create_ticket(category, severity, title, description, scanner_id, attachment_paths)`:
    takes the scanner snapshot itself, so it can't be faked
  - `comment_ticket(ticket_id, body, attachment_paths)`
  - `owner_close_ticket(ticket_id)`: "Solved, thanks"
- Admin side:
  - `admin_send_support_message(gym_id, body, paths)`
  - `admin_mark_support_read(gym_id)`
  - `admin_set_ticket_status(ticket_id, status, note)`
  - `admin_set_ticket_severity(ticket_id, severity)`
  - `admin_comment_ticket(ticket_id, body, paths)`
  - `admin_mark_spare_sent(ticket_id, note)`
- Logs:
  - Gym actions write `gym_audit_log` (ticket_created, ticket_closed;
    chat messages are NOT logged, they're already a record).
  - Admin status and spare changes write `audit_log`.
- Bell notifications (existing `notify_gym` / `notify_admins`, which also push to phones):
  - Admin: new ticket, owner comment, new chat message (in-app at once; the
    email follows the rules in part 3).
  - Gym: admin reply, status change, spare sent. That covers owner replies
    with no email to owners.
- Rate limits, counted in the functions over the last hour (error words
  `too_many_tickets` / `too_many_messages`):
  - at most **5 tickets** per gym
  - at most **30 messages** per gym
  - at most **10 comments** per ticket
  - Exact numbers [decide].
- Attachments: private bucket `support-attachments`:
  - folder = gym_id
  - the owner (and staff?) upload to their own folder; the admin uploads to any gym's folder
  - read: own gym or admin
  - PNG/JPEG only, up to 2 MB, resized in the browser like member photos
  - shown with 1-hour signed links (the same as member photos)
  - add the bucket to `queue_orphan_files()` (#30) and to `scripts/backup.ps1`
- Retention [decide]: keep chats and tickets 2 years; delete attachments 1
  year after the ticket is closed or the message is sent (the cleanup job).

#### 3. Email Edge Function `send-email`

- **Queueing in the database, not in the browser**:
  - `create_ticket` → one `ticket_new` email, `send_after = now()`.
    Subject: `[CRITICAL] Iron Republic Gym - Front door scanner not working` (severity, gym, title).
  - Owner comment, or the owner closing a ticket → `ticket_owner_update`, `send_after = now()`.
  - Gym chat message → one `chat_digest` per conversation:
    - if a pending digest exists, count it up (no new row);
    - else `send_after = greatest(now(), last sent digest + 10 minutes)`.
    - Subject: `New message from Iron Republic Gym (3 messages)`.
    - If the admin reads the conversation before it's sent, it's skipped
      ("read on the website, no email needed").
  - Admin actions never queue emails, so emails can't loop.
- **Sending**: pg_cron every minute calls `send-email` through pg_net (the same
  pattern as `storage-cleanup`, with the project URL in Vault).
  1. The function takes due `pending` rows (up to 20) and renders plain text plus simple HTML.
  2. It sends through the provider's HTTPS API to `notify_email`.
  3. It marks each row `sent` with the provider's message id.
- **Retries**: on an error, `attempts + 1`, then `send_after = now() + 1, 5, 15, 60 min`. After 5 attempts it
  becomes `failed` and the admin overview shows "Email failed". Errors 400/422
  (bad address) are not retried.
- **Daily cap**: with Resend's free tier (100 a day), stop at 90 sent per day. Leave the rest
  pending and send one "more support activity is waiting" email.
- **Content**:
  - Included: the gym, owner name, category, severity, title, the first 300 characters
    of the text, ticket age, a link to `/admin/tickets/<id>` or `/admin/support/<gym_id>`.
  - Never included: attachments, member names, phone numbers or photos. The text comes from
    the owner, so remind owners in the form not to write member details. The
    email shows only the first 300 characters.
- **Security**:
  - The function is called only by pg_cron with a shared secret header (like `send-push`).
  - The provider API key and the secret are function secrets; never in the website or Git.

#### 4. Email providers (checked 2026-12-14)

| | Resend | Brevo | Gmail SMTP (current Auth email) |
|---|---|---|---|
| Free limit | 3,000/month, **100/day** | **300/day** | ~500/day |
| How the function sends | HTTPS API (one fetch) | HTTPS API | SMTP: Supabase Edge Functions are reported to block outbound SMTP, not confirmed; risky |
| Without your own domain | send from `onboarding@resend.dev` **to your own Resend account's email only** (enough for emails to you; confirm in its dashboard during setup) | verify a single sender address; a Gmail sender sent through Brevo often lands in spam (Gmail's DMARC); free emails carry a Brevo badge | works for Supabase Auth only |
| Emails to owners later | needs a domain | possible without a domain, with spam risk | n/a |
| Setup | sign up, create API key, set `RESEND_API_KEY` secret | sign up, verify sender, API key | already set |

**Recommendation: Resend.** It's free and needs no domain for emails to yourself, and it's one API call.
Supabase also points to it as an SMTP workaround. 100 a day is plenty with the 10-minute
chat grouping and the 90-a-day cap. Revisit when owners also get emails ("Later"), which needs a
domain, or Brevo.

#### 5. Mock data now vs Supabase

- **Now, with mock data:**
  - all screens (owner sheet, ticket form, scanner "Report a problem", admin inbox and ticket pages)
  - severity suggestion and targets, scanner snapshot, timelines
  - unread badges, 10 s polling (a simulated admin reply in sample mode)
  - rate-limit messages
  - an "email preview" panel in sample mode that shows what would be sent, with subject and throttling
- **Needs Supabase:**
  - the migration (tables, RLS, functions, bucket)
  - real attachments and signed links
  - bell/push notifications
  - `email_outbox` and `send-email` with Resend
  - the cron job, the Vault secret, function secrets
  - testing on a local copy (rules check: owner A can't read gym B's chat or tickets; staff rules; rate limits; email rows never contain attachment paths)

#### 6. Roadmap

#37, #38, #39 as above. Suggested order: #38 tickets + #39 email first (they back
the #5 support promise and the #8 spare swap before the first gym), then #37 chat.
Wave [decide]: Wave 1 (before the first gym) recommended for #38/#39, Wave 2 for #37.

**Later (not planned):**
- emailing owners when the admin replies or changes a status (needs a domain)
- replying to the chat by email
- SMS for Critical tickets
- Supabase Realtime instead of polling
- an automatic High ticket when a scanner is offline (see below)

#### 7. Decisions needed

1. **Staff**: may staff use the chat and create tickets (recommended:
   yes, the front desk sees problems first; the owner sees everything and only
   the owner can close tickets), or owners only?
2. **Where Support lives**: replace "Contact FitTap" with **Support**
   (chat, tickets, and the contact details underneath; recommended), or two
   separate menu items?
3. **Waves**: #38 + #39 in Wave 1 and #37 in Wave 2 (recommended), or all
   three in Wave 1?
4. **Automatic ticket** when a scanner has been offline more than 30 minutes during gym hours:
   FitTap has no opening hours yet. Options:
   - (a) add opening hours to Settings and auto-create a High ticket (more work);
   - (b) auto-create only between 6 AM and 10 PM Manila, reusing the existing
     scanner-offline check (recommended for now);
   - (c) no auto-tickets, the existing bell alert is enough.
5. **Email provider**: Resend on the free tier, sending from `onboarding@resend.dev`
   to your own email (recommended)?
6. **Notification address**: a field in Admin › Settings (recommended,
   defaulting to the contact email there), or `src/lib/config.ts`?
7. **Limits**:
   - 5 tickets an hour per gym
   - 30 messages an hour per gym
   - 10 comments an hour per ticket
   - 3 photos per message or ticket, 2 MB each
   - 90 emails a day
8. **Retention**: keep chats and tickets 2 years, delete photos 1 year after
   closing (recommended), or keep everything?
9. **Who may close**: may the owner close their own ticket ("Solved,
   thanks"; recommended), or only you?

### Report scanner lost or stolen (#29, Wave 3)
- Why: if a scanner is stolen or its token leaks at night, the owner should not have to wait for the admin to stop it.
- Owner only (not staff), on the Scanners page, with a confirmation and a reason (lost, stolen, token leaked).
- It turns the scanner off at once: taps and heartbeats with its token are refused. It is a pause, not a revoke, so the admin can turn it back on.
- The admin gets a notification and the action goes into the gym's activity log.
- The admin then rotates or revokes the token and reflashes the scanner (#13). Owners never see or change tokens.
- After reporting, the website tells the owner to **change their gym Wi-Fi or hotspot password too**: the scanner stores Wi-Fi passwords in its flash without encryption (decided 2026-12-14, #34 to #36), so a stolen scanner could reveal them. Then update the network list (#35) for the remaining scanners.
