import {
  getLinkedInCredentials,
  getLinkedInUrn,
  publishLinkedInPost,
} from "./linkedinPublish";

const HISTORY_TYPE_ID = "task_linkedin_post";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(val) {
  return Boolean(val && UUID_RE.test(String(val)));
}

function isMissingTableError(err, tableName) {
  const msg = String(err?.message || err || "");
  return (
    new RegExp(`relation .*${tableName}.* does not exist`, "i").test(msg) ||
    new RegExp(`Could not find the table .*${tableName}.* in the schema cache`, "i").test(msg)
  );
}

function safeParseJson(raw, fallback = {}) {
  if (!raw || typeof raw !== "string") return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function formatFromTaskPostsRow(r) {
  if (!r) return null;
  return {
    id: r.id,
    userId: r.user_id,
    taskId: r.task_id,
    taskAutoNumber: r.task_auto_number || "",
    taskTitle: r.task_title || "",
    campaignId: r.campaign_id || null,
    milestoneId: r.milestone_id || null,
    platform: r.platform || "LinkedIn",
    title: r.title || "",
    content: r.content || "",
    imageUrl: r.image_url || "",
    hashtags: Array.isArray(r.hashtags) ? r.hashtags : [],
    aiPrompt: r.ai_prompt || "",
    chatHistory: Array.isArray(r.chat_history) ? r.chat_history : [],
    status: r.status || "Draft",
    scheduledAt: r.scheduled_at || null,
    publishedAt: r.published_at || null,
    errorMessage: r.error_message || "",
    createdBy: r.created_by || "",
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    _storage: "task_posts",
  };
}

function formatFromHistoryRow(h) {
  if (!h) return null;
  const meta = safeParseJson(h.company, {});
  return {
    id: h.id,
    userId: h.user_id,
    taskId: h.recipient || meta.taskId || "",
    taskAutoNumber: meta.taskAutoNumber || "",
    taskTitle: meta.taskTitle || "",
    campaignId: meta.campaignId || null,
    milestoneId: meta.milestoneId || null,
    platform: h.platform || "LinkedIn",
    title: h.subject || "",
    content: h.content || "",
    imageUrl: meta.imageUrl || "",
    hashtags: Array.isArray(meta.hashtags) ? meta.hashtags : [],
    aiPrompt: meta.aiPrompt || "",
    chatHistory: Array.isArray(meta.chatHistory) ? meta.chatHistory : [],
    status: h.status || "Draft",
    scheduledAt: h.recipient_name || meta.scheduledAt || null,
    publishedAt: meta.publishedAt || null,
    errorMessage: meta.errorMessage || "",
    createdBy: meta.createdBy || "",
    createdAt: h.created_at,
    updatedAt: h.updated_at,
    _storage: "create_post_history",
  };
}

function toHistoryRow(payload) {
  const meta = {
    taskId: String(payload.taskId || ""),
    taskAutoNumber: payload.taskAutoNumber || "",
    taskTitle: payload.taskTitle || "",
    campaignId: payload.campaignId || null,
    milestoneId: payload.milestoneId || null,
    imageUrl: payload.imageUrl || "",
    hashtags: Array.isArray(payload.hashtags) ? payload.hashtags : [],
    aiPrompt: payload.aiPrompt || "",
    chatHistory: Array.isArray(payload.chatHistory) ? payload.chatHistory : [],
    scheduledAt: payload.scheduledAt || null,
    publishedAt: payload.publishedAt || null,
    errorMessage: payload.errorMessage || "",
    createdBy: payload.createdBy || "",
  };
  return {
    user_id: payload.userId,
    type: HISTORY_TYPE_ID,
    platform: payload.platform || "LinkedIn",
    subject: payload.title || payload.taskTitle || "LinkedIn Task Post",
    content: String(payload.content || ""),
    status: payload.status || "Draft",
    recipient: String(payload.taskId || ""),
    recipient_name: payload.scheduledAt ? String(payload.scheduledAt) : null,
    company: JSON.stringify(meta),
    sent_via:
      payload.status === "Scheduled"
        ? "Task Post Scheduler"
        : payload.status === "Published"
        ? "Task LinkedIn Publisher"
        : "Task Post Studio",
    updated_at: new Date().toISOString(),
  };
}

export async function listTaskPosts(supabase, { userId = null, isAdmin = false, taskId = "", status = "" } = {}) {
  try {
    let query = supabase
      .from("task_posts")
      .select("*")
      .order("updated_at", { ascending: false });

    if (taskId) query = query.eq("task_id", String(taskId));
    if (status) query = query.eq("status", String(status));
    if (userId && !isAdmin) query = query.eq("user_id", userId);

    const { data, error } = await query;
    if (error) {
      if (!isMissingTableError(error, "task_posts")) throw new Error(error.message);
    } else {
      return (data || []).map(formatFromTaskPostsRow);
    }
  } catch (err) {
    if (!isMissingTableError(err, "task_posts")) throw err;
  }

  let fallbackQuery = supabase
    .from("create_post_history")
    .select("*")
    .eq("type", HISTORY_TYPE_ID)
    .order("updated_at", { ascending: false });

  if (taskId) fallbackQuery = fallbackQuery.eq("recipient", String(taskId));
  if (status) fallbackQuery = fallbackQuery.eq("status", String(status));
  if (userId && !isAdmin) fallbackQuery = fallbackQuery.eq("user_id", userId);

  const { data: historyRows, error: histErr } = await fallbackQuery;
  if (histErr) {
    console.warn("task_posts fallback query warning:", histErr.message);
    return [];
  }
  return (historyRows || []).map(formatFromHistoryRow);
}

export async function getTaskPostById(supabase, id) {
  if (!isValidUuid(id)) return null;
  try {
    const { data, error } = await supabase
      .from("task_posts")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) {
      if (!isMissingTableError(error, "task_posts")) throw new Error(error.message);
    } else if (data) {
      return formatFromTaskPostsRow(data);
    }
  } catch (err) {
    if (!isMissingTableError(err, "task_posts")) throw err;
  }

  const { data: histRow, error: histErr } = await supabase
    .from("create_post_history")
    .select("*")
    .eq("id", id)
    .eq("type", HISTORY_TYPE_ID)
    .maybeSingle();
  if (histErr) return null;
  return formatFromHistoryRow(histRow);
}

