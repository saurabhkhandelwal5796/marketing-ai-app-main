import { NextResponse } from "next/server";
import { getSessionFromCookies } from "../../../../lib/authSession";
import { getSupabaseServerClient } from "../../../../lib/supabaseServer";
import {
  deleteTaskPost,
  getTaskPostById,
  logPostHistory,
  publishTaskPostNow,
  updateTaskPost,
} from "../../../../lib/taskPostsStore";

const VALID_STATUSES = new Set(["Draft", "Finalized", "Scheduled", "Published", "Failed"]);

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

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "");

    // Apply edits first if supplied alongside publish_now
    const nextFields = {};
    if (body.title !== undefined) nextFields.title = String(body.title || "");
    if (body.content !== undefined) nextFields.content = String(body.content || "");
    if (body.imageUrl !== undefined) nextFields.imageUrl = String(body.imageUrl || "");
    if (Array.isArray(body.hashtags)) nextFields.hashtags = body.hashtags;
    if (body.aiPrompt !== undefined) nextFields.aiPrompt = String(body.aiPrompt || "");
    if (Array.isArray(body.chatHistory)) nextFields.chatHistory = body.chatHistory;
    if (body.errorMessage !== undefined) nextFields.errorMessage = String(body.errorMessage || "");

    if (action === "publish_now") {
      const mergedDraft =
        Object.keys(nextFields).length > 0
          ? await updateTaskPost(supabase, existing, nextFields)
          : existing;
      try {
        const published = await publishTaskPostNow(supabase, mergedDraft, {
          sentVia: "Task Record Page",
        });
        return NextResponse.json({ post: published, message: "Published to LinkedIn successfully." });
      } catch (pubErr) {
        if (pubErr?.connectRequired) {
          return NextResponse.json(
            {
              error: pubErr.message,
              connectRequired: true,
              connectUrl: pubErr.connectUrl || "/api/integrations/connect?provider=linkedin",
            },
            { status: 428 }
          );
        }
        await updateTaskPost(supabase, mergedDraft, {
          status: "Failed",
          errorMessage: pubErr?.message || "LinkedIn publish failed.",
        }).catch(() => {});
        throw pubErr;
      }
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
    const effectiveContent = String(
      nextFields.content !== undefined ? nextFields.content : existing.content || ""
    ).trim();

    if ((effectiveStatus === "Finalized" || effectiveStatus === "Scheduled") && !effectiveContent) {
      return NextResponse.json(
        { error: "Post content cannot be empty before finalizing or scheduling." },
        { status: 400 }
      );
    }

    if (effectiveStatus === "Scheduled") {
      const rawAt =
        nextFields.scheduledAt !== undefined ? nextFields.scheduledAt : existing.scheduledAt;
      const ts = rawAt ? Date.parse(rawAt) : NaN;
      if (!Number.isFinite(ts) || ts <= Date.now()) {
        return NextResponse.json(
          { error: "Please choose a valid future date and time to schedule." },
          { status: 400 }
        );
      }
      nextFields.scheduledAt = new Date(ts).toISOString();
      nextFields.errorMessage = "";
    }

    if (effectiveStatus === "Draft" || effectiveStatus === "Finalized") {
      if (body.scheduledAt === undefined) {
        nextFields.scheduledAt = null;
      }
      nextFields.errorMessage = "";
    }

    const updated = await updateTaskPost(supabase, existing, nextFields);

    if (updated.status === "Scheduled" && existing.status !== "Scheduled") {
      await logPostHistory(supabase, {
        userId: existing.userId,
        post: updated,
        status: "Scheduled",
        sentVia: "Task Post Scheduler",
      });
    }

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

    await deleteTaskPost(supabase, id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Failed to delete post." }, { status: 500 });
  }
}
