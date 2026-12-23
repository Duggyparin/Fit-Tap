# FitTap design spec

The look of the website, from the reference
`design/fittap-redesign/fittap-redesign-preview.html` (2026-12-22). Copy the
look only: never its code or its sample names.

**Rule:** a redesign changes how things look, never what they do. Same
routes, same buttons, same data, same wording unless it was unclear.

## Colors

Every color is a token in the `@theme` block of `src/index.css`. Components
use the token class (`bg-success-soft`), never a hex value.

| Token | Hex | Used for |
|---|---|---|
| `navy` | #14213D | Phone top bar, desktop sidebar, headings |
| `navy-text` | #CBD5E1 | Quiet text on navy |
| `primary` | #2563EB | Main buttons, the active tab, selected chips, links |
| `primary-hover` | #1D4ED8 | Main button pressed; initials text |
| `primary-soft` | #DBEAFE | Initials circle |
| `page` | #F7F8FA | Page background |
| `card` | #FFFFFF | Cards, inputs, the bottom tab bar |
| `line` | #E5E7EB | Card and input borders, dividers |
| `ink` | #111827 | Body text |
| `ink-muted` | #6B7280 | Small grey text (times, hints) |
| `success` / `success-soft` / `success-text` | #16A34A / #DCFCE7 / #166534 | Allowed, Active, Paid |
| `danger` / `danger-soft` / `danger-text` | #DC2626 / #FEE2E2 / #991B1B | Denied, Expired, Overdue |
| `warning` / `warning-soft` / `warning-text` | #F59E0B / #FEF3C7 / #92400E | Expiring, Ending soon |
| `neutral-soft` / `neutral-text` | #F1F5F9 / #334155 | Frozen, Unknown, Inactive |

## Status badges

A badge **always has a color, a word and an icon**. Color is never the only
signal. Shape: fully rounded, 12 px text, semibold, 3 × 9 px padding.

| Tone | Background | Text and icon | Examples |
|---|---|---|---|
| success | `success-soft` | `success-text` | ✓ Allowed, ✓ Active, Paid, Online |
| danger | `danger-soft` | `danger-text` | ✕ Denied/Expired, Overdue, Offline |
| warning | `warning-soft` | `warning-text` | ⚠ Expiring, "3 days left", Ending soon |
| muted | `neutral-soft` | `neutral-text` | Frozen, Unknown card, Inactive, Trial |

The wording and icon of each status stay in `src/lib/status.ts`. The
`Badge` component only draws them.

## Card

- White (`bg-card`), 1 px `border-line`, 12 px corners (`rounded-xl`).
- Padding 12 px on phones, 16 px from `lg`.
- A list row is a card: initials or photo (44 px circle) left, name
  (semibold) and one grey line in the middle, the badge on the right.
- Lists are a stack of separate cards with 8 to 10 px between them.

## Button

- At least 44 px high (`min-h-11`), 12 px corners, semibold 14 px text.
- **Primary:** `bg-primary`, white text. One per screen part: the main action.
- **Secondary:** white, `border-line`, `ink` text.
- **Full width** for the final action of a form on phones (for example
  "Confirm renewal"), 48 px high.
- Disabled: 50% opacity. Busy: a spinner replaces the icon.

## Inputs and choices

- 44 px or higher, white, `border-line`, 10 px corners, a label above every
  field. Focus: `border-primary`.
- Search: an input with a search icon inside.
- **Filter chips:** rounded, 44 px high. Selected: `bg-primary`, white.
- **Segmented choice** (Cash / GCash / Maya): one bordered row, the chosen
  part `bg-primary` with white text.
- **Choice card** (a plan): a card; chosen = 2 px `border-primary`.

## Banner

For a notice at the top of a screen (for example "Your FitTap access ends
soon").

- Tone colors: `warning-soft` background, 1 px `warning` border,
  `warning-text` text. Danger and info use their own soft/text pair.
- Icon and a bold title on the first line, then one or two short lines.
- Optional buttons below (44 px). A close button (44 px) on the right if it
  can be closed.

## Phone layout (below `lg`, designed at 390 px)

- **Top bar:** navy, white text, at least 56 px: the gym's name on the left,
  the bell on the right.
- **Page:** `bg-page`, 16 px side padding, 10 to 16 px between parts. The
  page title (24 px, bold, navy) starts the page.
- **Bottom tab bar:** white, 1 px top border, 5 tabs (Check-ins, Members,
  Renew, Walk-in, More). Icon 22 px above a 12 px label, each tab 44 px+
  wide and 64 px high. Active tab: `primary` and semibold. Others:
  `ink-muted`. A red dot shows something waiting.
- Content never hides behind the tab bar or the iPhone home bar.

## Desktop layout (`lg` and up)

- **Sidebar:** navy, 220 to 256 px wide, the FitTap name at the top. Items
  44 px high with an icon and a label. Active item: `bg-primary`, white text.
  Others: `navy-text`.
- **Top bar:** white, search on the left, the bell and the user on the right.
- **Page:** 32 px padding. Lists may become tables: white, `border-line`,
  grey column headings.

## Spacing and type

- Spacing steps: 4, 8, 12, 16, 24, 32 px.
- Text: 14 px body (`text-sm` for secondary lines), 12 px badges and tab
  labels, 18 px card titles, 24 px page titles.
- Font: the system font (no web font download).

## Tap targets and access

- **Everything you can tap is at least 44 × 44 px.**
- Every field has a label. Icons that act alone have an `aria-label`.
- Text contrast at least 4.5 : 1 (all pairs above pass).
- Works at 375 px wide (small iPhones) without sideways scrolling.
