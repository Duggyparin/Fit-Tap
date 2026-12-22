# FitTap phone test

Release step 5 of branch `redesign-and-notices` (see `docs/remaining-tasks.md`).
Every open phone test in one list: S13, S15 to S22 and the performance fixes 0 to 5.
Made 2026-12-22. The database is live; the new website runs only on the Vercel preview until the merge.

## 1. Before you start (once)

**The test gyms are fake.** "TEST - FitTap" (10 members) and "TEST - FitTap 2" (2 members) were made on live on 2026-12-22. All names start with TEST, all phone numbers start with 0900 000, and the photos are coloured squares with initials. Save as much as you like there.

**Never save anything in Iron Public Town.** Your staff account there is for looking only.

- [ ] **Add the preview to Google sign-in.** On the PC: supabase.com > project Fit-Tap > **Authentication** > **URL Configuration** > **Redirect URLs** > **Add URL**, paste this line, then **Save URLs**:

  ```
  https://fit-tap-git-redesign-and-notices-duggyparins-projects.vercel.app/**
  ```

  You should see: the line in the list. **Site URL** stays `https://fit-tap.vercel.app`.

- [ ] **Open the preview on the phone:**

  ```
  https://fit-tap-git-redesign-and-notices-duggyparins-projects.vercel.app
  ```

  The preview is private: Vercel first asks you to log in. Use your normal Vercel login (the same one as on vercel.com).
  You should see: the FitTap sign-in page with **Continue with Google**.

- [ ] **Check that it uses the live database.** Read the small text under **Continue with Google**.
  You should see: "New accounts wait for FitTap to approve them before they can see a gym." That means live.
  If it says "Demo version: opens the sample gym.", the preview has sample data: see section 13.

- [ ] **Open the same link on the PC** and sign in there as the owner of TEST - FitTap. You use the PC for **Manual check-in** (you have no scanner yet).

**Your three logins:**

| Role | Google account | Gym |
|---|---|---|
| Owner | the owner of the former "Gym" | TEST - FitTap |
| Staff | your staff account | Iron Public Town: **look only** |
| Admin | your platform admin account | admin area |

To switch: **More** > **Log out**, then **Continue with Google** and pick the other account.

**Dates.** The test data was made on **2026-12-22**: "today" in this list means that day.
- Check-ins shows today only, so the repeat taps (Ivan, Jo) show there only on Dec 22. Later, use **Reports** > **Repeat taps**.
- In Cash closing, the owner picks **Dec 22, 2026**.
- The Reports numbers are for December. From January 1 they change.

**Do the sections in order.** Sections 2 to 4 only look at the data. From section 5 on, you add data, and the totals change.

**Phones:** do everything on **iPhone Safari** and **Android Chrome**. Section 9 (pictures) also on **iPhone Chrome**.

## 2. Sign-in and speed (fixes 1 and 5)

- [ ] On the phone, **More** > **Log out**, then open the preview link again.
  You should see: the sign-in page at once (about 2 seconds or less), not a long white page.

- [ ] **Continue with Google** > pick the **owner** account.
  You should see: Google, then FitTap opens on **Check-ins** for **TEST - FitTap** in a few seconds (about 3 seconds on mobile data).

- [ ] Tap through the bottom bar: **Check-ins**, **Members**, **Renew**, **Walk-in**, **More**.
  You should see: each screen opens in about a second, with no error.

- [ ] **Members**.
  You should see: **10** members, all names start with "TEST". (Fix 4, "Show 50 more", only shows with more than 50 members: it cannot be seen here.)

- [ ] Type `dan` in the search.
  You should see: only TEST Dan Frozen, shown as **Frozen**.

## 3. Reports and peak hours (S21, fix 1)

Do this **before** you add check-ins or payments in the next sections.

- [ ] **More** > **Reports** (this month, December).
  You should see: a short "Loading…", then **41 check-ins** and **₱9,800** income (memberships ₱9,500 + walk-ins ₱300).

