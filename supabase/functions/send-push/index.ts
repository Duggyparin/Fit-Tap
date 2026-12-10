// =====================================================================
// FitTap send-push Edge Function
// Sends a phone/browser notification ("push") when a row is added to
// public.notification. It is called by a Supabase Database Webhook
// (Database > Webhooks), never by the website.
//
// Security: the webhook sends the header x-push-secret with a long random
// value that only Supabase knows (secret PUSH_WEBHOOK_SECRET). Anything
// without it is refused. The VAPID private key and the service-role key
// stay on the server.
//
// Secrets (npx supabase secrets set ...):
//   PUSH_WEBHOOK_SECRET  long random text, also typed into the webhook
//   VAPID_PUBLIC_KEY     from: npx web-push generate-vapid-keys
//   VAPID_PRIVATE_KEY    from the same command (keep private)
//   VAPID_SUBJECT        mailto:your-email@example.com
//
// Deploy: npx supabase functions deploy send-push --no-verify-jwt
// =====================================================================

import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import webpush from "npm:web-push@3.6.7";

const SECRET = Deno.env.get("PUSH_WEBHOOK_SECRET") ?? "";
const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT") ?? "mailto:support@fittap.example",
  Deno.env.get("VAPID_PUBLIC_KEY") ?? "",
  Deno.env.get("VAPID_PRIVATE_KEY") ?? "",
);

// Constant-time comparison, so the secret cannot be guessed by timing.
function sameSecret(a: string, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  if (!SECRET || !sameSecret(req.headers.get("x-push-secret") ?? "", SECRET)) {
    return new Response("unauthorized", { status: 401 });
  }

  const payload = await req.json().catch(() => null);
  const note = payload?.record;
  if (payload?.type !== "INSERT" || payload?.table !== "notification" || !note?.user_id) {
    return Response.json({ skipped: true });
  }

  const { data: subscriptions, error } = await db
    .from("push_subscription")
    .select("subscription_id, endpoint, p256dh, auth")
    .eq("user_id", note.user_id);
  if (error) {
    console.error("could not read subscriptions:", error.message);
    return new Response("error", { status: 500 });
  }

  const message = JSON.stringify({
    title: note.title,
    body: note.body ?? "",
    link: note.link ?? "/",
    id: note.notification_id,
  });

  let sent = 0;
  for (const s of subscriptions ?? []) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        message,
        { TTL: 60 * 60 * 24 },
      );
      sent += 1;
    } catch (problem) {
      const status = (problem as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        // The browser unsubscribed or the phone was reset: forget it.
        await db.from("push_subscription").delete().eq("subscription_id", s.subscription_id);
      } else {
        console.error("push failed:", status, (problem as Error).message);
      }
    }
  }
  return Response.json({ sent });
});
