// secrets.h for the Wokwi simulator ONLY. In Wokwi, create a file named
// secrets.h and paste this in. Never use this on a real scanner.
#pragma once

// Wokwi's virtual Wi-Fi (gives the simulated ESP32 real internet).
#define WIFI_SSID     "Wokwi-GUEST"
#define WIFI_PASS     ""

// Your Supabase project address + /functions/v1/checkin
#define CHECKIN_URL   "https://<project-ref>.supabase.co/functions/v1/checkin"

// A TEST scanner's token: register a scanner named "Wokwi test" in
// FitTap Admin > Scanners, use its token here, and REVOKE it when you are done
// (this code runs on Wokwi's website).
#define SCANNER_TOKEN "<token of the Wokwi test scanner>"

// No NFC reader in Wokwi: type card IDs in the Serial Monitor instead.
#define SIMULATED_READER

// DIAGNOSIS ONLY: uncomment to skip the HTTPS certificate check, to find out
// whether ca_roots.h is the problem. Comment it out again afterwards.
// #define TEST_SKIP_CERT_CHECK
