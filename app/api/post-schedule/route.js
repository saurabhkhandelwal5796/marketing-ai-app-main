import { composeSocialCaption } from "../../../lib/socialCaption";
import { NextResponse } from "next/server";
import { getSessionFromCookies } from "../../../lib/authSession";
import { getSupabaseServerClient } from "../../../lib/supabaseServer";
import { listStandaloneApprovalPosts, listTaskPosts } from "../../../lib/taskPostsStore";
import { computeAutoNumberMap } from "../../../lib/objectUtils";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function toISTYmd(input) {
  if (!input) return null;
  const raw = String(input).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const map = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  if (!map.year || !map.month || !map.day) return null;
  return `${map.year}-${map.month}-${map.day}`;
}

function getTodayIST() {
  return toISTYmd(new Date().toISOString());
}

function daysInMonth(year, month1Based) {
  return new Date(year, month1Based, 0).getDate();
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function getDaysInYear(year) {
  return isLeapYear(year) ? 366 : 365;
}

function buildDayStatus({ isPast, publishedCount, scheduledCount, draftCount, tasksCount, assignedTasksCount = 0 }) {
  if (publishedCount > 0) return "Published";
  if (scheduledCount > 0) return "Scheduled";
  if (draftCount > 0 || assignedTasksCount > 0) return "Task Assigned";
  if (tasksCount > 0) return "Task Unassigned";
  if (isPast) return "No Post Published";
  return "Unscheduled";
}

export async function GET(req) {
  try {
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const yearParam = searchParams.get("year");
    const monthParam = searchParams.get("month");
    const dayParam = searchParams.get("day");

    const supabase = getSupabaseServerClient();

    // 1. Fetch Task Posts + Standalone Social Approval Posts
    const [taskPosts, standaloneApprovalPosts] = await Promise.all([
      listTaskPosts(supabase, {
        userId: session.id,
        isAdmin: !!session.is_admin,
      }),
      listStandaloneApprovalPosts(supabase, {
        userId: session.id,
        isAdmin: !!session.is_admin,
      }),
    ]);

    // 2. Fetch legacy standalone social posts from create_post_history (excluding emails, task mirrors, generation logs & system flags)
    const ALLOWED_LEGACY_POST_STATUSES = new Set([
      "published",
      "posted",
      "posted to linkedin",
      "sent",
      "scheduled",
      "pending approval",
      "rejected",
      "failed",
    ]);
    let standalonePosts = [];
    try {
      let histQ = supabase
        .from("create_post_history")
        .select("*")
        .not("type", "in", '("task_linkedin_post","social_post_approval","user_manager_flag","user_notification","Task Post")')
        .order("created_at", { ascending: false })
        .limit(500);
      if (!session.is_admin) histQ = histQ.eq("user_id", session.id);
      const { data: histData, error: histErr } = await histQ;
      if (!histErr && Array.isArray(histData)) {
        standalonePosts = histData.filter((h) => {
          const plat = String(h?.platform || "").toLowerCase();
          const st = String(h?.status || "").trim().toLowerCase();
          return (
            plat !== "system" &&
            !plat.includes("gmail") &&
            !plat.includes("outlook") &&
            !plat.includes("email") &&
            ALLOWED_LEGACY_POST_STATUSES.has(st)
          );
        });
      }
    } catch {}

    // 3. Fetch Tasks + Milestone Tasks (same visibility rules as /api/tasks)
    let tasksQ = supabase
      .from("tasks")
      .select("id,title,description,assignee_id,priority,status,task_type,due_date,campaign_id,created_at")
      .order("created_at", { ascending: false });
    if (!session.is_admin) tasksQ = tasksQ.eq("assignee_id", session.id);

    const runMilestoneTasksQ = async (withDesc) => {
      const cols = withDesc
        ? "id,milestone_id,title,description,task_type,assignee_id,priority,status,due_date,created_at,milestones!inner(id,title,campaign_id,end_date)"
        : "id,milestone_id,title,task_type,assignee_id,priority,status,due_date,created_at,milestones!inner(id,title,campaign_id,end_date)";
      let mq = supabase.from("milestone_tasks").select(cols).order("created_at", { ascending: false });
      if (!session.is_admin) mq = mq.eq("assignee_id", session.id);
      return mq;
    };

    const [tasksRes, usersRes, campsRes] = await Promise.all([
      tasksQ,
      supabase.from("users").select("id,name,email,role,avatar").order("name"),
      supabase.from("campaigns").select("id,name,campaign_no"),
    ]);

    let { data: mTaskRows, error: mTaskErr } = await runMilestoneTasksQ(true);
    if (mTaskErr && /description/i.test(String(mTaskErr.message || ""))) {
      const retry = await runMilestoneTasksQ(false);
      mTaskRows = retry.data;
      mTaskErr = retry.error;
    }

    const usersList = Array.isArray(usersRes.data) ? usersRes.data : [];
    const userById = new Map(usersList.map((u) => [u.id, u]));
    const campById = new Map((campsRes.data || []).map((c) => [c.id, c]));

    const normalizedTasks = [
      ...(tasksRes.data || []).map((t) => ({
        ...t,
        source: "tasks",
      })),
      ...(mTaskRows || []).map((row) => ({
        id: `milestone:${row.id}`,
        title: row.title || "",
        description: row.description || "",
        assignee_id: row.assignee_id || null,
        priority: row.priority || "Medium",
        status:
          row.status === "Completed" ? "Done" : row.status === "In Progress" ? "In Progress" : "To Do",
        task_type: row.task_type || "Generic Task",
        due_date: row.due_date || row?.milestones?.end_date || null,
        campaign_id: row?.milestones?.campaign_id || null,
        milestone_id: row.milestone_id || null,
        milestone_name: row?.milestones?.title || null,
        created_at: row.created_at,
        source: "milestone_tasks",
      })),
    ];

    const autoNumMap = computeAutoNumberMap(normalizedTasks, "TSK", 3);
    const taskById = new Map();
    const tasksWithMeta = normalizedTasks.map((t) => {
      const assignee = t.assignee_id ? userById.get(t.assignee_id) || null : null;
      const camp = t.campaign_id ? campById.get(t.campaign_id) || null : null;
      const enriched = {
        ...t,
        auto_number: autoNumMap.get(String(t.id)) || "TSK-001",
        assignee_name: assignee?.name || "Unassigned",
        assignee_avatar: assignee?.avatar || "",
        campaign_name: camp?.name || null,
        campaign_no: camp?.campaign_no ? `C-${String(camp.campaign_no).padStart(3, "0")}` : null,
        dateYmd: toISTYmd(t.due_date || t.created_at),
      };
      taskById.set(String(t.id), enriched);
      return enriched;
    });

    // Combine posts & assign each post to an IST date (YYYY-MM-DD), keeping accurate statuses
    const normalizedPosts = [
      ...[...taskPosts, ...standaloneApprovalPosts].map((p) => {
        const linkedTask = p.taskId ? taskById.get(String(p.taskId)) || null : null;
        const effectiveIso =
          p.status === "Published"
            ? p.publishedAt || p.updatedAt || p.createdAt
            : p.status === "Scheduled"
            ? p.scheduledAt
            : p.scheduledAt || p.requestedAt || linkedTask?.due_date || p.updatedAt || p.createdAt;
        return {
          id: p.id,
          source: p.sourceType || (p.taskId ? "task_post" : "create_post"),
          taskId: p.taskId || null,
          taskAutoNumber: p.taskAutoNumber || linkedTask?.auto_number || "",
          taskTitle: p.taskTitle || linkedTask?.title || "",
          assigneeName: linkedTask?.assignee_name || p.requestedByName || p.createdBy || "",
          platform: p.platform || "LinkedIn",
          title: p.title || p.taskTitle || `${p.platform || "Social"} Post`,
          content: composeSocialCaption(p),
          accountName: p.accountName,
          externalId: p.externalId,
          imageUrl: p.imageUrl || "",
          status: p.status || "Draft",
          scheduledAt: p.scheduledAt || null,
          publishedAt: p.publishedAt || null,
          updatedAt: p.updatedAt || p.createdAt,
          dateYmd: toISTYmd(effectiveIso),
        };
      }),
      ...standalonePosts.map((h) => {
        let parsedImg = "";
        try {
          if (h.company && String(h.company).trim().startsWith("{")) {
            parsedImg = JSON.parse(h.company)?.imageUrl || "";
          }
        } catch {}
        const rawStatus = String(h.status || "Published").trim();
        const normalizedStatus =
          rawStatus === "Posted" || rawStatus === "Sent" || rawStatus === "Posted to LinkedIn"
            ? "Published"
            : rawStatus;
        return {
          id: `hist-${h.id}`,
          source: "create_post",
          taskId: null,
          taskAutoNumber: "",
          taskTitle: "",
          assigneeName: "",
          platform: h.platform || "LinkedIn",
          title: h.subject || `${h.platform || "Social"} Post`,
          content: h.content || "",
          imageUrl: parsedImg,
          status: normalizedStatus,
          scheduledAt: null,
          publishedAt: normalizedStatus === "Published" ? h.updated_at || h.created_at : null,
          updatedAt: h.updated_at || h.created_at,
          dateYmd: toISTYmd(h.updated_at || h.created_at),
        };
      }),
    ];

    // Group posts and tasks by dateYmd
    const postsByDate = new Map();
    for (const post of normalizedPosts) {
      if (!post.dateYmd) continue;
      if (!postsByDate.has(post.dateYmd)) postsByDate.set(post.dateYmd, []);
      postsByDate.get(post.dateYmd).push(post);
    }

    const tasksByDate = new Map();
    for (const task of tasksWithMeta) {
      if (!task.dateYmd) continue;
      if (!tasksByDate.has(task.dateYmd)) tasksByDate.set(task.dateYmd, []);
      tasksByDate.get(task.dateYmd).push(task);
    }

    const todayIST = getTodayIST();
    const currentYearNum = Number(todayIST.slice(0, 4));

    // Mode 4: Single Day Record (?day=YYYY-MM-DD)
    if (dayParam && /^\d{4}-\d{2}-\d{2}$/.test(dayParam)) {
      const dayPosts = postsByDate.get(dayParam) || [];
      const dayTasks = tasksByDate.get(dayParam) || [];
      const publishedCount = dayPosts.filter((p) => p.status === "Published").length;
      const scheduledCount = dayPosts.filter((p) => p.status === "Scheduled").length;
      const draftCount = dayPosts.filter(
        (p) => p.status !== "Published" && p.status !== "Scheduled" && p.status !== "Rejected"
      ).length;
      const assignedTasksCount = dayTasks.filter((t) => Boolean(t.assignee_id)).length;
      const isPast = dayParam < todayIST;
      const isToday = dayParam === todayIST;
      const dt = new Date(`${dayParam}T12:00:00Z`);

      return NextResponse.json({
        todayIST,
        day: {
          date: dayParam,
          autoNumber: `DAY-${dayParam}`,
          year: Number(dayParam.slice(0, 4)),
          month: Number(dayParam.slice(5, 7)),
          dayNumber: Number(dayParam.slice(8, 10)),
          weekday: WEEKDAYS[dt.getUTCDay()] || "",
          isPast,
          isToday,
          isFuture: dayParam > todayIST,
          status: buildDayStatus({
            isPast,
            publishedCount,
            scheduledCount,
            draftCount,
            tasksCount: dayTasks.length,
            assignedTasksCount,
          }),
          publishedCount,
          scheduledCount,
          draftCount,
          tasksCount: dayTasks.length,
          posts: dayPosts,
          tasks: dayTasks,
        },
      });
    }

    // Mode 3: Days List for Month (?year=YYYY&month=MM)
    if (yearParam && monthParam) {
      const yearNum = Number.parseInt(yearParam, 10);
      const monthNum = Number.parseInt(monthParam, 10);
      if (!Number.isFinite(yearNum) || !Number.isFinite(monthNum) || monthNum < 1 || monthNum > 12) {
        return NextResponse.json({ error: "Invalid year or month." }, { status: 400 });
      }
      const totalDays = daysInMonth(yearNum, monthNum);
      const mm = String(monthNum).padStart(2, "0");
      const days = [];
      for (let d = 1; d <= totalDays; d++) {
        const dd = String(d).padStart(2, "0");
        const dateStr = `${yearNum}-${mm}-${dd}`;
        const dayPosts = postsByDate.get(dateStr) || [];
        const dayTasks = tasksByDate.get(dateStr) || [];
        const publishedCount = dayPosts.filter((p) => p.status === "Published").length;
        const scheduledCount = dayPosts.filter((p) => p.status === "Scheduled").length;
        const draftCount = dayPosts.filter(
          (p) => p.status !== "Published" && p.status !== "Scheduled" && p.status !== "Rejected"
        ).length;
        const assignedTasksCount = dayTasks.filter((t) => Boolean(t.assignee_id)).length;
        const isPast = dateStr < todayIST;
        const isToday = dateStr === todayIST;
        const dt = new Date(`${dateStr}T12:00:00Z`);

        days.push({
          date: dateStr,
          autoNumber: `DAY-${dateStr}`,
          dayNumber: d,
          weekday: WEEKDAYS[dt.getUTCDay()] || "",
          isPast,
          isToday,
          isFuture: dateStr > todayIST,
          status: buildDayStatus({
            isPast,
            publishedCount,
            scheduledCount,
            draftCount,
            tasksCount: dayTasks.length,
            assignedTasksCount,
          }),
          publishedCount,
          scheduledCount,
          draftCount,
          tasksCount: dayTasks.length,
          posts: dayPosts,
          tasks: dayTasks,
        });
      }

      return NextResponse.json({
        todayIST,
        year: yearNum,
        month: monthNum,
        monthName: MONTH_NAMES[monthNum - 1],
        autoNumber: `MO-${yearNum}-${mm}`,
        days,
      });
    }

    // Mode 2: Months List for Year (?year=YYYY)
    if (yearParam) {
      const yearNum = Number.parseInt(yearParam, 10);
      if (!Number.isFinite(yearNum) || yearNum < 2000 || yearNum > 2100) {
        return NextResponse.json({ error: "Invalid year." }, { status: 400 });
      }
      const months = [];
      for (let m = 1; m <= 12; m++) {
        const mm = String(m).padStart(2, "0");
        const prefix = `${yearNum}-${mm}-`;
        const totalDays = daysInMonth(yearNum, m);

        let publishedCount = 0;
        let scheduledCount = 0;
        let draftCount = 0;
        let tasksCount = 0;
        let coveredDays = 0;
        let missingPastDays = 0;
        let unscheduledFutureDays = 0;

        for (let d = 1; d <= totalDays; d++) {
          const dateStr = `${prefix}${String(d).padStart(2, "0")}`;
          const dp = postsByDate.get(dateStr) || [];
          const dt = tasksByDate.get(dateStr) || [];
          const pub = dp.filter((p) => p.status === "Published").length;
          const sched = dp.filter((p) => p.status === "Scheduled").length;
          const drft = dp.filter(
            (p) => p.status !== "Published" && p.status !== "Scheduled" && p.status !== "Rejected"
          ).length;

          publishedCount += pub;
          scheduledCount += sched;
          draftCount += drft;
          tasksCount += dt.length;

          if (pub > 0 || sched > 0) {
            coveredDays += 1;
          } else if (dateStr < todayIST) {
            missingPastDays += 1;
          } else {
            unscheduledFutureDays += 1;
          }
        }

        const isPastMonth = `${yearNum}-${mm}` < todayIST.slice(0, 7);
        const isCurrentMonth = `${yearNum}-${mm}` === todayIST.slice(0, 7);

        months.push({
          year: yearNum,
          month: m,
          monthPadded: mm,
          autoNumber: `MO-${yearNum}-${mm}`,
          name: `${MONTH_NAMES[m - 1]} ${yearNum}`,
          shortName: MONTH_NAMES[m - 1],
          totalDays,
          coveredDays,
          coveragePct: Math.round((coveredDays / totalDays) * 100),
          publishedCount,
          scheduledCount,
          draftCount,
          tasksCount,
          missingPastDays,
          unscheduledFutureDays,
          status:
            scheduledCount > 0 && publishedCount === 0
              ? "Scheduled"
              : publishedCount > 0
              ? isCurrentMonth
                ? "Active"
                : "Completed"
              : isPastMonth
              ? "No Posts"
              : "Open",
        });
      }

      return NextResponse.json({
        todayIST,
        year: yearNum,
        autoNumber: `YR-${yearNum}`,
        months,
      });
    }

    // Mode 1: Years List (Default root list view)
    const yearSet = new Set([currentYearNum - 1, currentYearNum, currentYearNum + 1]);
    for (const dateStr of postsByDate.keys()) yearSet.add(Number(dateStr.slice(0, 4)));
    for (const dateStr of tasksByDate.keys()) yearSet.add(Number(dateStr.slice(0, 4)));

    const years = Array.from(yearSet)
      .filter((y) => Number.isFinite(y) && y >= 2020 && y <= 2100)
      .sort((a, b) => b - a)
      .map((yearNum) => {
        const prefix = `${yearNum}-`;
        const totalDays = getDaysInYear(yearNum);
        let publishedCount = 0;
        let scheduledCount = 0;
        let draftCount = 0;
        let tasksCount = 0;
        const activeMonthsSet = new Set();
        const coveredDaysSet = new Set();

        for (const [dateStr, dp] of postsByDate.entries()) {
          if (!dateStr.startsWith(prefix)) continue;
          const pub = dp.filter((p) => p.status === "Published").length;
          const sched = dp.filter((p) => p.status === "Scheduled").length;
          const drft = dp.filter(
            (p) => p.status !== "Published" && p.status !== "Scheduled" && p.status !== "Rejected"
          ).length;
          publishedCount += pub;
          scheduledCount += sched;
          draftCount += drft;
          if (pub > 0 || sched > 0) {
            coveredDaysSet.add(dateStr);
            activeMonthsSet.add(dateStr.slice(0, 7));
          }
        }
        for (const [dateStr, dt] of tasksByDate.entries()) {
          if (!dateStr.startsWith(prefix)) continue;
          tasksCount += dt.length;
        }

        return {
          year: yearNum,
          autoNumber: `YR-${yearNum}`,
          name: String(yearNum),
          totalDays,
          coveredDays: coveredDaysSet.size,
          activeMonths: activeMonthsSet.size,
          publishedCount,
          scheduledCount,
          draftCount,
          tasksCount,
          status:
            yearNum === currentYearNum
              ? "Current Year"
              : yearNum < currentYearNum
              ? "Past Year"
              : "Upcoming Year",
        };
      });

    return NextResponse.json({ todayIST, years });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Failed to load post schedule." }, { status: 500 });
  }
}
