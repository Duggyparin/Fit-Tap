-- =====================================================================
-- Fix for 20261214000000_scanner_wifi.sql: the website reads the scanner
-- table column by column (the token hash must stay unreadable, see
-- 20261126000000 "The token hash is never readable from the browser"), so
-- new columns are NOT readable until granted. Without this the website
-- could not load ("Could not load FitTap"), 2026-12-14.
-- Rule for every later migration: a new public.scanner column the website
-- needs must be added to this column grant.
-- Safe to run again (a grant that already exists changes nothing).
-- =====================================================================

grant select (wifi_version_applied, wifi_ssid, wifi_rssi, local_ssid, forget_local, heap_min, uptime_s)
  on public.scanner to authenticated;
