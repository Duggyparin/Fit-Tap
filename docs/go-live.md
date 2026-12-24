# Going live: website on the real database

The website now uses Supabase instead of sample data whenever `.env.local`
has `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. These steps finish the
setup. Steps 1 to 6 are done once; step 7 is the test run.

Run the `npx supabase ...` commands in PowerShell from the project folder.
Do the dashboard steps at supabase.com/dashboard, in the Fit-Tap project.

## 1. Wake the project and back it up

1. Open the project. If it says **Paused**, click **Restore project** and wait
   until it is running (a few minutes). Free projects pause after 1 week
   without activity.
2. Start Docker Desktop, then back up (see "Backups" in
   [schema-todo.md](schema-todo.md)):

   ```
   powershell -ExecutionPolicy Bypass -File scripts\backup.ps1
   ```

   It saves the database and the pictures to `Documents\FitTap-backups\<date_time>`.

## 2. Apply the new migration

```
npx supabase db push --remote
```

(Run it from the project folder. Newer Supabase CLI versions push to a local
test database unless you add `--remote`.)

It lists the migrations not applied yet. Answer `Y`.

- `20261210000000_owner_invites_and_view_as.sql`: owner invites, accepting
  an invite, and logging "View as gym".
- `20261210010000_google_access_requests.sql`: "Sign in with Google" with
  your approval (the `access_request` table and its three functions).
- `20261210020000_staff_invites.sql`: the owner adds staff by Google email;
  they get in on their first Google sign-in, without your approval.
- `20261210030000_notifications.sql`: the bell in the website, and a daily
  job at 8:00 AM Manila (`fittap-daily-notifications`).
- `20261210040000_reminders_push_scanner_alerts.sql`: renewal reminders,
  phone notifications (subscriptions), and a scanner-offline check every 10
  minutes (`fittap-scanner-offline`).
- `20261210050000_card_order_requests.sql`: owners order cards (quote, payment,
  timeline), plus the `card-designs` storage folder for logos.
- `20261210060000_payment_details_and_proof.sql`: your GCash/Maya details
  (Admin > Settings) and the receipt picture owners must upload when they pay
  for cards (`payment-proofs` storage folder).

- `20261210070000_storage_cleanup.sql`: deletes the photo FILE when a member
  is anonymized (roadmap #30), and every picture nothing uses anymore, daily
  at 3:00 AM Manila (`fittap-storage-cleanup`).

- `20261210080000_fittap_contact_details.sql`: your contact number, email
  and Facebook/Instagram/TikTok for gyms (Admin > Settings), shown to owners
  and staff on **Contact FitTap**.

After pushing, open **Admin > Settings** on the website (admin sidebar, below
Audit log; on a phone: More > Settings):

- **Your payment details**: your GCash and/or Maya number and account name.
  Until you do, owners see "FitTap has not added its GCash or Maya details
  yet" and cannot pay for cards.
- **Contact details for gyms** (all optional): contact number, email,
  Facebook page, Instagram, TikTok. A Facebook page with a simple name
  (facebook.com/yourpage) also gets a Messenger button.

**Picture cleanup (#30), once:**

1. Deploy the function that deletes the files:
   ```
   npx supabase functions deploy storage-cleanup --no-verify-jwt
   ```
   (If it fails with a certificate error, that is Avast checking the
   connection: add `--use-api` to bundle on Supabase's side instead.)
2. Supabase dashboard > **SQL Editor**, run once (your own project address,
   the same as `VITE_SUPABASE_URL`):
   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co', 'fittap_project_url');
   ```
3. Optional check the next day, in the SQL Editor:
   `select count(*) from public.storage_cleanup;` should be 0 (everything
   listed was deleted). Rows with `attempts` 5 and a `last_error` need a look.

Until steps 1 and 2 are done the files are only listed, not deleted; nothing
else breaks.

