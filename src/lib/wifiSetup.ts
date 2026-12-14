// Scanner Wi-Fi setup over Bluetooth (#34): the protocol shared with firmware
// 1.5.0 (firmware/gym_scanner_1_5), browser detection, the real Web Bluetooth
// client and a simulated scanner for sample data.
//
// Protocol (BLE GATT, the scanner advertises as "FitTap-XXXX" only in setup mode):
//   service      6f1c0001-8b6e-4b8e-9c3a-2f7d0b5e4a10
//   networks     ...0002  read     JSON [[ssid, rssi, secured(0|1)], ...] strongest
//                                  first, at most 8, under 512 bytes
//   credentials  ...0003  write    JSON {"s": ssid, "p": password}; needs an
//                                  ENCRYPTED, AUTHENTICATED link: writing it makes the
//                                  phone ask for the 6-digit code on the OLED (passkey)
//   status       ...0004  read, notify  idle | scanning | ready | trying | ok |
//                                  wrong_password | not_found | failed | code_ok | code_wrong
//   command      ...0005  write    "scan" | "cancel"
//   code         ...0006  write    6 digits (fallback check only; the password still
//                                  needs the encrypted link, decided 2026-12-14)
// "ok" means the scanner joined the network, saved it as its "local" network
// and will restart into normal mode.

export const BLE_SERVICE = '6f1c0001-8b6e-4b8e-9c3a-2f7d0b5e4a10'
const uuid = (n: number) => `6f1c000${n}-8b6e-4b8e-9c3a-2f7d0b5e4a10`
export const BLE_NETWORKS = uuid(2)
export const BLE_CREDENTIALS = uuid(3)
export const BLE_STATUS = uuid(4)
export const BLE_COMMAND = uuid(5)
export const BLE_CODE = uuid(6)
export const BLE_NAME_PREFIX = 'FitTap-'

export interface ScannedNetwork {
  ssid: string
  rssi: number // dBm
  secured: boolean
}

export type WifiResult = 'ok' | 'wrong_password' | 'not_found' | 'failed'

// One connected scanner in setup mode.
export interface ScannerSetupLink {
  name: string // "FitTap-7A3C"
  scan(): Promise<ScannedNetwork[]>
  // Sends the network; resolves with what the scanner found when it tried it.
  sendWifi(ssid: string, password: string, onStatus?: (status: string) => void): Promise<WifiResult>
  // Fallback only: checks the code shown on the OLED. Returns true when right.
  sendCode(code: string): Promise<boolean>
  disconnect(): void
}

// Raised when the phone could not pair securely (no code prompt, or it was
// cancelled): the website then shows the code box / FitTap-Setup page instead.
export class PairingFailed extends Error {}

// ---------- Can this browser use Bluetooth? ----------

export type BluetoothSupport =
  | 'yes'
  | 'iphone' // every browser on iPhone/iPad uses Safari's engine: no Web Bluetooth
  | 'browser' // Safari on a Mac, Firefox, or an old browser
  | 'off' // the API exists but there is no Bluetooth (or it is turned off)

export function isIPhone(): boolean {
  const ua = navigator.userAgent
  // iPadOS 13+ says "Macintosh" but has touch.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
}

export async function bluetoothSupport(): Promise<BluetoothSupport> {
  if (isIPhone()) return 'iphone'
  const bluetooth = webBluetooth()
  if (!bluetooth || !window.isSecureContext) return 'browser'
  try {
    return (await bluetooth.getAvailability()) ? 'yes' : 'off'
  } catch {
    return 'off'
  }
}

// ---------- Real Web Bluetooth ----------

// The parts of the Web Bluetooth API used here (not in TypeScript's DOM types).
interface BleCharacteristic extends EventTarget {
  value?: DataView
  readValue(): Promise<DataView>
  writeValueWithResponse(data: BufferSource): Promise<void>
  startNotifications(): Promise<BleCharacteristic>
}
interface BleService {
  getCharacteristic(uuid: string): Promise<BleCharacteristic>
}
interface BleServer {
  connected: boolean
  connect(): Promise<BleServer>
  disconnect(): void
  getPrimaryService(uuid: string): Promise<BleService>
}
interface BleDevice {
  name?: string
  gatt?: BleServer
}
interface WebBluetooth {
  getAvailability(): Promise<boolean>
  requestDevice(options: {
    filters: { namePrefix: string }[]
    optionalServices: string[]
  }): Promise<BleDevice>
}

function webBluetooth(): WebBluetooth | undefined {
  return (navigator as Navigator & { bluetooth?: WebBluetooth }).bluetooth
}

