import { getUserManagerMap } from "./userManagerStore";
import { formatDateTimeIST } from "./objectUtils";

export const NOTIFICATION_HISTORY_TYPE = "user_notification";

function parseMeta(raw) {
  try {
    if (raw && String(raw).trim().startsWith("{")) {
      return JSON.parse(raw);
    }
  } catch {}
  return {};
}

function formatNotificationRow(row) {
  const meta = parseMeta(row?.company);
  return {
    id: String(row.id),
    userId: String(row.user_id || ""),
    category: String(row.platform || meta.category || "general"),
    title: String(row.subject || "Notification"),
    message: String(row.content || ""),
    read: String(row.status || "Unread") === "Read",
    href: String(meta.href || "/dashboard"),
    actorId: String(meta.actorId || ""),
    actorName: String(row.sent_via || meta.actorName || ""),
    entityId: String(meta.entityId || ""),
    readAt: meta.readAt || null,
    createdAt: row.created_at,
  };
}

export async function createNotificationsForUsers(
  supabase,
  recipientUserIds = [],
  { category = "general", title, message = "", href = "/dashboard", actorId = "", actorName = "", entityId = "" } = {}
) {
  try {
    const cleanIds = [...new Set((recipientUserIds || []).map((id) => String(id || "").trim()).filter(Boolean))];
    if (!cleanIds.length || !title) return [];

    const nowIso = new Date().toISOString();
    const companyJson = JSON.stringify({
      category,
      href,
      actorId: String(actorId || ""),
      actorName: String(actorName || ""),
      entityId: String(entityId || ""),
    });

    const rows = cleanIds.map((uid) => ({
      user_id: uid,
      type: NOTIFICATION_HISTORY_TYPE,
      platform: category,
      subject: String(title).slice(0, 200),
      content: String(message || "").slice(0, 800),
      company: companyJson,
      status: "Unread",
      sent_via: String(actorName || "System"),
      created_at: nowIso,
      updated_at: nowIso,
    }));

    const { data, error } = await supabase.from("create_post_history").insert(rows).select("*");
    if (error) {
      console.warn("Notification insert warning:", error.message);
      return [];
    }
    return (data || []).map(formatNotificationRow);
  } catch (err) {
    console.warn("createNotificationsForUsers warning:", err?.message || err);
    return [];
  }
}

export async function notifyTaskAssigned(
  supabase,
  { taskId, taskTitle, assigneeId, actor, isMilestoneTask = false } = {}
) {
  const targetUserId = String(assigneeId || "").trim();
  if (!targetUserId) return [];

  const actorName = String(actor?.name || actor?.email || "Admin").trim();
  const routeId = isMilestoneTask && !String(taskId).startsWith("milestone:") ? `milestone:${taskId}` : String(taskId || "");
  const href = routeId ? `/tasks/${encodeURIComponent(routeId)}` : "/my-tasks";

  return createNotificationsForUsers(supabase, [targetUserId], {
    category: "task_assigned",
    title: "New Task Assigned to You",
    message: `${actorName} assigned "${String(taskTitle || "Untitled Task")}" to you.`,
    href,
    actorId: actor?.id || "",
    actorName,
    entityId: routeId,
  });
}

export async function notifyManagersForApproval(supabase, post, { actor } = {}) {
  try {
    const { data: users, error } = await supabase.from("users").select("id,name,email,status");
    if (error || !Array.isArray(users)) return [];

    const activeUsers = users.filter((u) => String(u?.status || "Active") === "Active");
    const { map: managerMap } = await getUserManagerMap(supabase, activeUsers.map(u => u.id));
    const managerIds = activeUsers
      .filter((u) => Boolean(managerMap.get(String(u.id))))
      .map((u) => String(u.id));

    if (!managerIds.length) return [];

    const requesterName = String(
      actor?.name || actor?.email || post?.requestedByName || post?.createdBy || "Team member"
    ).trim();
    const actionText =
      post?.requestedAction === "schedule" && post?.scheduledAt
        ? `requested to schedule for ${formatDateTimeIST(post.scheduledAt)}`
        : "submitted for immediate publish";
    const platform = post?.platform || "LinkedIn";
    const href = post?.id ? `/post-approvals/${encodeURIComponent(post.id)}` : "/post-approvals";

    return createNotificationsForUsers(supabase, managerIds, {
      category: "post_approval",
      title: `${platform} Post Waiting Approval`,
      message: `${requesterName} ${actionText}: "${String(post?.title || "Untitled Post")}".`,
      href,
      actorId: actor?.id || post?.requestedById || "",
      actorName: requesterName,
      entityId: String(post?.id || ""),
    });
  } catch (err) {
    console.warn("notifyManagersForApproval warning:", err?.message || err);
    return [];
  }
}

