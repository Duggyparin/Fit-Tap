# FitTap

Gym check-in and membership system for small gyms in the Philippines. Members
tap an NFC card at the door; a scanner (ESP32 + PN532) asks the server whether
they may enter. Owners and staff run members, renewals, payments and reports on
a mobile-first website. Website: React 19 + Vite + TypeScript + Tailwind 4;
database, login and server functions: Supabase.

## Start here

| File | What it is |
|---|---|
| [docs/FitTap-Complete.md](docs/FitTap-Complete.md) ([PDF](docs/FitTap-Complete.pdf)) | The whole project in one document: status, rules, every screen, table and function, firmware, hardware, open tasks, commands, problems, costs |
| [docs/HANDOVER.md](docs/HANDOVER.md) | Status tables, gaps, release steps |
| [docs/remaining-tasks.md](docs/remaining-tasks.md) | Everything left, in order, with checkboxes |
| [CLAUDE.md](CLAUDE.md) | Rules for AI assistants (also `.github/copilot-instructions.md`) |
| [docs/roadmap.md](docs/roadmap.md) / [docs/decisions.md](docs/decisions.md) | The plan and why things are built this way |

## Commands (PowerShell, in this folder)

```powershell
npm install                                    # once
$env:VITE_USE_SAMPLE_DATA = 'true'; npm run dev  # sample data, does not touch live
npm run lint
npm run build                                  # type-check + build
node scripts/build-pdf.mjs docs/FitTap-Complete.md   # rebuild the handover PDF (needs Chrome or Edge)
```

Live mode needs a `.env.local` (copy `.env.example`; never commit it). The
repository is public: never put keys, tokens or passwords in it.
