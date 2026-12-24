// Firmware 1.6.0: copy this file to secrets.h (same folder) and fill it in.
// One secrets.h for every scanner: each scanner gets its own token on the
// FitTap-Setup page, so the same program goes on every scanner.
// secrets.h is in .gitignore: it is never uploaded to GitHub.
#pragma once

// Your Supabase project address + /functions/v1/checkin
#define CHECKIN_URL   "https://<project-ref>.supabase.co/functions/v1/checkin"
// OPTIONAL in 1.6.0: leave it out. The token shown ONCE in FitTap Admin >
// Scanners is pasted on the scanner's FitTap-Setup page instead and kept in
// the scanner's flash. Only if you remove the "//" below does this token
// work as a fallback, while the flash has no token (the old way, 1.5.0).
// #define SCANNER_TOKEN "<token from FitTap Admin>"

// OPTIONAL: a first network, tried LAST (after the network set in
// setup mode and the website's list). Leave these two lines out and the
// scanner starts in Wi-Fi setup mode instead, where the owner picks the
// network on the spot. 2.4 GHz networks only.
// #define WIFI_SSID     "YourWiFiName"
// #define WIFI_PASS     "YourWiFiPassword"

// OPTIONAL: build without Bluetooth (setup mode then only has the
// FitTap-Setup page). Only if memory or flash runs short.
// #define FITTAP_NO_BLE

// ===== TESTING ONLY - OFF by default. Never use this at a gym. =====
// Makes the scanner hang on purpose 1 minute after starting, to prove that the
// watchdog restarts it (hardware-test-guide.md, C8). Switch it on by removing
// the "//" below; put the "//" back and upload again right after the test.
// #define FITTAP_TEST_HANG
