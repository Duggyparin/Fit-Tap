// =====================================================================
// FitTap send-email Edge Function (#39)
// Sends the emails the database queued in public.email_outbox (new
// tickets, gym replies, chat digests, test emails, billing) through Resend. Called every minute by pg_cron (run_email_queue()) only
// when something is due.
//
// Only the database can queue emails and it picks each address: admin
// emails go to notify_setting.notify_email; owner emails (billing, only
// while "Email owners" is on) go to that gym's active owner. Every call must carry the
// shared secret from Vault in x-cron-secret (the timer adds it); any other
// call gets 401 and nothing is sent.
//
// Secrets (npx supabase secrets set ...):
//   RESEND_API_KEY  from resend.com > API Keys (never in the website or Git)
// Optional:
//   EMAIL_FROM      default "FitTap <onboarding@resend.dev>" (works without
//                   your own domain, for emails to your own Resend address)
//   SITE_URL        default "https://fit-tap.vercel.app" (for the links)
//   RESEND_API_URL  only for tests (default https://api.resend.com/emails)
//
// Deploy: npx supabase functions deploy send-email --no-verify-jwt
// =====================================================================

import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM = Deno.env.get("EMAIL_FROM") || "FitTap <onboarding@resend.dev>";
const SITE = (Deno.env.get("SITE_URL") || "https://fit-tap.vercel.app").replace(/\/$/, "");
const API_URL = Deno.env.get("RESEND_API_URL") || "https://api.resend.com/emails";

interface Due {
  email_id: number;
  to_email: string;
  subject: string;
  body_text: string;
  link: string;
  audience?: "admin" | "owner"; // missing before migration 20261227000000
}

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function html(email: Due, url: string): string {
  return `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1e293b;max-width:560px">
<p style="font-size:18px;font-weight:bold;color:#14213D;margin:0 0 12px">${escape(email.subject)}</p>
<pre style="font-family:Arial,sans-serif;white-space:pre-wrap;margin:0 0 16px">${escape(email.body_text)}</pre>
<p><a href="${escape(url)}" style="display:inline-block;background:#2563EB;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold">Open in FitTap</a></p>
<p style="color:#64748b;font-size:12px">${email.audience === "owner"
    ? "Sent by FitTap to the gym owner about the FitTap plan. No member data is in this email."
    : "Sent by FitTap to the platform admin. Change or pause these emails in Admin › Settings."}</p>
</div>`;
}

async function finish(id: number, ok: boolean, providerId: string | null, error: string | null, retry: boolean) {
  const { error: e } = await db.rpc("finish_email", {
    p_email_id: id, p_ok: ok, p_provider_id: providerId, p_error: error, p_retry: retry,
  });
  if (e) console.error("finish_email failed:", e.message);
}

// Only the database's timer knows the secret (made and kept in Vault).
async function fromTimer(req: Request): Promise<boolean> {
  const secret = req.headers.get("x-cron-secret");
  if (!secret) return false;
  const { data, error } = await db.rpc("check_cron_secret", { p_secret: secret });
  if (error) console.error("check_cron_secret failed:", error.message);
  return data === true;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  if (!(await fromTimer(req))) return new Response("unauthorized", { status: 401 });

  const { data, error } = await db.rpc("claim_due_emails", { p_limit: 20 });
  if (error) {
    console.error("claim_due_emails failed:", error.message);
    return new Response("error", { status: 500 });
  }
  const due = (data ?? []) as Due[];
  let sent = 0, retried = 0, failed = 0;

  for (const email of due) {
    if (!email.to_email) {
      await finish(email.email_id, false, null, "no address", false);
      failed++;
      continue;
    }
    if (!API_KEY) {
      await finish(email.email_id, false, null, "RESEND_API_KEY is not set", true);
      retried++;
      continue;
    }
    const url = SITE + email.link;
    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Authorization": `Bearer ${API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: FROM,
          to: [email.to_email],
          subject: email.subject,
          text: `${email.body_text}\n\nOpen in FitTap: ${url}`,
          html: html(email, url),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        await finish(email.email_id, true, String(body.id ?? ""), null, false);
        sent++;
      } else {
        // 429 (too many) and 5xx are worth another try; other 4xx (bad
        // address, unverified sender, bad key) are not.
        const retry = res.status === 429 || res.status >= 500;
        await finish(email.email_id, false, null, `${res.status} ${body.message ?? body.name ?? ""}`.trim(), retry);
        retry ? retried++ : failed++;
      }
    } catch (problem) {
      await finish(email.email_id, false, null, `network: ${(problem as Error).message}`, true);
      retried++;
    }
  }
  return Response.json({ claimed: due.length, sent, retried, failed });
});
