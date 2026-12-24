import {
  Ellipsis,
  History,
  LayoutDashboard,
  LifeBuoy,
  MessageSquare,
  Package,
  Receipt,
  ScanLine,
  Settings,
  Store,
  UserCheck,
  UserRound,
  Wallet,
} from 'lucide-react'
import type { NavItem } from './navItems'

const overview: NavItem = { label: 'Overview', to: '/admin', icon: LayoutDashboard }
const income: NavItem = { label: 'Income', to: '/admin/income', icon: Wallet }
const gyms: NavItem = { label: 'Gyms', to: '/admin/gyms', icon: Store }
const owners: NavItem = { label: 'Owners', to: '/admin/owners', icon: UserRound }
const access: NavItem = { label: 'Access requests', to: '/admin/access', icon: UserCheck }
const scanners: NavItem = { label: 'Scanners', to: '/admin/scanners', icon: ScanLine }
const orders: NavItem = { label: 'Card orders', to: '/admin/card-orders', icon: Package }
const receipts: NavItem = { label: 'Payments to check', to: '/admin/receipts', icon: Receipt }
const audit: NavItem = { label: 'Audit log', to: '/admin/audit', icon: History }
const settings: NavItem = { label: 'Settings', to: '/admin/settings', icon: Settings }
const tickets: NavItem = { label: 'Tickets', to: '/admin/tickets', icon: LifeBuoy }
const support: NavItem = { label: 'Support chat', to: '/admin/support', icon: MessageSquare }
const more: NavItem = { label: 'More', to: '/admin/more', icon: Ellipsis }

export const ADMIN_SIDEBAR_ITEMS: NavItem[] = [
  overview,
  income,
  receipts,
  gyms,
  owners,
  access,
  scanners,
  orders,
  tickets,
  support,
  audit,
  settings,
]
export const ADMIN_TAB_ITEMS: NavItem[] = [
  overview,
  gyms,
  scanners,
  { ...orders, label: 'Orders' }, // shorter on the phone tab bar
  more,
]
export const ADMIN_MORE_ITEMS: NavItem[] = [receipts, income, tickets, support, owners, access, audit, settings]

export function adminActiveTab(pathname: string): string | undefined {
  if (pathname === '/admin') return '/admin'
  if (ADMIN_MORE_ITEMS.some((item) => pathname.startsWith(item.to))) return more.to
  return ADMIN_TAB_ITEMS.slice(1).find((item) => pathname.startsWith(item.to))?.to
}