export async function notifyMeetingScheduled(
  supabase,
  { meeting, actor, isUpdate = false } = {}
) {
  if (!meeting) return [];
  const actorId = String(actor?.id || "").trim();
  const actorName = String(actor?.name || actor?.email || "Organizer").trim();
  const recipients = (Array.isArray(meeting.attendees) ? meeting.attendees : [])
    .map((id) => String(id || "").trim())
    .filter((id) => Boolean(id) && id !== actorId);

  if (!recipients.length) return [];

  const timeText = meeting.start_time ? formatDateTimeIST(meeting.start_time) : "upcoming time";
  const typeLabel = meeting.meeting_type === "Offline" ? "Offline" : "Online";

  return createNotificationsForUsers(supabase, recipients, {
    category: "meeting_scheduled",
    title: isUpdate ? "Meeting Schedule Updated" : "New Meeting Scheduled",
    message: `${actorName} ${isUpdate ? "updated" : "scheduled"} "${meeting.title}" (${typeLabel}) for ${timeText}.`,
    href: "/calendar",
    actorId,
    actorName,
    entityId: String(meeting.id || ""),
  });
}

export async function listUserNotifications(supabase, userId, { limit = 30 } = {}) {
  const uid = String(userId || "").trim();
  if (!uid) return { notifications: [], unreadCount: 0 };

  const { data, error } = await supabase
    .from("create_post_history")
    .select("*")
    .eq("type", NOTIFICATION_HISTORY_TYPE)
    .eq("user_id", uid)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.warn("listUserNotifications warning:", error.message);
    return { notifications: [], unreadCount: 0 };
  }

  const notifications = (data || []).map(formatNotificationRow);
  const unreadCount = notifications.filter((n) => !n.read).length;
  return { notifications, unreadCount };
}

export async function markNotificationsRead(supabase, userId, { id = null, markAll = false } = {}) {
  const uid = String(userId || "").trim();
  if (!uid) return 0;

  const nowIso = new Date().toISOString();

  if (markAll) {
    const { data } = await supabase
      .from("create_post_history")
      .select("id,company")
      .eq("type", NOTIFICATION_HISTORY_TYPE)
      .eq("user_id", uid)
      .eq("status", "Unread");

    for (const row of data || []) {
      const meta = parseMeta(row.company);
      await supabase
        .from("create_post_history")
        .update({
          status: "Read",
          company: JSON.stringify({ ...meta, readAt: nowIso }),
          updated_at: nowIso,
        })
        .eq("id", row.id)
        .eq("user_id", uid);
    }
    return 0;
  }

  if (id) {
    const { data: row } = await supabase
      .from("create_post_history")
      .select("id,company")
      .eq("id", id)
      .eq("type", NOTIFICATION_HISTORY_TYPE)
      .eq("user_id", uid)
      .maybeSingle();

    if (row) {
      const meta = parseMeta(row.company);
      await supabase
        .from("create_post_history")
        .update({
          status: "Read",
          company: JSON.stringify({ ...meta, readAt: nowIso }),
          updated_at: nowIso,
        })
        .eq("id", id)
        .eq("user_id", uid);
    }
  }

  const { unreadCount } = await listUserNotifications(supabase, uid, { limit: 50 });
  return unreadCount;
}
