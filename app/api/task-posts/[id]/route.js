import { NextResponse } from "next/server";
import { getSessionFromCookies } from "../../../../lib/authSession";
import { getSupabaseServerClient } from "../../../../lib/supabaseServer";
import {
  deleteTaskPost,
  getTaskPostById,
  submitPostForApproval,
  updateTaskPost,
} from "../../../../lib/taskPostsStore";

const VALID_STATUSES = new Set(["Draft", "Finalized", "Pending Approval", "Scheduled"]);

export async function PATCH(req, { params }) {
  try {
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const { id } = await params;
    if (!id) return NextResponse.json({ error: "Missing post id." }, { status: 400 });

    const supabase = getSupabaseServerClient();
    const existing = await getTaskPostById(supabase, id);
    if (!existing) return NextResponse.json({ error: "Post not found." }, { status: 404 });

    if (existing.userId !== session.id && !session.is_admin) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    if (existing.status === "Publishing" || existing.status === "Pending Approval") {
      return NextResponse.json({ error: "This post is already in review or publishing." }, { status: 409 });
    }
    if (existing.status === "Rejected" || existing.approvalStatus === "Rejected") {
      return NextResponse.json(
        { error: "This post was rejected by a manager and cannot be edited or published." },
        { status: 403 }
      );
    }
    if (existing.status === "Published") {
      return NextResponse.json(
        { error: "Published posts are locked and cannot be edited." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    if (body.platform && body.platform !== existing.platform) {
      return NextResponse.json({ error: "Create a separate post to change platforms." }, { status: 400 });
    }
    const action = String(body?.action || "");

    const nextFields = {};
    if (body.title !== undefined) nextFields.title = String(body.title || "");
    if (body.content !== undefined) nextFields.content = String(body.content || "");
    if (body.imageUrl !== undefined) nextFields.imageUrl = String(body.imageUrl || "");
    if (Array.isArray(body.hashtags)) nextFields.hashtags = body.hashtags;
    if (body.aiPrompt !== undefined) nextFields.aiPrompt = String(body.aiPrompt || "");
    if (Array.isArray(body.chatHistory)) nextFields.chatHistory = body.chatHistory;
    if (body.errorMessage !== undefined) nextFields.errorMessage = String(body.errorMessage || "");

    if (action === "publish_now") {
      const submitted = await submitPostForApproval(supabase, { ...existing, ...nextFields }, {
        requestedAction: "publish_now",
        requester: session,
      });
      return NextResponse.json({
        post: submitted,
        pendingApproval: true,
        message: "Submitted for manager approval. Once approved, it will publish immediately.",
      });
    }

    if (body.status !== undefined) {
      if (!VALID_STATUSES.has(body.status)) {
        return NextResponse.json({ error: "Invalid post status." }, { status: 400 });
      }
      nextFields.status = body.status;
    }

    if (body.scheduledAt !== undefined) {
      nextFields.scheduledAt = body.scheduledAt ? String(body.scheduledAt) : null;
    }

    const effectiveStatus = nextFields.status || existing.status;
    if (
      existing.status === "Finalized" &&
      action !== "publish_now" &&
      effectiveStatus !== "Draft" &&
      effectiveStatus !== "Scheduled" &&
      effectiveStatus !== "Pending Approval"
    ) {
      return NextResponse.json(
        { error: "Finalized posts cannot be edited. Save as Draft first to make edits." },
        { status: 403 }
      );
    }
    const effectiveContent = String(
      nextFields.content !== undefined ? nextFields.content : existing.content || ""
    ).trim();

    if ((effectiveStatus === "Finalized" || effectiveStatus === "Scheduled" || effectiveStatus === "Pending Approval") && !effectiveContent) {
      return NextResponse.json(
        { error: "Post content cannot be empty before finalizing or scheduling." },
        { status: 400 }
      );
    }

    if (effectiveStatus === "Scheduled" || effectiveStatus === "Pending Approval") {
      const rawAt =
        nextFields.scheduledAt !== undefined ? nextFields.scheduledAt : existing.scheduledAt;
      if (effectiveStatus === "Scheduled" && !rawAt) return NextResponse.json({ error: "Select a scheduled time." }, { status: 400 });
      const submitted = await submitPostForApproval(supabase, { ...existing, ...nextFields, status: existing.status }, {
        requestedAction: rawAt ? "schedule" : "publish_now",
        scheduledAt: rawAt || null,
        requester: session,
      });
      return NextResponse.json({
        post: submitted,
        pendingApproval: true,
        message: rawAt
          ? "Scheduled post submitted for manager approval."
          : "Post submitted for manager approval.",
      });
    }

    if (effectiveStatus === "Draft" || effectiveStatus === "Finalized") {
      if (body.scheduledAt === undefined) {
        nextFields.scheduledAt = null;
      }
      Object.assign(nextFields, { accountId: "", accountName: "", reviewedById: "", reviewedByName: "", reviewedAt: null, requestedAt: null, requestedById: "", requestedByName: "" });
      nextFields.approvalStatus = "None";
      nextFields.requestedAction = "";
      nextFields.errorMessage = "";
    }

    const updated = await updateTaskPost(supabase, existing, nextFields);
    return NextResponse.json({ post: updated });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Failed to update post." }, { status: 500 });
  }
}

export async function DELETE(_req, { params }) {
  try {
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const { id } = await params;
    if (!id) return NextResponse.json({ error: "Missing post id." }, { status: 400 });

    const supabase = getSupabaseServerClient();
    const existing = await getTaskPostById(supabase, id);
    if (!existing) return NextResponse.json({ error: "Post not found." }, { status: 404 });

    if (existing.userId !== session.id && !session.is_admin) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    if (existing.status === "Publishing") return NextResponse.json({ error: "Publishing in progress." }, { status: 409 });
    await deleteTaskPost(supabase, existing);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Failed to delete post." }, { status: 500 });
  }
}
