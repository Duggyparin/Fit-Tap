// =====================================================================
// FitTap check-in Edge Function (schema 2026-11, Wi-Fi status 2026-12-14)
// Called by the scanner box. It never decides anything itself: it hashes the
// scanner token and asks the database, which does each request in one
// transaction (public.scanner_tap / scanner_heartbeat / scanner_wifi_config).
//
// Requests (POST, header x-scanner-token: <plain token>):
//   card tap:    {"uid": "04A1B2C3D4E5F6"}            ("type": "tap" is optional,
//                                                      so the current firmware works)
//   heartbeat:   {"type": "heartbeat", "firmware": "1.5.0",
//                 optional Wi-Fi status (firmware 1.5.0+):
//                 "wifi_version": 3, "wifi_ssid": "Juan's iPhone", "wifi_rssi": -61,
//                 "local_ssid": "", "heap_min": 151000, "uptime": 3600}
//   Wi-Fi list:  {"type": "wifi_config"}               (1.5.0+, when the heartbeat's
//                                                      wifi_version is newer than its own)
//
// Replies:
//   tap, link mode: {"mode":"link","linked":true|false,
//                    "reason":"ok|already_linked|other_gym|blocked","name":"Juan"}
//   tap, check-in:  {"mode":"checkin","allowed":true|false,
//                    "reason":"ok|expired|frozen|unknown|disabled","name":"Juan","days_left":23}
//   heartbeat:      {"ok":true,"pending_link":true|false,"name":"Juan",
//                    "wifi_version":3,"forget_local":false}
//   wifi_config:    {"version":3,"networks":[{"ssid":"...","password":"..."}]}
//                   (only this scanner's gym, in the order to try them)
//   errors:         401 unauthorized (wrong or revoked token), 400 bad request,
//                   405 not POST, 500 server problem
//
// Deploy: supabase functions deploy checkin --no-verify-jwt
// (no Supabase login check: the scanner token is the check.)
// =====================================================================

import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { sha256Hex } from "./hash.ts";

// The service role key is provided to the function by Supabase. It never
// leaves the server and is never sent to the scanner.
const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

function reply(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

// The optional Wi-Fi status of a heartbeat, keeping only well-formed values.
// Unknown or malformed fields are dropped (an old or buggy scanner still gets
// its heartbeat answered).
function wifiStatus(body: Record<string, unknown>): Record<string, unknown> {
  const status: Record<string, unknown> = {};
  const int = (v: unknown, min: number, max: number) =>
    typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
  const text = (v: unknown) =>
    typeof v === "string" && new TextEncoder().encode(v).length <= 32;
  if (int(body.wifi_version, 0, 2_000_000_000)) status.wifi_version = body.wifi_version;
  if (text(body.wifi_ssid)) status.wifi_ssid = body.wifi_ssid;
  if (int(body.wifi_rssi, -127, 0)) status.wifi_rssi = body.wifi_rssi;
  if (text(body.local_ssid)) status.local_ssid = body.local_ssid;
  if (int(body.heap_min, 0, 10_000_000)) status.heap_min = body.heap_min;
  if (int(body.uptime, 0, 10_000_000_000)) status.uptime = body.uptime;
  return status;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply({ error: "method_not_allowed" }, 405);

  const token = req.headers.get("x-scanner-token")?.trim() ?? "";
  if (!token) return reply({ error: "unauthorized" }, 401);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return reply({ error: "bad_request" }, 400);

  const tokenHash = await sha256Hex(token);
  const type = body.type ?? (body.uid !== undefined ? "tap" : "");

  let result;
  if (type === "heartbeat") {
    result = await db.rpc("scanner_heartbeat", {
      p_token_hash: tokenHash,
      p_firmware: String(body.firmware ?? req.headers.get("x-firmware-version") ?? ""),
      p_status: wifiStatus(body),
    });
  } else if (type === "tap" && typeof body.uid === "string" && body.uid !== "") {
    result = await db.rpc("scanner_tap", { p_token_hash: tokenHash, p_uid: body.uid });
  } else if (type === "wifi_config") {
    result = await db.rpc("scanner_wifi_config", { p_token_hash: tokenHash });
  } else {
    return reply({ error: "bad_request" }, 400);
  }

  if (result.error) {
    // Details go to the function log, never to the scanner.
    console.error("checkin rpc failed:", result.error.message);
    return reply({ error: "server_error" }, 500);
  }

  const data = result.data as Record<string, unknown>;
  if (data.error === "unauthorized") return reply(data, 401);
  if (data.error) return reply(data, 400);
  return reply(data);
});
