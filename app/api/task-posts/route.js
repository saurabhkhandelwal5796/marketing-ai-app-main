import { NextResponse } from "next/server";
import { getSessionFromCookies } from "../../../lib/authSession";
import { getSupabaseServerClient } from "../../../lib/supabaseServer";
import { getLinkedInCredentials } from "../../../lib/linkedinPublish";
import {
  createTaskPost,
  listTaskPosts,
  listStandaloneApprovalPosts,
  logPostHistory,
} from "../../../lib/taskPostsStore";
import { notifyManagersForApproval } from "../../../lib/notificationsStore";

const VALID_STATUSES = new Set(["Draft", "Finalized", "Pending Approval", "Scheduled"]);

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

    if (!taskId && searchParams.get("includeStandalone") === "1") {
      posts.push(...await listStandaloneApprovalPosts(supabase, { userId: session.id, isAdmin: !!session.is_admin, status }));
      posts.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    }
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

    const requestedStatus = VALID_STATUSES.has(body?.status) ? body.status : "Draft";
    const content = String(body?.content || "").trim();
    if ((requestedStatus === "Finalized" || requestedStatus === "Scheduled" || requestedStatus === "Pending Approval") && !content) {
      return NextResponse.json(
        { error: "Post content cannot be empty before finalizing or scheduling." },
        { status: 400 }
      );
    }

    let scheduledAt = body?.scheduledAt ? String(body.scheduledAt) : null;
    const isScheduleRequest = requestedStatus === "Scheduled" || (requestedStatus === "Pending Approval" && Boolean(scheduledAt));
    if (isScheduleRequest) {
      const ts = scheduledAt ? Date.parse(scheduledAt) : NaN;
      if (!Number.isFinite(ts) || ts <= Date.now()) {
        return NextResponse.json(
          { error: "Please select a future date and time to schedule the post." },
          { status: 400 }
        );
      }
      scheduledAt = new Date(ts).toISOString();
    }

    const effectiveStatus = requestedStatus === "Scheduled" ? "Pending Approval" : requestedStatus;
    const nowIso = new Date().toISOString();

    const supabase = getSupabaseServerClient();
    const milestone = taskId.startsWith("milestone:");
    const { data: task, error: taskError } = await supabase
      .from(milestone ? "milestone_tasks" : "tasks")
      .select(milestone ? "title,milestone_id,milestones!inner(campaign_id)" : "title,campaign_id")
      .eq("id", milestone ? taskId.slice("milestone:".length) : taskId)
      .maybeSingle();
    if (taskError || !task) return NextResponse.json({ error: "Linked task could not be loaded." }, { status: 404 });
    const post = await createTaskPost(supabase, {
      userId: session.id,
      taskId,
      taskAutoNumber: String(body?.taskAutoNumber || ""),
      taskTitle: task.title || "",
      campaignId: task.milestones?.campaign_id || task.campaign_id || null,
      milestoneId: task.milestone_id || null,
      platform: String(body?.platform || "LinkedIn"),
      title: String(body?.title || body?.taskTitle || (body.platform || "LinkedIn") + " Post"),
      content,
      imageUrl: String(body?.imageUrl || ""),
      hashtags: Array.isArray(body?.hashtags) ? body.hashtags : [],
      aiPrompt: String(body?.aiPrompt || ""),
      chatHistory: Array.isArray(body?.chatHistory) ? body.chatHistory : [],
      status: effectiveStatus,
      scheduledAt,
      createdBy: session.name || session.email || "",
      approvalStatus: effectiveStatus === "Pending Approval" ? "Pending" : "None",
      requestedAction: effectiveStatus === "Pending Approval" ? (isScheduleRequest ? "schedule" : "publish_now") : "",
      requestedById: effectiveStatus === "Pending Approval" ? String(session.id) : "",
      requestedByName: effectiveStatus === "Pending Approval" ? String(session.name || session.email || "") : "",
      requestedAt: effectiveStatus === "Pending Approval" ? nowIso : null,
    });

    if (effectiveStatus === "Pending Approval") {
      await logPostHistory(supabase, {
        userId: session.id,
        post,
        status: "Pending Approval",
        sentVia: "Submitted for Manager Approval",
      });
      await notifyManagersForApproval(supabase, post, { actor: session });
    }

    return NextResponse.json({ post });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Failed to save task post." }, { status: 500 });
  }
}
