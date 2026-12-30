import { NextResponse } from "next/server";
import { getSessionFromCookies } from "../../../lib/authSession";
import { getSupabaseServerClient } from "../../../lib/supabaseServer";
import { getLinkedInCredentials } from "../../../lib/linkedinPublish";
import {
  createTaskPost,
  listTaskPosts,
  logPostHistory,
} from "../../../lib/taskPostsStore";

const VALID_STATUSES = new Set(["Draft", "Finalized", "Scheduled", "Published", "Failed"]);

export async function GET(req) {
  try {
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const taskId = String(searchParams.get("taskId") || "").trim();
    const status = String(searchParams.get("status") || "").trim();

    const supabase = getSupabaseServerClient();
    const [posts, liCreds] = await Promise.all([
      listTaskPosts(supabase, {
        userId: session.id,
        isAdmin: !!session.is_admin,
        taskId,
        status,
      }),
      getLinkedInCredentials(supabase, session.id),
    ]);

    return NextResponse.json({
      posts,
      linkedinConnected: Boolean(liCreds?.accessToken),
      linkedinDisplayName: liCreds?.displayName || null,
    });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Failed to load task posts." }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const taskId = String(body?.taskId || "").trim();
    if (!taskId) {
      return NextResponse.json({ error: "taskId is required." }, { status: 400 });
    }

    const status = VALID_STATUSES.has(body?.status) ? body.status : "Draft";
    const content = String(body?.content || "").trim();
    if ((status === "Finalized" || status === "Scheduled") && !content) {
      return NextResponse.json(
        { error: "Post content cannot be empty before finalizing or scheduling." },
        { status: 400 }
      );
    }

    let scheduledAt = body?.scheduledAt ? String(body.scheduledAt) : null;
    if (status === "Scheduled") {
      const ts = scheduledAt ? Date.parse(scheduledAt) : NaN;
      if (!Number.isFinite(ts) || ts <= Date.now()) {
        return NextResponse.json(
          { error: "Please select a future date and time to schedule the LinkedIn post." },
          { status: 400 }
        );
      }
      scheduledAt = new Date(ts).toISOString();
    }

    const supabase = getSupabaseServerClient();
    const post = await createTaskPost(supabase, {
      userId: session.id,
      taskId,
      taskAutoNumber: String(body?.taskAutoNumber || ""),
      taskTitle: String(body?.taskTitle || ""),
      campaignId: body?.campaignId || null,
      milestoneId: body?.milestoneId || null,
      platform: String(body?.platform || "LinkedIn"),
      title: String(body?.title || body?.taskTitle || "LinkedIn Post"),
      content,
      imageUrl: String(body?.imageUrl || ""),
      hashtags: Array.isArray(body?.hashtags) ? body.hashtags : [],
      aiPrompt: String(body?.aiPrompt || ""),
      chatHistory: Array.isArray(body?.chatHistory) ? body.chatHistory : [],
      status,
      scheduledAt,
      createdBy: session.name || session.email || "",
    });

    if (status === "Scheduled") {
      await logPostHistory(supabase, {
        userId: session.id,
        post,
        status: "Scheduled",
        sentVia: "Task Post Scheduler",
      });
    }

    return NextResponse.json({ post });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Failed to save task post." }, { status: 500 });
  }
}
