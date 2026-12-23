// When the owner's "access ending soon" banner shows (decided 2026-12-22).
// No imports, so it can be tested on its own.

// After the owner closes the banner, it comes back the next day while this
// many days or fewer are left.
export const ACCESS_BANNER_DAYS = 7

// daysLeft: until the end date. closedOn: the Manila date the owner closed
// this notice, or null. today: the Manila date now (YYYY-MM-DD).
export function showAccessBanner(daysLeft: number, closedOn: string | null, today: string): boolean {
  if (!closedOn) return true // never closed
  if (closedOn === today) return false // closed today: not again today
  return daysLeft <= ACCESS_BANNER_DAYS // closed earlier: back when the end is near
}