- [ ] Scroll to **Peak hours**.
  You should see: a blue grid with hours down the side and Monday to Sunday across. It fits the phone screen, with no sideways scrolling. In words: "**Busiest:** Tuesday, 6 AM-7 AM (3 check-ins)".

- [ ] Tap the darkest square.
  You should see: its number of check-ins.

- [ ] Tap **Last 90 days**, then **Show as table**.
  You should see: the same counts as text in a table.

- [ ] Scroll to **Repeat taps** (last 30 days).
  You should see: **TEST Ivan Second Tap** 1 time, **TEST Jo Refused** 1 time with "1 refused".

## 4. Check-ins and card sharing protection (S15, S17)

- [ ] **Check-ins**, at the top next to the date.
  You should see: **Scanner offline**. That is correct: "TEST scanner (no device)" has no real device.

- [ ] Look at the photos on the rows.
  You should see: big photos (coloured squares with initials and "TEST").

- [ ] Find **TEST Ivan Second Tap** (Dec 22).
  You should see: an amber row, "**Second tap in 12 min – check the face**", with a large photo.

- [ ] Find **TEST Jo Refused** (Dec 22).
  You should see: a red row, "**Refused: second tap in 20 min – check the face**", and the button **Allow anyway**.

- [ ] Tap **Allow anyway** on Jo (Dec 22 only).
  You should see: "**Allowed anyway by** (your name)".

- [ ] **More** > **Settings** > **Card sharing protection**.
  You should see: **Off**, **Flag only** (chosen) and **Block**, and the minutes (30).

- [ ] Choose **Block** > **Save**, then choose **Flag only** > **Save** again.
  You should see: it saves both times with no error. Leave it on **Flag only**.

## 5. Live check-ins with Manual check-in (fix 2)

You need the phone **and** the PC, both signed in as the owner of TEST - FitTap.

- [ ] On the phone, open **Check-ins** and leave it open.

- [ ] On the PC: **Check-ins** > **Manual check-in** > search `fe` > tap **TEST Fe No Card** > **Check in**.
  You should see on the PC: "TEST Fe No Card checked in", then the time and "Manual".
  You should see on the phone: the new row for Fe **within about 1 second**, without reloading.

- [ ] On the phone, turn on **Airplane mode**.
  On the PC: **Manual check-in** > `ana` > **TEST Ana Active** > **Check in**.
  On the phone, turn **Airplane mode** off again and wait.
  You should see: Ana's row appears within about **10 seconds**.

- [ ] On the PC: **Manual check-in** > `carla` > **TEST Carla Ended**.
  You should see: "Membership expired on Dec 15, 2026" and **no** Check in button.

- [ ] On the PC: **Manual check-in** > `dan` > **TEST Dan Frozen**.
  You should see: "Membership frozen" and no Check in button.

## 6. Text a member (S16)

FitTap only opens your Messages app. **Do not press Send**: the numbers are fake.

- [ ] **Members** > **TEST Ben Ends Soon** > **Text**.
  You should see: Messages opens with **09000000002** and "Hi TEST, your TEST - FitTap membership **ends on Dec 25, 2026**…". The names start with TEST, so the text says "Hi TEST".
  Go back to FitTap without sending.
  You should see: "**Texted just now by** (your name)".

- [ ] **TEST Carla Ended** > **Text**.
  You should see: "…membership **ended on Dec 15, 2026**…". Do not send.

- [ ] **TEST Ana Active**.
  You should see: no Text button, and the reason "**Not agreed to text reminders**".

- [ ] On Ana, tick **May we text you reminders?**
  You should see: the **Text** button appears.

- [ ] **More** > **Settings** > **Reminder text**. Delete `<date>` from the message.
  You should see: a message that says `<date>` is missing, and you cannot save.

- [ ] Write your own text (keep `<first name>`, `<gym name>` and `<date>`) > **Save**. Open Ben > **Text**.
  You should see: your own text. Back in Settings, tap **Use the default text** to put it back.

