import {
  ChartColumn,
  Coins,
  DoorOpen,
  Ellipsis,
  LayoutDashboard,
  LogOut,
  Nfc,
  Package,
  Receipt,
  RefreshCw,
  ScanLine,
  Settings,
  Tags,
  UserCog,
  Users,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  label: string
  to: string
  icon: LucideIcon
}

// Every menu entry is defined once here, so the phone and desktop menus use the
// same words and icons.
const dashboard: NavItem = { label: 'Dashboard', to: '/', icon: LayoutDashboard }
const checkins: NavItem = { label: 'Check-ins', to: '/checkins', icon: Nfc }
const members: NavItem = { label: 'Members', to: '/members', icon: Users }
const renew: NavItem = { label: 'Renew', to: '/renew', icon: RefreshCw }
const walkIn: NavItem = { label: 'Walk-in', to: '/walk-in', icon: DoorOpen }
const closing: NavItem = { label: 'Cash closing', to: '/closing', icon: Coins }
const reports: NavItem = { label: 'Reports', to: '/reports', icon: ChartColumn }
const plans: NavItem = { label: 'Plans', to: '/plans', icon: Tags }
const scanners: NavItem = { label: 'Scanners', to: '/scanners', icon: ScanLine }
const cardOrders: NavItem = { label: 'Cards', to: '/card-orders', icon: Package }
const staff: NavItem = { label: 'Staff', to: '/staff', icon: UserCog }
const settings: NavItem = { label: 'Settings', to: '/settings', icon: Settings }
const fittapPlan: NavItem = { label: 'FitTap plan', to: '/plan', icon: Receipt }
const more: NavItem = { label: 'More', to: '/more', icon: Ellipsis }

// Shown under the menu (desktop) and on the More screen (phone).
export const LOG_OUT_ITEM: NavItem = { label: 'Log out', to: '/logout', icon: LogOut }

// Desktop sidebar, top to bottom.
export const SIDEBAR_ITEMS: NavItem[] = [
  dashboard,
  checkins,
  members,
  renew,
  walkIn,
  closing,
  reports,
  plans,
  scanners,
  cardOrders,
  staff,
  settings,
  fittapPlan,
]

// Phone bottom bar.
export const TAB_ITEMS: NavItem[] = [checkins, members, renew, walkIn, more]

// Which gym tab to highlight for an address.
export function gymActiveTab(pathname: string): string | undefined {
  // On a phone the home page ("/") shows Check-ins.
  if (pathname === '/') return '/checkins'
  const inSection = (to: string) => pathname === to || pathname.startsWith(`${to}/`)
  // Pages opened from the More screen keep "More" highlighted.
  if (MORE_ITEMS.some((item) => inSection(item.to)) || inSection('/support')) return '/more'
  return TAB_ITEMS.find((item) => inSection(item.to))?.to
}

// The pages listed on the phone's More screen.
export const MORE_ITEMS: NavItem[] = [closing, reports, plans, scanners, cardOrders, staff, settings, fittapPlan]

// Pages only the gym owner sees (money, settings, staff accounts).
export const OWNER_ONLY_PATHS = [reports.to, settings.to, staff.to, fittapPlan.to]

// A menu without the owner-only pages, for staff.
export function forRole(items: NavItem[], isOwner: boolean): NavItem[] {
  return isOwner ? items : items.filter((item) => !OWNER_ONLY_PATHS.includes(item.to))
}