export async function createTaskPost(supabase, payload) {
  const nowIso = new Date().toISOString();
  const row = {
    user_id: payload.userId,
    task_id: String(payload.taskId || ""),
    task_auto_number: payload.taskAutoNumber || "",
    task_title: payload.taskTitle || "",
    campaign_id: isValidUuid(payload.campaignId) ? payload.campaignId : null,
    milestone_id: isValidUuid(payload.milestoneId) ? payload.milestoneId : null,
    platform: payload.platform || "LinkedIn",
    title: payload.title || payload.taskTitle || "LinkedIn Task Post",
    content: String(payload.content || ""),
    image_url: String(payload.imageUrl || ""),
    hashtags: Array.isArray(payload.hashtags) ? payload.hashtags : [],
    ai_prompt: String(payload.aiPrompt || ""),
    chat_history: Array.isArray(payload.chatHistory) ? payload.chatHistory : [],
    status: payload.status || "Draft",
    scheduled_at: payload.scheduledAt || null,
    published_at: payload.publishedAt || null,
    error_message: payload.errorMessage || "",
    created_by: payload.createdBy || "",
    created_at: nowIso,
    updated_at: nowIso,
  };

  try {
    const { data, error } = await supabase
      .from("task_posts")
      .insert(row)
      .select()
      .maybeSingle();
    if (error) {
      if (!isMissingTableError(error, "task_posts")) throw new Error(error.message);
    } else if (data) {
      return formatFromTaskPostsRow(data);
    }
  } catch (err) {
    if (!isMissingTableError(err, "task_posts")) throw err;
  }

  const histRow = {
    ...toHistoryRow(payload),
    created_at: nowIso,
  };
  const { data: hData, error: hErr } = await supabase
    .from("create_post_history")
    .insert(histRow)
    .select()
    .maybeSingle();
  if (hErr) throw new Error(hErr.message);
  return formatFromHistoryRow(hData);
}

export async function updateTaskPost(supabase, existing, updates) {
  const merged = { ...existing, ...updates };
  const nowIso = new Date().toISOString();

  if (existing._storage !== "create_post_history") {
    try {
      const { data, error } = await supabase
        .from("task_posts")
        .update({
          title: merged.title,
          content: merged.content,
          image_url: merged.imageUrl || "",
          hashtags: Array.isArray(merged.hashtags) ? merged.hashtags : [],
          ai_prompt: merged.aiPrompt || "",
          chat_history: Array.isArray(merged.chatHistory) ? merged.chatHistory : [],
          status: merged.status,
          scheduled_at: merged.scheduledAt || null,
          published_at: merged.publishedAt || null,
          error_message: merged.errorMessage || "",
          updated_at: nowIso,
        })
        .eq("id", existing.id)
        .select()
        .maybeSingle();

      if (error) {
        if (!isMissingTableError(error, "task_posts")) throw new Error(error.message);
      } else if (data) {
        return formatFromTaskPostsRow(data);
      }
    } catch (err) {
      if (!isMissingTableError(err, "task_posts")) throw err;
    }
  }

  const histPatch = toHistoryRow(merged);
  const { data: hData, error: hErr } = await supabase
    .from("create_post_history")
    .update(histPatch)
    .eq("id", existing.id)
    .select()
    .maybeSingle();
  if (hErr) throw new Error(hErr.message);
  return formatFromHistoryRow(hData);
}