- [ ] **Members** > **Add member**.
  You should see: the box **May we text you reminders?** is there and **not ticked**. (You can stop here; section 9 registers members.)

## 7. Cash closing (S18, fix 3)

- [ ] **More** > **Cash closing**, pick **Dec 22, 2026**.
  You should see: payments by method (Cash, GCash) and by type (new members, renewals, walk-ins), and **Expected cash in the drawer ₱1,100**. At the bottom: "FitTap records are not official receipts."
  (If you did not add anything on Dec 22: total ₱2,000 = cash ₱1,100 + GCash ₱900.)

- [ ] **Count the cash**: type `1050`.
  You should see: "Difference: ₱50 short".

- [ ] **Close the day**.
  You should see: the closing is saved with your name and the time.

- [ ] On the day you test: pick **today** > **Count the cash** > type the expected amount > **Close the day**. Then **Walk-in** > Guest name `TEST Guest`, Amount 100, **Cash**, save. Go back to **Cash closing** (today).
  You should see: "**Cash came in after closing**: expected is now …" and the walk-in marked **Changed after closing**.

## 8. Export CSV (S20, fix 3)

- [ ] **More** > **Reports** > **Export CSV** > **Members (all)** > **Download CSV**.
  You should see: a confirm step that lists what is in the file and warns that it holds personal details. Then the file downloads.

- [ ] Open the file in Google Sheets or Excel.
  You should see: only TEST members, with no photo links and no chip UIDs (only the printed card numbers like TEST-001).

- [ ] Do the same for **Payments** and **Check-ins**, with From = Dec 1 and To = today.
  You should see: two more files. Check-ins has a **Card number** column (not "Card UID").

- [ ] **More** > **Settings** > **Activity log**.
  You should see: one entry for each export (file, dates, number of rows; no names).

- [ ] Delete the downloaded files from the phone when you are done.

## 9. Picture uploads (S13)

Do this in **iPhone Safari**, **iPhone Chrome** and **Android Chrome**. If something fails, write down the whole message **and** the small "**Reason:**" line.

- [ ] **Members** > **Add member**: Full name `TEST Photo 1` (then 2, 3, … per browser), Phone number `0900 000 0031` (then 0032, 0033, …), plan **TEST Monthly**, Cash. Photo: **Open camera** > **Take photo**.
  You should see: the photo in the form, and after saving, the new member with that photo.

- [ ] Next member: **Choose from photos** with a normal photo.
  You should see: the same, with the chosen photo.

- [ ] On the iPhone only: camera format HEIC (iPhone **Settings** > **Camera** > **Formats** > **High Efficiency**), take a new photo, and use it with **Choose from photos**.
  You should see: it uploads like a normal photo.

- [ ] **More** > **Settings** > **Payment QR codes** > **Upload**: a screenshot of any QR code. Confirm.
  You should see: a preview first, then the saved QR.

- [ ] **More** > **Support** > **New ticket** > **Photo**: pick **2 photos at once**. Send it.
  You should see: the ticket with both photos. (As admin you get the ticket too: close it later.)

- [ ] **More** > **Cards** > **Order cards** > **Your logo**: first a big photo (over 2 MB), then a PNG.
  You should see: the logo preview each time. You can **Send order** (it is a test gym) or close the window.

- [ ] If you sent an order: **Pay** > **Picture of the receipt**: a screenshot.
  You should see: the receipt picture is saved.

## 10. Admin area (fix 0, S17, S19, S22)

Log out and sign in with the **admin** account.

- [ ] **Gyms**.
  You should see: **TEST - FitTap** and **TEST - FitTap 2** with a "**Test gym**" label. Iron Public Town has no label.

- [ ] Open **TEST - FitTap** > **Send access notice**.
  You should see: "This is a test gym: it gets no access notices or bills." That is correct.

