import { composeSocialCaption } from "./socialCaption";
import { computeAutoNumberMap } from "./objectUtils";
import { normalizeSocialPlatform, publishToSocialPlatform, submissionAccount } from "./socialPublisher";
import { notifyManagersForApproval } from "./notificationsStore";

const HISTORY_TYPE_ID = "task_linkedin_post";
const STANDALONE_HISTORY_TYPE_ID = "social_post_approval";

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
    platform: normalizeSocialPlatform(r.platform || "LinkedIn"),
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
    approvalStatus: r.approval_status || "None",
    requestedAction: r.requested_action || "",
    requestedById: r.requested_by_id || "",
    requestedByName: r.requested_by_name || "",
    requestedAt: r.requested_at || null,
    reviewedById: r.reviewed_by_id || "",
    reviewedByName: r.reviewed_by_name || "",
    reviewedAt: r.reviewed_at || null,
    rejectionReason: r.rejection_reason || "",
    accountId: r.account_id || "",
    accountName: r.account_name || "",
    externalId: r.external_id || "",
    sourceType: "task_post",
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    _storage: "task_posts",
    _historyType: HISTORY_TYPE_ID,
  };
}

function formatFromHistoryRow(h) {
  if (!h) return null;
  const meta = safeParseJson(h.company, {});
  const histType = h.type || HISTORY_TYPE_ID;
  const isStandalone = histType === STANDALONE_HISTORY_TYPE_ID;
  return {
    id: h.id,
    userId: h.user_id,
    taskId: isStandalone ? "" : h.recipient || meta.taskId || "",
    taskAutoNumber: meta.taskAutoNumber || "",
    taskTitle: meta.taskTitle || "",
    campaignId: meta.campaignId || null,
    milestoneId: meta.milestoneId || null,
    platform: normalizeSocialPlatform(h.platform || meta.platform || "LinkedIn"),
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
    approvalStatus: meta.approvalStatus || "None",
    requestedAction: meta.requestedAction || "",
    requestedById: meta.requestedById || "",
    requestedByName: meta.requestedByName || meta.createdBy || "",
    requestedAt: meta.requestedAt || null,
    reviewedById: meta.reviewedById || "",
    reviewedByName: meta.reviewedByName || "",
    reviewedAt: meta.reviewedAt || null,
    rejectionReason: meta.rejectionReason || "",
    accountId: meta.accountId || "",
    accountName: meta.accountName || "",
    externalId: meta.externalId || "",
    sourceType: isStandalone ? "create_post" : "task_post",
    createdAt: h.created_at,
    updatedAt: h.updated_at,
    _storage: "create_post_history",
    _historyType: histType,
  };
}

