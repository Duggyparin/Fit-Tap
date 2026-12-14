#!/usr/bin/env bash
# curl tests for the check-in Edge Function's Wi-Fi requests (#34-#36).
#
# Use a TEST scanner's token (Admin > Scanners > Register scanner), never a
# real gym's, and revoke it afterwards. Run in Git Bash:
#
#   URL=https://<project-ref>.supabase.co/functions/v1/checkin \
#   TOKEN=<test scanner token> bash supabase/tests/checkin_wifi_curl.sh
#
# What to expect is written above each request. Last run 2026-12-14 against
# a local copy (all as expected).

URL=${URL:?set URL to the checkin function address}
TOKEN=${TOKEN:?set TOKEN to a test scanner token}

post() {
  curl -s -w '  [HTTP %{http_code}]' -X POST "$URL" \
    -H 'Content-Type: application/json' -H "x-scanner-token: $1" -d "$2"
  echo
}

echo "1. Heartbeat like firmware 1.4.0 -> 200, ok:true, wifi_version and forget_local present"
post "$TOKEN" '{"type":"heartbeat","firmware":"1.4.0"}'

echo "2. Heartbeat like 1.5.0 with Wi-Fi status -> 200; Admin > Scanners then shows the network"
post "$TOKEN" '{"type":"heartbeat","firmware":"1.5.0","wifi_version":0,"wifi_ssid":"Test network","wifi_rssi":-61,"local_ssid":"","heap_min":151000,"uptime":120}'

echo "3. wifi_config -> 200, {version, networks:[{ssid,password}]} for THIS scanner's gym only"
post "$TOKEN" '{"type":"wifi_config"}'

echo "4. wifi_config with a wrong token -> 401 unauthorized"
post "wrong-token" '{"type":"wifi_config"}'

echo "5. Malformed status fields -> 200 (ignored, earlier values kept)"
post "$TOKEN" '{"type":"heartbeat","firmware":"1.5.0","wifi_rssi":"strong","heap_min":-5}'

echo "6. Unknown request type -> 400 bad_request"
post "$TOKEN" '{"type":"reboot"}'

echo "7. No token -> 401 unauthorized"
curl -s -w '  [HTTP %{http_code}]' -X POST "$URL" -H 'Content-Type: application/json' -d '{"type":"heartbeat"}'
echo