export async function deleteTaskPost(supabase, id) {
  try {
    const { error } = await supabase.from("task_posts").delete().eq("id", id);
    if (!error) return true;
    if (!isMissingTableError(error, "task_posts")) throw new Error(error.message);
  } catch (err) {
    if (!isMissingTableError(err, "task_posts")) throw err;
  }

  const { error: hErr } = await supabase
    .from("create_post_history")
    .delete()
    .eq("id", id)
    .eq("type", HISTORY_TYPE_ID);
  if (hErr) throw new Error(hErr.message);
  return true;
}

export function composeLinkedInPostText(post) {
  const base = String(post?.content || "").trim();
  const tags = Array.isArray(post?.hashtags)
    ? post.hashtags
        .map((t) => String(t || "").trim())
        .filter(Boolean)
        .map((t) => (t.startsWith("#") ? t : `#${t}`))
    : [];
  if (!tags.length) return base;
  const lower = base.toLowerCase();
  const missingTags = tags.filter((tag) => !lower.includes(tag.toLowerCase()));
  if (!missingTags.length) return base;
  return `${base}\n\n${missingTags.join(" ")}`.trim();
}

export async function logPostHistory(supabase, { userId, post, status, sentVia }) {
  if (post?._storage === "create_post_history") return;
  try {
    await supabase.from("create_post_history").insert({
      user_id: userId,
      type: "Task Post",
      platform: post.platform || "LinkedIn",
      subject: post.title || post.taskTitle || "LinkedIn Task Post",
      content: composeLinkedInPostText(post),
      status,
      sent_via: sentVia || "Task Post Studio",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("create_post_history sync warning:", err?.message || err);
  }
}

export async function publishTaskPostNow(supabase, post, { sentVia = "Task Post Studio" } = {}) {
  const text = composeLinkedInPostText(post);
  if (!text) {
    throw new Error("Post content cannot be empty.");
  }

  let { accessToken, authorUrn } = await getLinkedInCredentials(supabase, post.userId);
  if (!accessToken) {
    const err = new Error("LinkedIn account is not connected. Please connect your LinkedIn account first.");
    err.connectRequired = true;
    err.connectUrl = "/api/integrations/connect?provider=linkedin";
    throw err;
  }

  if (!authorUrn) {
    authorUrn = await getLinkedInUrn(accessToken);
  }

  await publishLinkedInPost({
    accessToken,
    authorUrn,
    text,
    imageUrl: post.imageUrl || "",
    title: post.title || post.taskTitle || "",
  });

  const nowIso = new Date().toISOString();
  const updated = await updateTaskPost(supabase, post, {
    status: "Published",
    publishedAt: nowIso,
    errorMessage: "",
  });

  await logPostHistory(supabase, {
    userId: post.userId,
    post: updated,
    status: "Published",
    sentVia,
  });

  return updated;
}

const inFlightPostIds = new Set();

export async function processDueScheduledPosts(supabase, { userId = null } = {}) {
  const scheduled = await listTaskPosts(supabase, {
    userId,
    isAdmin: !userId,
    status: "Scheduled",
  });

  const nowMs = Date.now();
  const due = scheduled.filter((p) => {
    if (!p?.scheduledAt) return false;
    const t = Date.parse(p.scheduledAt);
    return Number.isFinite(t) && t <= nowMs;
  });

  const results = [];
  for (const post of due) {
    if (inFlightPostIds.has(post.id)) continue;
    inFlightPostIds.add(post.id);
    try {
      const published = await publishTaskPostNow(supabase, post, {
        sentVia: "Scheduled Auto-Publish",
      });
      results.push({ id: post.id, taskId: post.taskId, title: post.title, status: "Published", post: published });
    } catch (err) {
      const message = err?.message || "Scheduled LinkedIn publish failed.";
      await updateTaskPost(supabase, post, {
        status: "Failed",
        errorMessage: message,
      }).catch(() => {});
      await logPostHistory(supabase, {
        userId: post.userId,
        post,
        status: "Failed",
        sentVia: "Scheduled Auto-Publish",
      });
      results.push({ id: post.id, taskId: post.taskId, title: post.title, status: "Failed", error: message });
    } finally {
      inFlightPostIds.delete(post.id);
    }
  }

  return results;
}
