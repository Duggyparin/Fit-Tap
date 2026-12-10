// =====================================================================
// FitTap storage-cleanup Edge Function
// Deletes the picture files listed in public.storage_cleanup (photos of
// anonymized members and pictures nothing uses anymore), then removes them
// from the list. Called once a day by pg_cron (run_storage_cleanup()).
//
// Only the database can add files to the list (the website cannot read or
// write it), so calling this function can only delete files that were
// already meant to be deleted. That is why it needs no secret.
//
// Deploy: npx supabase functions deploy storage-cleanup --no-verify-jwt
// =====================================================================

import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const BATCH = 500;
const MAX_ATTEMPTS = 5;

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });

  const { data: rows, error } = await db
    .from("storage_cleanup")
    .select("cleanup_id, bucket, path, attempts")
    .lt("attempts", MAX_ATTEMPTS)
    .order("cleanup_id")
    .limit(BATCH);
  if (error) {
    console.error("could not read the cleanup list:", error.message);
    return new Response("error", { status: 500 });
  }

  const byBucket = new Map<string, { cleanup_id: number; path: string; attempts: number }[]>();
  for (const row of rows ?? []) {
    byBucket.set(row.bucket, [...(byBucket.get(row.bucket) ?? []), row]);
  }

  let removed = 0;
  let failed = 0;
  for (const [bucket, items] of byBucket) {
    // Removing a file that is already gone is not an error.
    const { error: removeError } = await db.storage.from(bucket).remove(items.map((i) => i.path));
    const ids = items.map((i) => i.cleanup_id);
    if (removeError) {
      failed += items.length;
      console.error(`could not remove files from ${bucket}:`, removeError.message);
      for (const item of items) {
        await db
          .from("storage_cleanup")
          .update({ attempts: item.attempts + 1, last_error: removeError.message })
          .eq("cleanup_id", item.cleanup_id);
      }
    } else {
      removed += items.length;
      await db.from("storage_cleanup").delete().in("cleanup_id", ids);
    }
  }
  return Response.json({ removed, failed });
});
