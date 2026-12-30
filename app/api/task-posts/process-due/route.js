import { NextResponse } from "next/server";
import { getSessionFromCookies } from "../../../../lib/authSession";
import { getSupabaseServerClient } from "../../../../lib/supabaseServer";
import { processDueScheduledPosts } from "../../../../lib/taskPostsStore";

async function handleProcess(req) {
  try {
    const authHeader = req.headers.get("authorization") || "";
    const cronSecret = process.env.CRON_SECRET || "";
    const isCronAuthorized = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);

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
        try {
          await supabase.from("audit_logs").insert({
            user_id: session?.id || r?.post?.userId || "system",
            event_type: "action",
            page_name: "LinkedIn Scheduler",
            action_name: r.status === "Published" ? "Auto-Published Scheduled Post" : "Scheduled Post Failed",
            details: r.status === "Published"
              ? `Published scheduled LinkedIn post "${r.title || "Untitled"}"`
              : `Scheduled post "${r.title || "Untitled"}" failed: ${r.error || "Unknown error"}`,
            created_at: new Date().toISOString(),
          });
        } catch {}
      }
    }

    return NextResponse.json({
      processed: results.length,
      publishedCount: results.filter((r) => r.status === "Published").length,
      failedCount: results.filter((r) => r.status === "Failed").length,
      results,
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
