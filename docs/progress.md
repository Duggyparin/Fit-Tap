# Progress

Frontend build with mock data. All parts are done.

- [x] Part 1: Members list, member profile, manual check-in (`c98f552`)
- [x] Part 2: Register member (`7ef20a1`)
- [x] Part 3: Link card (`b26a837`)
- [x] Part 4: Renew (`4a916fe`)
- [x] Part 5: Walk-in (`63f55db`)
- [x] Part 6: Dashboard (`d2559cf`)
- [x] Part 7: Reports (`44edfe1`)
- [x] Part 8: Plans, Scanners, Staff, Settings, Card orders, More, Login (`8a9cce1`)
- [x] Part 9: Final pass (`8e1eb90`)
- [x] Part 10a: Platform admin: overview, gyms, subscription, owners (`2512119`)
- [x] Part 10b: Platform admin: scanners, card orders, audit log, view as (`482938d`)
- [x] Part 11: QR codes, privacy notice, feedback, anonymize member, pricing (roadmap #27, #22, #24, #23 minimal, #3, #1) (`54749b4`)

## Database

- [x] Schema upgrade: one migration, check-in function with heartbeat, rules check (roadmap #11, server side of #28, #12, #15) (`5298167`, `ff5f0cd`)
- [x] Applied to the Fit-Tap project, rules check 30 of 30, platform admin account, first backup (`f3f9738`, 2026-11-26)

## Website on Supabase

- [x] Real login, every screen on the real database, owner invites (function + migration written), Google-only login with admin approval, suspension banner (2026-12-10, not committed yet). Setup and test steps: [go-live.md](go-live.md).

Next: the go-live steps (migration, invite function, Auth settings, email), then the test run on the real project.

Decisions are in [decisions.md](decisions.md); database changes still needed are in
[schema-todo.md](schema-todo.md).
