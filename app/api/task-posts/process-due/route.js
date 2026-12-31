import { NextResponse } from "next/server";
import { getSessionFromCookies } from "../../../../lib/authSession";
import { getSupabaseServerClient } from "../../../../lib/supabaseServer";
import { processDueScheduledPosts } from "../../../../lib/taskPostsStore";

export const dynamic = "force-dynamic";

function isAuthorizedCronRequest(req) {
  const cronSecret = String(process.env.CRON_SECRET || "").trim();
  if (!cronSecret) return false;

  const authHeader = String(req.headers.get("authorization") || "").trim();
  if (authHeader === `Bearer ${cronSecret}`) return true;

  const headerSecret = String(req.headers.get("x-cron-secret") || "").trim();
  if (headerSecret && headerSecret === cronSecret) return true;

  try {
    const querySecret = String(
      req.nextUrl?.searchParams?.get("secret") || req.nextUrl?.searchParams?.get("token") || ""
    ).trim();
    if (querySecret && querySecret === cronSecret) return true;
  } catch {
    // ignore URL parse error
  }

  return false;
}

async function handleProcess(req) {
  try {
    const isCronAuthorized = isAuthorizedCronRequest(req);

    let session = null;
    if (!isCronAuthorized) {
      session = await getSessionFromCookies();
      if (!session) {
        return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
      }
    }

    const supabase = getSupabaseServerClient();
    const results = await processDueScheduledPosts(supabase, {
      userId: isCronAuthorized || session?.is_admin ? null : session.id,
    });

    if (results.length > 0) {
      for (const r of results) {
        const auditUserId = session?.id || r?.post?.requestedById || r?.post?.userId || null;
        if (!auditUserId) continue;
        try {
          await supabase.from("audit_logs").insert({
            user_id: auditUserId,
            event_type: "action",
            page_name: "Social Post Scheduler",
            action_name: r.status === "Published" ? "Auto-Published Scheduled Post" : "Scheduled Post Failed",
            details: r.status === "Published"
              ? `Published scheduled post "${r.title || "Untitled"}" (${isCronAuthorized ? "Background Cron" : "Session Ticker"})`
              : `Scheduled post "${r.title || "Untitled"}" failed: ${r.error || "Unknown error"}`,
            created_at: new Date().toISOString(),
          });
        } catch {}
      }
    }

    return NextResponse.json({
      ok: true,
      mode: isCronAuthorized ? "cron" : "session",
      processed: results.length,
      publishedCount: results.filter((r) => r.status === "Published").length,
      failedCount: results.filter((r) => r.status === "Failed").length,
      results: isCronAuthorized ? results.map(({ id, status }) => ({ id, status })) : results,
      timestamp: new Date().toISOString(),
    });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Failed to process scheduled posts." }, { status: 500 });
  }
}

export async function GET(req) {
  return handleProcess(req);
}

export async function POST(req) {
  return handleProcess(req);
}
