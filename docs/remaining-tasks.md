# FitTap: what is left to finish

Status on 2026-12-10. The website and database are built and live at
fit-tap.vercel.app; the scanner firmware works in the Wokwi simulator but has
not run on real hardware yet. Roadmap numbers (#) refer to
[roadmap.md](roadmap.md). Tick the boxes as you go.

How to read this list: do the parts **in order**. Part A takes one evening;
Part B is the big one (the scanner); Parts C and D are needed before a real
gym pays you; Part E is later.

---

## Part A: put today's work live (about 1 hour, no hardware)

Step-by-step commands are in [go-live.md](go-live.md) step 2.

- [ ] **Commit and push** the latest changes (Contact FitTap page, your
      contact number). Vercel updates the website by itself.
- [ ] **Push the database changes**: `npx supabase db push --remote`
      (applies `20261210080000_fittap_contact_details.sql`; earlier ones are
      already applied).
- [ ] **Deploy the picture cleanup**: `npx supabase functions deploy storage-cleanup --no-verify-jwt`
      (add `--use-api` if Avast causes a certificate error). The Vault
      address is already saved.
- [ ] **Admin > Settings**: enter your GCash (and Maya, if used) number and
      account name. Until then owners cannot pay for cards.
- [ ] **Admin > Settings > Contact details for gyms**: check your number
      (0993 820 6844 is filled in by the push), add your email.
- [ ] **Create the Facebook page** "Fit-Tap" and give it a username without
      a hyphen (e.g. `fittap.ph`), then paste its address in Admin >
      Settings. This also turns on the Messenger button for owners.
- [ ] **Publish the Google sign-in app** (Google Auth Platform > Audience >
      Publish app). Without this only your test users can log in. Free, no
      domain needed (go-live.md step 5).
- [ ] **Phone notifications (#31)**: VAPID keys, deploy `send-push`,
      database webhook, `VITE_VAPID_PUBLIC_KEY` in Vercel (go-live.md
      step 8).
- [ ] **Back up** after the push: `powershell -ExecutionPolicy Bypass -File scripts\backup.ps1`
      (Docker Desktop running). Then weekly, and before every migration.

## Part B: the scanner (hardware): the biggest remaining piece

You start from zero in electronics, so first follow the learning path in
[iot-learning-guide.md](iot-learning-guide.md) (about 2 to 4 weeks of
evenings). The parts list and wiring are in
[FitTap-Hardware-and-Integration-Guide.pdf](FitTap-Hardware-and-Integration-Guide.pdf).

- [ ] **Buy the parts** (PDF guide, "Equipment"): ESP32 DevKit, PN532 NFC
      module (red board), 0.96" SSD1306 OLED (I2C), green + red LED, 2 x 220 Ω
      resistors, active buzzer, breadboard, jumper wires, USB data cable,
      a few NTAG215 test cards. Buy 2 ESP32s (one spare: beginners break
      things, and #8 needs spares anyway). Optional but very useful: a
      multimeter.
- [ ] **Learn the basics first** (learning guide, Stages 1 to 3): blink an
      LED, then the OLED, then the PN532 reading card IDs, each on its own.
- [ ] **Build the full scanner on a breadboard** with the wiring from the
      firmware (`firmware/gym_scanner/gym_scanner.ino`):
      PN532 on SPI (SCK 18, MISO 19, MOSI 23, SS 5, switches set to SPI),
      OLED on I2C (SDA 21, SCL 22), LEDs on GPIO 25/26 with 220 Ω resistors,
      buzzer on GPIO 27, everything on **3.3 V**.
- [ ] **Flash firmware 1.4.0** with Arduino IDE ([firmware/README.md](../firmware/README.md)).
      Use the real `secrets.h` made from `secrets.example.h`: no
      `SIMULATED_READER`, no `TEST_SKIP_CERT_CHECK`.
- [ ] **Rotate the Front door token first** (Admin > Scanners > Rotate
      token; the old one appeared in a screenshot and in Wokwi) and put the
      new token in `secrets.h`. Never commit `secrets.h`.
- [ ] **First power-on checks** (Serial Monitor at 115200):
      `Found PN532`, `Wi-Fi OK`, `Heartbeat: ok`. If you see
      `HTTPS failed` + `TLS: ...`, send that line: `ca_roots.h` may need a
      certificate added. The website should show the scanner **Online**,
      firmware 1.4.0.
- [ ] **Test with real cards**: allowed member (green, "Hi" + their name), expired
      member, frozen member, unknown card (red), and **linking a new card**
      from the website (#12). Unplug Wi-Fi: after 30 minutes you should get
      a "scanner offline" notification.
- [ ] **Run the heartbeat test** in [testing-schema.md](testing-schema.md) part 3.
- [ ] **Make it permanent**: solder onto a perfboard or buy a ready PN532
      case, a 5 V USB power adapter, and an enclosure that keeps the reader
      antenna uncovered (plastic, not metal, in front of the card spot).
- [ ] **Build a spare scanner** (#8: keep 1 spare per 5 gyms).

## Part C: before the first real gym

- [ ] **Full test run on the real project** (go-live.md step 7): owner
      signs in with Google, you approve, they add plans, register a member
      with photo, link a card, the member taps in, renew, freeze, walk-in,
      reports, staff account, card order with receipt.
- [ ] **Replace the placeholders** in `src/lib/config.ts`: `SUPPORT_EMAIL`
      (still `support@fittap.example`) and `FEEDBACK_URL` (your Messenger
      link, e.g. `https://m.me/fittap.ph`).
- [ ] **Privacy notice** (#22): the text in `src/lib/privacy.ts` is marked
      DRAFT. Have someone who knows the Data Privacy Act (RA 10173) read it,
      then remove "DRAFT" and raise the version.
- [ ] **Check your prices** (#1) with 2 or 3 gym owners before you charge.
- [ ] **On-site setup and 1-hour staff training** (#2): write a one-page
      checklist you bring to every gym.
- [ ] **Support promise** (#5): decide your reply time on Messenger (for
      example "within 2 hours, 8 AM to 8 PM") and put it on the Facebook page.
- [ ] **Owner guide** (#4): short videos in Filipino/Bisaya (sign in, register
      a member, link a card, renew). Record them with your phone once the
      website is final.

## Part D: after one gym is using it (Wave 2)

- [ ] **#21 Monthly summary** for the owner (income, check-ins, expiring).
- [ ] **#23 Full data export** per member and per gym, and deleting a gym's data.
- [ ] **#24 Feedback**: a quarterly call with each owner.
- [ ] **Link card messages**: show "Card is lost or disabled" for the
      `blocked` result (schema-todo.md "Open: website").

## Part E: later (Wave 3, or when FitTap earns money)

- [ ] **#10 Offline mode on the scanner**: members can still enter when the
      gym's internet is down. Recommended to move up once the hardware works.
- [ ] **#29 Owner "Report scanner lost or stolen"**.
- [ ] **#33 Gyms pay their subscription in the website** (GCash/Maya + receipt).
- [ ] **#20 Online payments** (blocked: needs business registration).
- [ ] **#14 phase 2**: automatic renewal SMS through a provider.
- [ ] **Supabase Pro** ($25/month) before about 19 scanners; it also adds
      daily backups.

## Ideas from the system review (not on the roadmap yet: decide first)

- Load only recent data (last 60 to 90 days) instead of all history every
  5 minutes, so the website stays fast after a year of check-ins.
- Automated tests for the date and membership rules, and a GitHub Action
  that checks every push.
- Warn when the same GCash/Maya reference number is used twice.
