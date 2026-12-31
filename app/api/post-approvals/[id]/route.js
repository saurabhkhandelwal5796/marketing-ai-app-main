import { NextResponse } from "next/server";
import { getSessionFromCookies } from "../../../../lib/authSession";
import { getSupabaseServerClient } from "../../../../lib/supabaseServer";
import { getIsUserManager } from "../../../../lib/userManagerStore";
import {
  getTaskPostById,
  listApprovalPosts,
  reviewSocialPostApproval,
} from "../../../../lib/taskPostsStore";

export async function GET(_req, { params }) {
  try {
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const supabase = getSupabaseServerClient();
    const isManager = await getIsUserManager(supabase, session.id);
    if (!isManager) {
      return NextResponse.json({ error: "Manager access only." }, { status: 403 });
    }

    const { id } = await params;
    if (!id) return NextResponse.json({ error: "Missing post id." }, { status: 400 });

    const post = await getTaskPostById(supabase, id);
    if (!post) return NextResponse.json({ error: "Post not found." }, { status: 404 });

    const all = await listApprovalPosts(supabase);
    const match = all.find((item) => String(item.id) === String(post.id));

    return NextResponse.json({
      post: {
        ...post,
        autoNumber: match?.autoNumber || "APR-001",
      },
    });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Failed to load post approval." }, { status: 500 });
  }
}

export async function PATCH(req, { params }) {
  try {
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const supabase = getSupabaseServerClient();
    const isManager = await getIsUserManager(supabase, session.id);
    if (!isManager) {
      return NextResponse.json(
        { error: "Forbidden. Only managers can approve or reject posts." },
        { status: 403 }
      );
    }

    const { id } = await params;
    if (!id) return NextResponse.json({ error: "Missing post id." }, { status: 400 });

    const body = await req.json().catch(() => ({}));
    const decision = String(body?.decision || "").trim().toLowerCase();
    const reason = String(body?.reason || "").trim();
    const scheduledAt = body?.scheduledAt ? String(body.scheduledAt).trim() : null;
    const overrideAction = String(body?.overrideAction || "").trim().toLowerCase();

    if (decision !== "approve" && decision !== "reject") {
      return NextResponse.json({ error: "Invalid decision. Expected approve or reject." }, { status: 400 });
    }

    const result = await reviewSocialPostApproval(supabase, id, {
      decision,
      reason,
      scheduledAt,
      overrideAction,
      reviewer: session,
      expectedUpdatedAt: body.expectedUpdatedAt,
    });

    try {
      await supabase.from("audit_logs").insert({
        user_id: session.id,
        event_type: "action",
        page_name: "Post for Approval",
        action_name:
          result.outcome === "rejected"
            ? "Rejected Social Post"
            : result.outcome === "scheduled"
            ? "Approved & Scheduled Social Post"
            : "Approved & Published Social Post",
        details: `${result.post?.title || "Post"} (${result.post?.platform || "Social"}) -> ${result.outcome}`,
        created_at: new Date().toISOString(),
      });
    } catch {}

    const message =
      result.outcome === "rejected"
        ? "Post rejected. It will never be published to social media."
        : result.outcome === "scheduled"
        ? "Post approved and scheduled for its scheduled date & time."
        : `Post approved and published to ${result.post?.platform || "social media"} immediately.`;

    return NextResponse.json({
      post: result.post,
      outcome: result.outcome,
      message,
    });
  } catch (e) {
    if (e?.connectRequired) {
      return NextResponse.json(
        {
          error: e.message,
          connectRequired: true,
          connectUrl: e.connectUrl || "/api/integrations/connect?provider=linkedin",
        },
        { status: 428 }
      );
    }
    return NextResponse.json({ error: e?.message || "Failed to review post." }, { status: e.status || 500 });
  }
}