- [ ] **More** > **Income** (on a computer: Income in the menu).
  You should see: the cards (expected, collected, overdue, lost), gyms by status and the 6-month chart. The TEST gyms are counted nowhere.

- [ ] Open **TEST - FitTap 2** > **Lost customer** > **Mark gym as lost**: today's date, reason `TEST`.
  You should see: the gym is shown as lost. The Income page does not change (test gyms count nowhere). Then tap **Back as a customer**.

- [ ] **Settings**: upload FitTap's own **GCash** QR (your real one).
  You should see: the saved QR. **Audit log** shows the change.

- [ ] **Settings** > **For testing** > **Send test error**. Wait 1 to 2 minutes.
  You should see: an email from Sentry. If the button cannot be pressed, the preview has no `VITE_SENTRY_DSN`: see section 13. (Make the Sentry alert rule first: HANDOVER.md S22.)

- [ ] **Gyms** > **TEST - FitTap** > **View as gym (read-only)** > **Reports**.
  You should see: the same numbers as the owner sees, and nothing can be changed.

- [ ] **Audit log**.
  You should see: "Gym marked as a test gym" for both TEST gyms, "Scanner registered" and "Gym added" from 2026-12-22.

## 11. Staff: look only (Iron Public Town)

Log out and sign in with the **staff** account. **Do not save anything here.**

- [ ] **Check-ins** and **Members**.
  You should see: both open; Members shows Iron Public Town's 2 members.

- [ ] **More**.
  You should see: no Reports, Staff or Settings (owner only).

- [ ] **More** > **Cash closing**.
  You should see: "Your payments today, and the cash count", today only. **Do not tap Close the day.**

## 12. On the PC with sample data (S14, S17 Pay now)

These cannot be tested on live: test gyms get no access notices, and Iron Public Town is a trial gym with no end date. Sample data changes nothing on live.

- [ ] Open PowerShell in the project folder and type:

  ```
  $env:VITE_USE_SAMPLE_DATA = 'true'; npm run dev
  ```

  Open the address it prints (for example `http://localhost:5173`).
  You should see: "Demo version: opens the sample gym." under the Google button.

- [ ] **Continue with Google** (opens the sample gym, no real Google). At the top, **Testing as** > **Platform admin** > **Gyms** > **Iron Republic Gym, CDO** > **Send access notice** > confirm.
  You should see: when it was sent.

- [ ] **Testing as** > **Gym owner**.
  You should see: the "access ending soon" banner with **Pay now** and **Contact support**, and the notice in the bell.

- [ ] **Pay now**.
  You should see: FitTap's GCash/Maya details and the amount, or a note that they are not set up.

- [ ] Close the banner.
  You should see: it stays hidden for the rest of the day.

- [ ] **Check-ins** > **Simulate second tap** with Settings > Card sharing protection on **Block**.
  You should see: the newest tap is red.

- [ ] Close the PowerShell window when you are done (the sample setting lives only in that window).

## 13. If something is wrong

- **Sample data on the preview** ("Demo version" on the sign-in page): Vercel > project **fit-tap** > **Settings** > **Environment Variables**. `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` must also be ticked for **Preview**. Then **Deployments** > the newest `redesign-and-notices` one > **…** > **Redeploy**.
- **Send test error cannot be pressed:** the same place, `VITE_SENTRY_DSN` for **Preview**, then Redeploy.
- **Google sends you to fit-tap.vercel.app instead of the preview:** the Redirect URLs line in section 1 is missing or has a typo.
- **A screen shows an error:** write down the screen, what you tapped, the whole message, the phone and the browser. Do not try to fix live data.

**Done when:** every box is ticked on iPhone Safari and Android Chrome (section 9 also on iPhone Chrome). Then do step 6 in `docs/remaining-tasks.md`: merge `redesign-and-notices` into `main`.

After the merge, remove the preview line from Redirect URLs. The TEST gyms stay: they are needed for the live performance tests 1 to 3.