function toHistoryRow(payload) {
  const histType = payload._historyType || (payload.taskId ? HISTORY_TYPE_ID : STANDALONE_HISTORY_TYPE_ID);
  const meta = {
    accountId: payload.accountId || "",
    accountName: payload.accountName || "",
    externalId: payload.externalId || "",
    taskId: String(payload.taskId || ""),
    taskAutoNumber: payload.taskAutoNumber || "",
    taskTitle: payload.taskTitle || "",
    campaignId: payload.campaignId || null,
    milestoneId: payload.milestoneId || null,
    platform: normalizeSocialPlatform(payload.platform || "LinkedIn"),
    imageUrl: payload.imageUrl || "",
    hashtags: Array.isArray(payload.hashtags) ? payload.hashtags : [],
    aiPrompt: payload.aiPrompt || "",
    chatHistory: Array.isArray(payload.chatHistory) ? payload.chatHistory : [],
    scheduledAt: payload.scheduledAt || null,
    publishedAt: payload.publishedAt || null,
    errorMessage: payload.errorMessage || "",
    createdBy: payload.createdBy || "",
    approvalStatus: payload.approvalStatus || "None",
    requestedAction: payload.requestedAction || "",
    requestedById: payload.requestedById || "",
    requestedByName: payload.requestedByName || "",
    requestedAt: payload.requestedAt || null,
    reviewedById: payload.reviewedById || "",
    reviewedByName: payload.reviewedByName || "",
    reviewedAt: payload.reviewedAt || null,
    rejectionReason: payload.rejectionReason || "",
  };
  return {
    user_id: payload.userId,
    type: histType,
    platform: normalizeSocialPlatform(payload.platform || "LinkedIn"),
    subject: payload.title || payload.taskTitle || `${meta.platform} Post`,
    content: String(payload.content || ""),
    status: payload.status || "Draft",
    recipient: String(payload.taskId || ""),
    recipient_name: payload.scheduledAt ? String(payload.scheduledAt) : null,
    company: JSON.stringify(meta),
    sent_via:
      payload.status === "Pending Approval"
        ? "Post Approval Queue"
        : payload.status === "Rejected"
        ? "Manager Rejected"
        : payload.status === "Scheduled"
        ? "Approved Scheduler"
        : payload.status === "Published"
        ? "Approved Social Publisher"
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

export async function listStandaloneApprovalPosts(supabase, { userId = null, isAdmin = false, status = "" } = {}) {
  let q = supabase
    .from("create_post_history")
    .select("*")
    .eq("type", STANDALONE_HISTORY_TYPE_ID)
    .order("updated_at", { ascending: false });

  if (status) q = q.eq("status", String(status));
  if (userId && !isAdmin) q = q.eq("user_id", userId);

  const { data, error } = await q;
  if (error) {
    console.warn("standalone approval posts query warning:", error.message);
    return [];
  }
  return (data || []).map(formatFromHistoryRow);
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
    .in("type", [HISTORY_TYPE_ID, STANDALONE_HISTORY_TYPE_ID])
    .maybeSingle();
  if (histErr) return null;
  return formatFromHistoryRow(histRow);
}

function approvalColumns(post) {
  return {
    approval_status: post.approvalStatus || "None",
    requested_action: post.requestedAction || "",
    requested_by_id: post.requestedById || "",
    requested_by_name: post.requestedByName || "",
    requested_at: post.requestedAt || null,
    reviewed_by_id: post.reviewedById || "",
    reviewed_by_name: post.reviewedByName || "",
    reviewed_at: post.reviewedAt || null,
    rejection_reason: post.rejectionReason || "",
    account_id: post.accountId || "",
    account_name: post.accountName || "",
    external_id: post.externalId || "",
  };
}

async function bindSubmission(db, post) {
  const text = composeSocialCaption(post);
  const platform = normalizeSocialPlatform(post.platform);
  const account = await submissionAccount(db, {
    userId: post.userId, platform, text, imageUrl: post.imageUrl,
  });
  return { ...post, platform, ...account };
}

export async function createTaskPost(supabase, payload) {
  const nowIso = new Date().toISOString();
  if (payload.status === "Pending Approval") payload = await bindSubmission(supabase, payload);
  const row = {
    ...approvalColumns(payload),
    user_id: payload.userId,
    task_id: String(payload.taskId || ""),
    task_auto_number: payload.taskAutoNumber || "",
    task_title: payload.taskTitle || "",
    campaign_id: isValidUuid(payload.campaignId) ? payload.campaignId : null,
    milestone_id: isValidUuid(payload.milestoneId) ? payload.milestoneId : null,
    platform: normalizeSocialPlatform(payload.platform || "LinkedIn"),
    title: payload.title || payload.taskTitle || "Social Task Post",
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
    ...toHistoryRow({ ...payload, _historyType: HISTORY_TYPE_ID }),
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

export async function createStandaloneApprovalPost(supabase, payload) {
  payload = await bindSubmission(supabase, payload);
  const nowIso = new Date().toISOString();
  const histRow = {
    ...toHistoryRow({
      ...payload,
      taskId: "",
      _historyType: STANDALONE_HISTORY_TYPE_ID,
    }),
    created_at: nowIso,
  };
  const { data, error } = await supabase
    .from("create_post_history")
    .insert(histRow)
    .select()
    .maybeSingle();
  if (error) throw new Error(error.message);
  return formatFromHistoryRow(data);
}

function stalePost() {
  return Object.assign(new Error("This post has already changed. Refresh before trying again."), { status: 409 });
}

export async function updateTaskPost(supabase, existing, updates) {
  const merged = { ...existing, ...updates };
  const nowIso = new Date().toISOString();

  if (existing._storage !== "create_post_history") {
    try {
      const { data, error } = await supabase
        .from("task_posts")
        .update({
          ...approvalColumns(merged),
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
        .eq("status", existing.status)
        .eq("updated_at", existing.updatedAt)
        .select()
        .maybeSingle();

      if (error) {
        if (!isMissingTableError(error, "task_posts")) throw new Error(error.message);
      } else if (data) {
        return formatFromTaskPostsRow(data);
      } else throw stalePost();
    } catch (err) {
      if (!isMissingTableError(err, "task_posts")) throw err;
    }
  }

  const histPatch = toHistoryRow(merged);
  const { data: hData, error: hErr } = await supabase
    .from("create_post_history")
    .update(histPatch)
    .eq("id", existing.id)
    .eq("type", existing._historyType)
    .eq("status", existing.status)
    .eq("updated_at", existing.updatedAt)
    .select()
    .maybeSingle();
  if (hErr) throw new Error(hErr.message);
  if (!hData) throw stalePost();
  return formatFromHistoryRow(hData);
}

export async function deleteTaskPost(supabase, post) {
  const { data, error } = await supabase.from(post._storage).delete()
    .eq("id", post.id).eq("status", post.status).eq("updated_at", post.updatedAt).select("id").maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw stalePost();
}

export async function logPostHistory(supabase, { userId, post, status, sentVia }) {
  if (post?._storage === "create_post_history") return;
  try {
    await supabase.from("create_post_history").insert({
      user_id: userId,
      type: "Task Post",
      recipient: post.taskId,
      company: JSON.stringify({ postId: post.id, accountId: post.accountId, externalId: post.externalId }),
      platform: normalizeSocialPlatform(post.platform || "LinkedIn"),
      subject: post.title || post.taskTitle || "Social Task Post",
      content: composeSocialCaption(post),
      status,
      sent_via: sentVia || "Task Post Studio",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("create_post_history sync warning:", err?.message || err);
  }
}

export async function submitPostForApproval(
  supabase,
  post,
  { requestedAction = "publish_now", scheduledAt = null, requester } = {}
) {
  if (!post) throw new Error("Post not found.");
  if (post.status === "Rejected" || post.approvalStatus === "Rejected") {
    throw new Error("This post was rejected by a manager and can never be published.");
  }
  if (post.status === "Published") {
    throw new Error("This post is already published.");
  }
  const text = composeSocialCaption(post);
  if (!text) {
    throw new Error("Post content cannot be empty.");
  }

  let safeScheduledAt = null;
  if (requestedAction === "schedule") {
    const ts = scheduledAt ? Date.parse(scheduledAt) : NaN;
    if (!Number.isFinite(ts) || ts <= Date.now()) {
      throw new Error("Please select a future date and time to schedule this post.");
    }
    safeScheduledAt = new Date(ts).toISOString();
  }

  const nowIso = new Date().toISOString();
  const bound = await bindSubmission(supabase, post);
  const updated = await updateTaskPost(supabase, bound, {
    status: "Pending Approval",
    approvalStatus: "Pending",
    requestedAction: requestedAction === "schedule" ? "schedule" : "publish_now",
    scheduledAt: safeScheduledAt,
    requestedById: String(requester?.id || post.userId || ""),
    requestedByName: String(requester?.name || requester?.email || post.createdBy || ""),
    requestedAt: nowIso,
    reviewedById: "",
    reviewedByName: "",
    reviewedAt: null,
    rejectionReason: "",
    errorMessage: "",
  });

  await logPostHistory(supabase, {
    userId: post.userId,
    post: updated,
    status: "Pending Approval",
    sentVia: "Submitted for Manager Approval",
  });

  await notifyManagersForApproval(supabase, updated, { actor: requester });

  return updated;
}

export async function publishTaskPostNow(supabase, post, { sentVia = "Manager Approval" } = {}) {
  if (post.status === "Rejected" || post.approvalStatus === "Rejected") {
    throw new Error("This post was rejected by a manager and can never be published.");
  }
  if (post.approvalStatus !== "Approved") {
    throw new Error("Manager approval is required before publishing this post.");
  }

  const text = composeSocialCaption(post);
  if (!text) {
    throw new Error("Post content cannot be empty.");
  }

  if (post.status !== "Publishing") throw new Error("Publishing must be claimed first.");
  const targetAccountUserId = post.userId;
  const result = await publishToSocialPlatform(supabase, {
    accountId: post.accountId,
    userId: targetAccountUserId,
    platform: post.platform || "LinkedIn",
    text,
    imageUrl: post.imageUrl || "",
    title: post.title || post.taskTitle || "",
  });

  const nowIso = new Date().toISOString();
  const updated = await updateTaskPost(supabase, post, {
    status: "Published",
    publishedAt: nowIso,
    externalId: result.externalId || "",
    errorMessage: "",
  });

  await logPostHistory(supabase, {
    userId: targetAccountUserId,
    post: updated,
    status: "Published",
    sentVia,
  });

  return updated;
}

export async function listApprovalPosts(supabase, { status = "", platform = "", search = "" } = {}) {
  const [taskPosts, standalonePosts] = await Promise.all([
    listTaskPosts(supabase, { isAdmin: true }),
    listStandaloneApprovalPosts(supabase, { isAdmin: true }),
  ]);

  const combined = [...taskPosts, ...standalonePosts].filter(
    (p) =>
      p.status === "Pending Approval" ||
      p.status === "Scheduled" ||
      p.status === "Publishing" ||
      p.status === "Published" ||
      p.status === "Rejected" ||
      p.status === "Failed" ||
      (p.approvalStatus && p.approvalStatus !== "None")
  );

  const numMap = computeAutoNumberMap(combined, "APR", 3);
  const q = String(search || "").trim().toLowerCase();
  const statusFilter = String(status || "").trim();
  const platformFilter = String(platform || "").trim().toLowerCase();

  return combined
    .map((p) => ({
      ...p,
      autoNumber: numMap.get(String(p.id)) || "APR-001",
    }))
    .filter((p) => {
      if (statusFilter && statusFilter !== "all" && p.status !== statusFilter) return false;
      if (platformFilter && platformFilter !== "all" && String(p.platform || "").toLowerCase() !== platformFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(p.autoNumber).toLowerCase().includes(q) ||
        String(p.title || "").toLowerCase().includes(q) ||
        String(p.content || "").toLowerCase().includes(q) ||
        String(p.platform || "").toLowerCase().includes(q) ||
        String(p.requestedByName || p.createdBy || "").toLowerCase().includes(q) ||
        String(p.taskAutoNumber || "").toLowerCase().includes(q) ||
        String(p.taskTitle || "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const aPending = a.status === "Pending Approval" ? 0 : 1;
      const bPending = b.status === "Pending Approval" ? 0 : 1;
      if (aPending !== bPending) return aPending - bPending;
      return (
        Date.parse(b.requestedAt || b.updatedAt || b.createdAt || 0) -
        Date.parse(a.requestedAt || a.updatedAt || a.createdAt || 0)
      );
    });
}

export async function reviewSocialPostApproval(
  supabase,
  postId,
  { decision, reason = "", scheduledAt = null, overrideAction = "", expectedUpdatedAt, reviewer } = {}
) {
  const existing = await getTaskPostById(supabase, postId);
  if (!existing) throw new Error("Post not found.");

  if (existing.status === "Published") {
    throw new Error("This post is already published.");
  }

  if (expectedUpdatedAt && existing.updatedAt !== expectedUpdatedAt) throw stalePost();
  if (!["Pending Approval", "Rejected", "Failed", "Scheduled"].includes(existing.status) ||
      (existing.status === "Scheduled" && decision !== "reject")) throw stalePost();
  const nowIso = new Date().toISOString();
  const reviewerMeta = {
    reviewedById: String(reviewer?.id || ""),
    reviewedByName: String(reviewer?.name || reviewer?.email || "Manager"),
    reviewedAt: nowIso,
  };

  if (decision === "reject") {
    const cleanReason = String(reason || "").trim() || "Rejected by manager";
    const rejected = await updateTaskPost(supabase, existing, {
      ...reviewerMeta,
      status: "Rejected",
      approvalStatus: "Rejected",
      rejectionReason: cleanReason,
      errorMessage: "",
    });
    await logPostHistory(supabase, {
      userId: existing.requestedById || existing.userId,
      post: rejected,
      status: "Rejected",
      sentVia: `Rejected by ${reviewerMeta.reviewedByName}`,
    });
    return { post: rejected, outcome: "rejected" };
  }

  if (decision !== "approve") {
    throw new Error("Invalid decision. Use approve or reject.");
  }

  const explicit = overrideAction === "schedule" || Boolean(scheduledAt);
  const proposed = explicit ? scheduledAt : existing.requestedAction === "schedule" && overrideAction !== "publish_now" ? existing.scheduledAt : null;
  const when = proposed ? Date.parse(proposed) : NaN;
  const schedule = Number.isFinite(when) && when > Date.now();
  if (explicit && !schedule) throw new Error("Please select a future date and time.");
  // Claim the exact reviewed row before calling either provider. Cron and session
  // workers use the same compare-and-set so only one caller can publish.
  const approvedRecord = await updateTaskPost(supabase, existing, {
    ...reviewerMeta, approvalStatus: "Approved", rejectionReason: "", errorMessage: "",
    status: schedule ? "Scheduled" : "Publishing",
    requestedAction: schedule ? "schedule" : "publish_now",
    scheduledAt: schedule ? new Date(when).toISOString() : null,
  });
  if (schedule) {
    await logPostHistory(supabase, {
      userId: existing.userId, post: approvedRecord, status: "Scheduled",
      sentVia: "Approved & Scheduled by " + reviewerMeta.reviewedByName,
    });
    return { post: approvedRecord, outcome: "scheduled" };
  }

  // Immediate publish (for "publish_now" OR scheduled time already passed)
  try {
    const published = await publishTaskPostNow(supabase, approvedRecord, {
      sentVia: `Approved & Published by ${reviewerMeta.reviewedByName}`,
    });
    return { post: published, outcome: "published_now" };
  } catch (pubErr) {
    await updateTaskPost(supabase, approvedRecord, {
      status: "Failed",
      errorMessage: pubErr?.message || "Social publish failed after approval.",
    }).catch(() => {});
    throw pubErr;
  }
}

const inFlightPostIds = new Set();

export async function processDueScheduledPosts(supabase, { userId = null } = {}) {
  const [taskScheduled, standaloneScheduled] = await Promise.all([
    listTaskPosts(supabase, {
      userId,
      isAdmin: !userId,
      status: "Scheduled",
    }),
    listStandaloneApprovalPosts(supabase, {
      userId,
      isAdmin: !userId,
      status: "Scheduled",
    }),
  ]);

  const scheduled = [...taskScheduled, ...standaloneScheduled];
  const nowMs = Date.now();
  const due = scheduled.filter((p) => {
    if (p?.status === "Rejected" || p?.approvalStatus !== "Approved") return false;
    if (!p?.scheduledAt) return false;
    const t = Date.parse(p.scheduledAt);
    return Number.isFinite(t) && t <= nowMs;
  });

  const results = [];
  for (const post of due) {
    if (inFlightPostIds.has(post.id)) continue;
    inFlightPostIds.add(post.id);
    let claimed;
    try {
      claimed = await updateTaskPost(supabase, post, { status: "Publishing" });
      const published = await publishTaskPostNow(supabase, claimed, {
        sentVia: "Scheduled Auto-Publish",
      });
      results.push({ id: post.id, taskId: post.taskId, title: post.title, status: "Published", post: published });
    } catch (err) {
      if (!claimed && err.status === 409) continue;
      const message = err?.message || "Scheduled social publish failed.";
      if (claimed) await updateTaskPost(supabase, claimed, {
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
