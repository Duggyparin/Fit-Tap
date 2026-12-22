# Multiple branches per owner (#25): plan

Status: **plan only** (written 2026-12-23). Moved from Ideas to Wave 3.
Build it later on its own branch **`multi-branch`**, created from `main`
**after** `redesign-and-notices` is merged. Nothing here is built yet.

## 1. What the owner gets

- One Google login for several gyms ("branches"), for example "Iron Republic
  CDO" and "Iron Republic Iligan".
- A **branch switcher** in the top bar (owner only), showing the branch name.
  Everything on screen is for the chosen branch: check-ins, members, renew,
  reports, settings, staff, scanners, card orders, Wi-Fi.
- **Reports > All branches**: totals per branch side by side (income,
  check-ins, active members, expiring), plus a sum. Read-only, owner only.
- Each branch stays a full, separate gym: its own members, plans, prices,
  scanners, staff, QR codes, settings and FitTap bill.

What stays the same:
- **Staff** belong to one branch only (no switcher).
- **Scanners** belong to one branch (the `checkin` Edge Function is not
  affected: it finds the gym from the scanner token).
- **Members and cards** belong to one branch. A member who trains at two
  branches is registered twice (two cards, or one card per branch). Shared
  members across branches is a separate, later decision.
- **Billing**: one FitTap bill per branch (each `gym` row keeps its own fee,
  due date and status). A combined invoice is "later".

## 2. Main design choice: the "current branch" stays in `app_user.gym_id`

Today every rule asks "which gym is this person in?" through
`app_user.gym_id`:
- 29 row-security rules use `my_gym_id()`;
- 46 role checks call `require_gym_writer()` / `require_gym_reader()`, which
  return the `app_user` row with its `gym_id`;
- the storage rules (member photos, QR codes, card designs, receipts,
  support pictures) use `my_gym_id()` for the folder name;
- 26 tables have a `gym_id` column.

**Plan:** keep `app_user.gym_id` as the owner's *current* branch, and add a
list of the branches the owner may switch to. Switching changes
`app_user.gym_id` in one checked database function. Then all 29 rules, 46
checks and the storage rules keep working **unchanged**, which keeps the
security risk small.

Rejected alternative: a branch id in every request (a header or a JWT
claim). It would mean rewriting every rule and every function, and a
mistake in any one of them would leak data between branches.

Known side effect: the current branch is per account, not per device. If the
owner switches on the phone, the laptop shows the new branch after its next
reload. The top bar always shows the branch name, so this is visible. (A
per-device branch would need the rejected alternative.)

## 3. Database (one migration)

1. Table **`owner_gym`** (`user_id`, `gym_id`, `added_at`, `added_by`), primary
   key (user_id, gym_id). RLS on: the owner reads their own rows, the admin
   reads all; no direct writes (revoke/grant pattern).
2. Fill it from today's owners: one row per owner and their `gym_id`.
3. **`switch_branch(p_gym_id)`**: the caller must be an active owner with an
   `owner_gym` row for that gym. Updates `app_user.gym_id`, logs
   `branch_switched` in the *new* branch's `gym_audit_log`. Error words:
   `not_your_branch`.
4. **`admin_add_branch(p_owner_user_id, p_gym_id)`** / **`admin_remove_branch`**:
   the admin links an existing gym to an owner (the admin still approves every
   gym). Logs to `audit_log`. A gym may have more than one owner already;
   removing the owner's *current* branch moves them to another of their
   branches first; removing the last one is refused (`last_branch`).
5. **`owner_branches_summary(p_from, p_to)`**: owner only; for every gym in
   the caller's `owner_gym` list: income, check-ins, active members, expiring
   in 7 days (worked out in SQL, Manila days). Reads across branches, so it
   must check `owner_gym` itself and never trust a parameter.
6. Notifications and the access-notice banner: today they go to the owners of
   a gym through `app_user.gym_id`. Change them to use `owner_gym`, so an
   owner gets the bell for every branch (with the branch name in the title).
7. `require_gym_writer()` / `require_gym_reader()`: no change. Suspension is
   per branch, as now.

## 4. Edge Functions

- **invite-owner**: today an email that already has an account is refused
  (`email_taken`). New: if that account is an **owner**, offer "Add as a
  branch to this owner" (calls `admin_add_branch`; no new invite email). Staff
  or admin emails are still refused.
- **checkin**, **send-push**, **send-email**, **storage-cleanup**: no change
  (send-push reads notifications, which already carry a user id).

## 5. Website

- `live.ts`: load `owner_gym` (optional table). After `switch_branch`, call
  `loadAll()` again (the same reload as after every save), and clear cached
  photo/QR links.
- `data.ts`: `useBranches()`, `switchBranch(gymId)`, `useBranchesSummary(range)`;
  sample mode: give the sample owner a second gym from `src/mock/platform.ts`.
- **Top bar** (AppShell): branch name becomes a button for owners with 2+
  branches; it opens a list (44 px rows, works at 375 px). Staff see the name
  only.
- **Reports**: a new "All branches" panel at the top for owners with 2+
  branches.
- **Admin > Gyms / gym page**: show the owner's other branches; an "Add a
  branch for this owner" action; the owner's name links to all their gyms.
- **Admin owner invite** dialog: the "already an owner" choice from section 4.
- Errors: `not_your_branch`, `last_branch` in `errors.ts`.

## 6. Tests

`supabase/tests/rules_check.sql`, new section:
- Owner with branches 1 and 2: after `switch_branch(2)`, reads only branch 2
  rows in every table (members, payments, check-ins, plans, scanners, cards,
  storage objects); writes land in branch 2.
- **Staff of branch 1 see nothing of branch 2** (every table, every report
  function, storage), and cannot call `switch_branch`.
- `switch_branch` to a gym not in `owner_gym` is refused, also for an owner
  of a different gym; the admin's View as gym keeps working.
- `owner_branches_summary` returns only the caller's branches, and a staff
  member gets `not_allowed`.
- Suspended branch 2 does not block writes in branch 1.
- The scanner of branch 1 still checks in only branch 1 members.
Browser checks: the switcher at 375 px, the reload after switching, the "All
branches" totals equal the sum of each branch's Reports page.

## 7. Order of work (when it is built)

1. Merge `redesign-and-notices` into `main`; push its migrations live.
2. `git switch -c multi-branch main`.
3. Migration + rules check on a local copy (backup first).
4. Website: data layer, switcher, All branches, admin screens, sample data.
5. invite-owner change, deployed to a local stack first.
6. Hand test on phones; then push live (backup, `db push`, rules check).

Effort guess: 2-3 working days. No new paid service.

## 8. Open questions for the owner of FitTap

- Should one member be able to use one card at every branch of the same
  owner? (Not in this plan: it would change the `checkin` function and the
  "UIDs unique everywhere / other_gym" rule.)
- One bill for all branches, or a discount for the second branch?
- Can a branch manager (staff) see the "All branches" report? (Plan: no.)