- `20261214000000_scanner_wifi.sql` and `20261214010000_scanner_wifi_grants.sql`:
  scanner Wi-Fi networks (#34-#36), and the grant that lets the website read
  the new scanner columns.
- `20261214020000_support_tickets.sql`: support tickets (#38), the
  `support-attachments` storage folder, automatic scanner-offline tickets
  (`fittap-support-tickets`, every 10 minutes) and the 1-year/2-year clean-up
  (`fittap-support-retention`, daily).
- `20261214030000_support_email.sql`: emails to you (#39), sent every minute
  when something is waiting (`fittap-send-email`). Set up step 10 as well.
- `20261214040000_support_chat.sql`: support chat (#37).
- `20261214050000_cron_secret.sql`: a random secret, made by the database and
  kept in Vault, that the timers send to `send-email` and `storage-cleanup`.
  Push it BEFORE deploying those two functions (they answer 401 without it).
  You do not set or copy anything.

To see the timers, run in the SQL Editor:
`select jobname, schedule from cron.job;`

## 3. Deploy the invite function

```
npx supabase functions deploy invite-owner --no-verify-jwt
```

`--no-verify-jwt` is correct: the function checks the login itself (it must
also answer the browser's preflight request, which carries no login). It
refuses anyone who is not an active platform admin. Supabase gives it the
service-role key automatically; nothing goes in the website.

## 4. Authentication settings (dashboard)

1. **Authentication > URL Configuration**
   - **Site URL**: `http://localhost:5173` for now (later: the real website
     address).
   - **Redirect URLs**: add `http://localhost:5173/**` and
     `http://localhost:5174/**` (later also `https://<your-website>/**`).
     Google sign-in and invite links only return to
     addresses on this list.
2. **Authentication > Sign In / Providers**: keep **"Allow new users to sign
   up" ON**. Google needs it to create the login of someone new. That login
   alone gives no access: the person waits on "Waiting for approval" and the
   database shows them nothing until you approve them (step 5). (Someone
   could also create a login without Google through Supabase's API; it would
   only add a request you can decline.)

## 5. Sign in with Google

Google is the only way to log in to the website. Do this once in Google,
then once in Supabase. The Google secret goes only
into Supabase, never into the website.

1. Go to **console.cloud.google.com**, create a project (for example
   "FitTap").
2. **APIs & Services > OAuth consent screen**: choose **External**, app name
   "FitTap", your Gmail as the support and developer contact. Scopes: only
   the basic ones (email, profile, openid). Save.
   - **Branding**: home page `https://<your-website>`, privacy policy
     `https://<your-website>/privacy`. Leave the logo empty: a logo needs
     Google's brand verification.
   - **Before real owners use it, click Publish app** (Google Auth Platform >
     Audience). While the app is in **Testing**, Google may refuse accounts
     that are not listed under **Test users**. Your approval in Access
     requests still decides who gets in.
3. **APIs & Services > Credentials > Create credentials > OAuth client ID**:
   - Application type: **Web application**, name "FitTap".
   - **Authorized redirect URIs**: the **Callback URL** that Supabase shows
     on its Google provider page, which looks like
     `https://<project-ref>.supabase.co/auth/v1/callback`.
   - Create, then copy the **Client ID** and **Client secret**.
4. In Supabase: **Authentication > Sign In / Providers > Google**: turn it
   on, paste the Client ID and Client secret, **Save**.

How it works from then on:

- **You** (the admin): "Continue with Google" with your Gmail logs you
  straight in. Supabase connects the Google sign-in to your existing account
  because the email is the same.
- **Anyone new**: after Google, they see **Waiting for approval**. You see
  them under **Access requests** in the admin area (and a reminder on the
  Overview). **Approve** them as owner or staff of a gym, or **Decline**.
  They click "Check again" (or come back later) and are in.
- **Google is the only way to log in** (no passwords). An email invite
  (Gyms > Add gym, Owners > Invite owner) logs the owner in once from the
  email; after that they use "Continue with Google", so invite the owner's
  **Google (Gmail) address**. Usually simpler: skip the invite and let the
  owner sign in with Google, then approve them.

## 6. Email sending (optional)

Not needed while everyone logs in with Google and you approve owners under
Access requests: the bell in the website shows the notifications. Email is
only used by "Invite owner" (Gyms > Add gym, Owners > Invite owner). Skip this
step until you want those invite emails.


Supabase's built-in email is only for testing: it sends just a few emails an
hour, and only to people in your Supabase **organization's team**. Real gym
owners will not get their invites until you add your own email service:

**Chosen: send through a Gmail account (free, no domain needed).**
Supabase supports Gmail's mail server directly. Use a separate Gmail made
for FitTap (for example `fittap.notifications@gmail.com`), not your personal
one, so its password and sending history stay apart.

1. In that Gmail's Google Account: **Security > 2-Step Verification**: turn
   it on (app passwords need it).
2. **Security > App passwords** (or myaccount.google.com/apppasswords):
   create one named "FitTap Supabase". Google shows a 16-letter password
   once. Do not share it, put it in the website, or paste it in a chat.
3. Supabase: **Authentication > Emails > SMTP Settings**: turn on custom
   SMTP and fill in:
   - Sender email: the FitTap Gmail address. Sender name: `FitTap`.
   - Host: `smtp.gmail.com`. Port: `587`.
   - Username: the FitTap Gmail address. Password: the app password.
   - Save.
4. **Authentication > Rate Limits**: "emails sent per hour" can stay at the
   default for now (about 30); raise it if invites get blocked.

Limits and trade-offs (check Google's current limits; they change): a free
Gmail account can send a few hundred emails a day, far more than FitTap
needs. Emails arrive from a gmail.com address instead of a FitTap address.
If FitTap grows, move to Brevo or Resend with your own domain later; only
these SMTP settings change.

Not chosen for now: Resend (free, but without your own domain it only sends
to your own address) and Brevo (free 300 a day, but sending "from" a Gmail
address through Brevo often lands in spam without your own domain).

## 7. Test run

Start the website (`npm run dev` in a VS Code terminal) and open the address
it prints.

1. **Log in** as the admin: **Continue with Google** with your Gmail. You
   should land on the admin Overview, with zeros (no gyms yet) and no
   "Testing as" bar.
2. **Gyms > Add gym**: your test gym. For the owner, use a second Google
   account of yours (added as a Google test user in step 5). If the invite
   email cannot be sent yet (step 6), the gym is still saved; that is fine.
3. In a private window, **Continue with Google** with that second account.
   - Invited and the email arrived: open the link in the email instead; it
     logs you in as the owner.
   - Otherwise you see **Waiting for approval**. In your admin window, open
     **Access requests** and **Approve** it as owner of the test gym. Back in
     the private window, click **Check again**.
4. As the owner: **Plans > Add plan** (for example Monthly, 30 days),
   **Settings** (gym name, walk-in price, privacy contact, a test QR code),
   **Register member** (take a photo), **Walk-in**, **Manual check-in**,
   **Renew**.
5. **Log out**, log in as the admin again:
   - **Scanners > Register scanner** for the test gym. Copy the token (shown
     once) into the scanner's `secrets.h`, or test it with part 3 of
     [testing-schema.md](testing-schema.md).
   - Tap a card on the scanner, then link it from the member's profile
     (**Link card > Tap on scanner**).
   - Open the gym, **View as gym**: everything is read-only, and the Audit
     log shows "view as started".
6. Back up again (step 1) once the test data looks right.

If something fails, the screen shows a short message; the details are in the
browser's console (F12 > Console). Send me both.

## 8. Phone notifications (pop-ups when FitTap is closed)

Do this before the first real gym (roadmap #31). The bell works without it,
but owners would only see notifications while FitTap is open. Keep every key
below out of chats and out of Git. If a deploy fails with a certificate error
(Avast), add `--use-api` to the deploy command.

1. **Make the keys** (once), in PowerShell in the project folder:
   ```
   npx web-push generate-vapid-keys
   ```
   It prints a **Public Key** and a **Private Key**.
2. **Make a webhook secret**: any long random text (40+ letters and digits),
   for example from a password generator.
3. **Give them to Supabase** (one line; put your own values in):
   ```
   npx supabase secrets set VAPID_PUBLIC_KEY=<public> VAPID_PRIVATE_KEY=<private> VAPID_SUBJECT=mailto:<your-email> PUSH_WEBHOOK_SECRET=<long-random-text>
   ```
4. **Deploy the sender**:
   ```
   npx supabase functions deploy send-push --no-verify-jwt
   ```
5. **Connect it to new notifications**: Supabase dashboard > **Database >
   Webhooks > Create a new hook**:
   - Name `send-push`, table `public.notification`, event **Insert**.
   - Type **Supabase Edge Functions**, function **send-push**, method POST.
   - HTTP header: add `x-push-secret` with the same long random text.
   - Create.
6. **Give the website the public key**: in `.env.local` and in **Vercel >
   Project > Settings > Environment Variables**, add
   `VITE_VAPID_PUBLIC_KEY` = the **public** key (never the private one).
   Redeploy on Vercel (Deployments > ... > Redeploy) and restart
   `npm run dev`.
7. **Turn it on per device**: open FitTap, tap the bell, **Turn on for this
   device**, and allow notifications.
   - Android (Chrome): works in the browser.
   - iPhone/iPad (iOS 16.4+): open FitTap in Safari, **Share > Add to Home
     Screen**, open FitTap from that icon, then turn it on there.

## 9. Scanner firmware 1.4.0

See [firmware/README.md](../firmware/README.md): get a token from **Admin >
Scanners > Register scanner**, put it in `secrets.h`, upload with Arduino
IDE. The website should then show the scanner **Online** with firmware
1.4.0. Scanner-offline alerts (bell) only start for scanners on 1.4.0 or
newer.

## 10. Support emails to yourself (#39)

FitTap emails you about new tickets, gym replies and chat messages through
Resend (free: 100 emails a day; FitTap stops at 90). Without your own domain
Resend only sends to **the address you signed up with**, so use that same
address in step 4.

1. Deploy the sender:
   ```
   npx supabase functions deploy send-email --no-verify-jwt
   ```
   `--no-verify-jwt` is needed because the database timer calls it without a
   login. Instead, every call must carry the timer's secret from Vault;
   any other call is refused (401) and sends nothing.
2. Sign up at **resend.com** with the email address that should receive the
   notifications. Then **API Keys > Create API Key**: name `FitTap`,
   permission **Sending access**. Copy the key (it is shown once).
3. Give it to Supabase, in PowerShell. Never paste the key in a chat or a file
   of the project:
   ```
   npx supabase secrets set RESEND_API_KEY=<your-key>
   ```
4. On the website: **Admin > Settings > Your email notifications**. Enter the
   same address as in step 2, **Save**, then **Send test email**. It arrives
   within about a minute (look in Spam the first time).
5. If it does not arrive, the log on that same screen shows why. "Failed" with
   a 403 usually means the address is not the one you signed up with.

## 11. Billing of the gyms (#33, 2026-12-24)

FitTap reminds owners before and after their due date, gives each gym one
7-day grace period, and can pause a late gym's scanners. Two switches in
**Admin > Settings > Billing of the gyms** control it. Both start **OFF**.

1. Deploy the new email sender (it writes the right footer for owner emails):
   ```
   npx supabase functions deploy send-email --no-verify-jwt
   ```
2. **Email owners** needs your own domain in Resend (without it, Resend only
   sends to your own address). In resend.com: **Domains > Add domain**, add
   the DNS lines it shows at your domain provider, wait for "Verified". Then
   set the sender, in PowerShell:
   ```
   npx supabase secrets set EMAIL_FROM="FitTap <billing@<your-domain>>"
   ```
   A domain has a yearly fee (check the price first), so this is "later". Until
   then leave Email owners OFF: owners still get the bell and the banner.
3. Test it: type a second address of yours in **Send a test owner email to**
   and tap **Send test email**. When it arrives, turn **Email owners** on.
4. **Pause automatically**: look at the list "Would be paused at the next
   run" under it. Record payments that are already paid first. Then turn it
   on. From then on, every morning at 8:00 AM a gym is paused on its stop
   date, and you get a bell and an email the day before.

## Switching back to sample data

Add `VITE_USE_SAMPLE_DATA=true` to `.env.local` and restart `npm run dev`.
The real project is then not contacted at all. Remove the line to go back.

## What is still sample-only or not built

See "Open: website" in [schema-todo.md](schema-todo.md).
