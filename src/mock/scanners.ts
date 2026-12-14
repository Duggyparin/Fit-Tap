import type { GymWifiNetwork, Scanner } from '../types'
import { GYM_ID } from './gym'
import { minutesAgo, mockId } from './helpers'

export const FRONT_DOOR_ID = mockId(21)
export const BACK_DOOR_ID = mockId(22)

export const scanners: Scanner[] = [
  {
    scanner_id: FRONT_DOOR_ID,
    gym_id: GYM_ID,
    scanner_name: 'Front door',
    firmware_version: '1.5.0',
    last_seen_at: minutesAgo(1), // online
    status: 'active',
    hardware_status: 'at_gym',
    is_default: true,
    // Has the latest network list and is on the gym Wi-Fi.
    wifi_version_applied: 1,
    wifi_ssid: 'Iron Republic WiFi',
    wifi_rssi: -58,
    local_ssid: null,
    forget_local: false,
    heap_min: 152_400,
    uptime_s: 86_400,
  },
  {
    scanner_id: BACK_DOOR_ID,
    gym_id: GYM_ID,
    scanner_name: 'Back door',
    firmware_version: '1.5.0',
    last_seen_at: minutesAgo(180), // offline: last seen 3 hours ago
    status: 'active',
    hardware_status: 'at_gym',
    is_default: false,
    // Was set up on the owner's hotspot in setup mode.
    wifi_version_applied: 1,
    wifi_ssid: 'Ramil’s iPhone',
    wifi_rssi: -71,
    local_ssid: 'Ramil’s iPhone',
    forget_local: false,
    heap_min: 149_800,
    uptime_s: 3_600,
  },
]

// The gym's network list (#35). Passwords never reach the website.
export const wifiNetworks: GymWifiNetwork[] = [
  {
    network_id: mockId(31),
    gym_id: GYM_ID,
    position: 1,
    ssid: 'Iron Republic WiFi',
    has_password: true,
    updated_at: minutesAgo(60 * 24 * 3),
  },
  {
    network_id: mockId(32),
    gym_id: GYM_ID,
    position: 2,
    ssid: 'Ramil’s iPhone',
    has_password: true,
    updated_at: minutesAgo(60 * 24 * 3),
  },
]
