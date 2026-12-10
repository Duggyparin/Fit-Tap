// Copy this file to secrets.h (same folder) and fill in your own values.
// secrets.h is in .gitignore: it is never uploaded to GitHub.
#pragma once

#define WIFI_SSID     "YourWiFiName"        // 2.4 GHz network only
#define WIFI_PASS     "YourWiFiPassword"
// Your Supabase project address + /functions/v1/checkin
#define CHECKIN_URL   "https://<project-ref>.supabase.co/functions/v1/checkin"
// The token shown ONCE in FitTap Admin > Scanners > Register scanner
// (or Rotate token). Paste it exactly; it is about 48 letters and digits.
#define SCANNER_TOKEN "<token from FitTap Admin>"
