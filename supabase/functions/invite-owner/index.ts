// =====================================================================
// FitTap invite-owner Edge Function
// Called by the website's admin area to invite a gym owner by email, or to
// send a pending invite again. Sending an invite needs the service-role key,
// which must never be in the browser, so it runs here.
//
// Every request must come from a signed-in, active platform admin:
//   1. The caller's Supabase login token is checked.
//   2. Their app_user row must say role = platform_admin and is_active.
//   3. The account row and the audit entry are written by database functions
//      called AS THE ADMIN (admin_add_owner, admin_note_invite_resent), so the
//      database checks the role again.
//
// Requests (POST, header Authorization: Bearer <the admin's access token>):
//   {"action":"invite","gym_id":"...","name":"Juan Dela Cruz","email":"juan@example.com"}
//   {"action":"resend","user_id":"..."}
// Replies: {"ok":true} or {"error":"<word>"} with 400/401/403/409/500.
//
// The invite link logs the owner in on the website (they then use "Continue
// with Google" with the same email). The website address must be listed
// under Authentication > URL Configuration > Redirect URLs.
//
// Deploy: npx supabase functions deploy invite-owner --no-verify-jwt
// (the function checks the login itself, so it can answer the browser's
// CORS preflight request, which carries no token).
// =====================================================================

import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: CORS });
}

// Database error words this function passes on to the website.
const KNOWN = ["gym_not_found", "name_required", "email_invalid", "email_taken", "invite_not_pending", "not_allowed"];

function errorWord(message: string | undefined): string {
  return KNOWN.find((word) => message?.includes(word)) ?? "server_error";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return reply({ error: "method_not_allowed" }, 405);

  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return reply({ error: "unauthorized" }, 401);

  // Acts as the caller: Row Level Security and the database's role checks apply.
  const asCaller = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: who } = await asCaller.auth.getUser(authorization.slice(7));
  if (!who.user) return reply({ error: "unauthorized" }, 401);

  const { data: me } = await asCaller
    .from("app_user")
    .select("role, is_active")
    .eq("user_id", who.user.id)
    .maybeSingle();
  if (!me || !me.is_active || me.role !== "platform_admin") {
    return reply({ error: "not_allowed" }, 403);
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return reply({ error: "bad_request" }, 400);

  // Only this function holds the service-role key; it never leaves the server.
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const origin = req.headers.get("origin");
  const redirectTo = origin ? `${origin}/` : undefined;

  if (body.action === "invite") {
    const email = String(body.email ?? "").trim().toLowerCase();
    const name = String(body.name ?? "").trim();
    const gymId = String(body.gym_id ?? "");
    if (!email || !name || !gymId) return reply({ error: "bad_request" }, 400);

    // Check the account rules before any email is sent.
    const { data: taken } = await asCaller.from("app_user").select("user_id").ilike("email", email).maybeSingle();
    if (taken) return reply({ error: "email_taken" }, 409);

    const invited = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo,
      data: { display_name: name },
    });
    if (invited.error || !invited.data.user) {
      const exists = /already|registered|exists/i.test(invited.error?.message ?? "");
      console.error("invite failed:", invited.error?.message);
      return reply({ error: exists ? "email_taken" : "invite_failed" }, exists ? 409 : 500);
    }

    const saved = await asCaller.rpc("admin_add_owner", {
      p_user_id: invited.data.user.id,
      p_gym_id: gymId,
      p_name: name,
      p_email: email,
    });
    if (saved.error) {
      // Undo the login so the same email can be invited again.
      await admin.auth.admin.deleteUser(invited.data.user.id);
      console.error("admin_add_owner failed:", saved.error.message);
      return reply({ error: errorWord(saved.error.message) }, 400);
    }
    return reply({ ok: true, user_id: invited.data.user.id });
  }

  if (body.action === "resend") {
    const userId = String(body.user_id ?? "");
    const { data: owner } = await asCaller
      .from("app_user")
      .select("email, accepted_at, role")
      .eq("user_id", userId)
      .maybeSingle();
    if (!owner || owner.role !== "owner" || owner.accepted_at) {
      return reply({ error: "invite_not_pending" }, 400);
    }

    // A second invite works while the email is unconfirmed; otherwise send a
    // one-time login link to the same address.
    const invited = await admin.auth.admin.inviteUserByEmail(owner.email, { redirectTo });
    let failed = invited.error;
    if (failed) {
      const link = await admin.auth.signInWithOtp({
        email: owner.email,
        options: { shouldCreateUser: false, emailRedirectTo: redirectTo },
      });
      failed = link.error;
    }
    if (failed) {
      console.error("resend failed:", failed.message);
      return reply({ error: "invite_failed" }, 500);
    }

    const noted = await asCaller.rpc("admin_note_invite_resent", { p_user_id: userId });
    if (noted.error) return reply({ error: errorWord(noted.error.message) }, 400);
    return reply({ ok: true });
  }

  return reply({ error: "bad_request" }, 400);
});