const text = (view: DataView) => new TextDecoder().decode(view)
const bytes = (value: string) => new TextEncoder().encode(value)

// Opens Chrome's device picker; the owner picks the FitTap-XXXX whose code is
// on the OLED. Must be called from a tap/click.
export async function connectBluetooth(): Promise<ScannerSetupLink> {
  const bluetooth = webBluetooth()
  if (!bluetooth) throw new Error('This browser cannot use Bluetooth.')
  const device = await bluetooth.requestDevice({
    filters: [{ namePrefix: BLE_NAME_PREFIX }],
    optionalServices: [BLE_SERVICE],
  })
  const server = await device.gatt!.connect()
  const service = await server.getPrimaryService(BLE_SERVICE)
  const [networks, credentials, status, command, code] = await Promise.all(
    [BLE_NETWORKS, BLE_CREDENTIALS, BLE_STATUS, BLE_COMMAND, BLE_CODE].map((u) =>
      service.getCharacteristic(u),
    ),
  )
  await status.startNotifications()

  // Resolves with the next status that matches.
  function waitFor(wanted: string[], onStatus?: (s: string) => void, ms = 40_000) {
    return new Promise<string>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        status.removeEventListener('characteristicvaluechanged', listen)
        reject(new Error('The scanner did not answer. Is it still in setup mode?'))
      }, ms)
      function listen() {
        const s = status.value ? text(status.value) : ''
        onStatus?.(s)
        if (wanted.includes(s)) {
          window.clearTimeout(timer)
          status.removeEventListener('characteristicvaluechanged', listen)
          resolve(s)
        }
      }
      status.addEventListener('characteristicvaluechanged', listen)
    })
  }

  return {
    name: device.name ?? 'FitTap scanner',
    async scan() {
      const done = waitFor(['ready'], undefined, 20_000)
      await command.writeValueWithResponse(bytes('scan'))
      await done
      const list = JSON.parse(text(await networks.readValue())) as [string, number, number][]
      return list.map(([ssid, rssi, secured]) => ({ ssid, rssi, secured: secured === 1 }))
    },
    async sendWifi(ssid, password, onStatus) {
      const done = waitFor(['ok', 'wrong_password', 'not_found', 'failed'], onStatus)
      try {
        // The phone asks for the OLED code here (passkey pairing).
        await credentials.writeValueWithResponse(bytes(JSON.stringify({ s: ssid, p: password })))
      } catch (problem) {
        throw new PairingFailed(problem instanceof Error ? problem.message : String(problem))
      }
      return (await done) as WifiResult
    },
    async sendCode(value) {
      const done = waitFor(['code_ok', 'code_wrong'], undefined, 10_000)
      await code.writeValueWithResponse(bytes(value))
      return (await done) === 'code_ok'
    },
    disconnect() {
      if (server.connected) server.disconnect()
    },
  }
}

// ---------- Simulated scanner (sample data only) ----------

// Behaves like a scanner in setup mode, so the flow can be clicked through
// without hardware. Its OLED code is 123456. The password "wrongpass" is
// "wrong"; a network named "Out of range" is "not found".
export const SIMULATED_CODE = '123456'

export function simulatedScanner(): ScannerSetupLink {
  const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms))
  return {
    name: 'FitTap-7A3C (simulated)',
    async scan() {
      await wait(900)
      return [
        { ssid: 'Iron Republic WiFi', rssi: -52, secured: true },
        { ssid: 'Ramil’s iPhone', rssi: -60, secured: true },
        { ssid: 'AndroidAP_4F21', rssi: -67, secured: true },
        { ssid: 'PLDTHOMEFIBRa3b1', rssi: -78, secured: true },
        { ssid: 'Cafe Free WiFi', rssi: -84, secured: false },
      ]
    },
    async sendWifi(ssid, password, onStatus) {
      onStatus?.('trying')
      await wait(1500)
      if (ssid === 'Out of range') return 'not_found'
      if (password === 'wrongpass') return 'wrong_password'
      return 'ok'
    },
    async sendCode(value) {
      await wait(400)
      return value === SIMULATED_CODE
    },
    disconnect() {},
  }
}

// Signal strength in words, for people (dBm from the scanner).
export function signalWords(rssi: number | null | undefined): string {
  if (rssi == null) return ''
  if (rssi >= -60) return 'strong signal'
  if (rssi >= -70) return 'good signal'
  if (rssi >= -80) return 'weak signal'
  return 'very weak signal'
}
