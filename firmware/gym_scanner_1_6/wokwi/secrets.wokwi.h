// secrets.h for the Wokwi simulator ONLY (firmware 1.6.0). In Wokwi, create
// a file named secrets.h and paste this in. Never use this on a real scanner.
#pragma once

// Wokwi's virtual Wi-Fi (gives the simulated ESP32 real internet). Tried
// last, after the networks in flash (add test networks with !add / !local).
#define WIFI_SSID     "Wokwi-GUEST"
#define WIFI_PASS     ""

// Your Supabase project address + /functions/v1/checkin
#define CHECKIN_URL   "https://<project-ref>.supabase.co/functions/v1/checkin"

// A TEST scanner's token: register a scanner named "Wokwi test" in
// FitTap Admin > Scanners, use its token here, and REVOKE it when you are done.
// In 1.6.0 this is optional: leave it as it is (not a valid token) and type
// "!token <token>" in the Serial Monitor instead, like the setup page.
#define SCANNER_TOKEN "<token of the Wokwi test scanner>"

// No NFC reader in Wokwi: type card IDs (and !commands) in the Serial Monitor.
#define SIMULATED_READER

// Wokwi is too slow for the HTTPS certificate check; skip it here ONLY.
#define TEST_SKIP_CERT_CHECK

// Wokwi does not simulate Bluetooth or a Wi-Fi access point; build without
// Bluetooth so the sketch fits and starts quickly in the simulator.
#define FITTAP_NO_BLE
