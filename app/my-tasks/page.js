"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getCurrentSessionId, getCurrentUserId } from "../../lib/getCurrentUserId";
import { getClientSession } from "../../lib/sessionClient";
import { ChevronDown, ClipboardList, Eye, Pencil, Search, Trash2 } from "lucide-react";
import Avatar from "../../components/Avatar";
import SortableHeader from "../../components/SortableHeader";
import { downloadCsvFile } from "../../lib/objectUtils";
import { ConfirmDialog, ExportButton, SelectionActionBar, TableSkeleton, ViewModeToggle } from "../../components/salesforce/ObjectPrimitives";
import { CreateTaskModal } from "../../components/salesforce/CreateMilestoneTaskModals";


const PENDING_VIEW_TASK_KEY = "audit.pendingViewedTask";

const PRIORITY_STYLES = {
  Low: "border-slate-300 bg-white text-slate-700",
  Medium: "border-blue-200 bg-blue-50 text-blue-700",
  High: "border-amber-200 bg-amber-50 text-amber-800",
  Urgent: "border-red-200 bg-red-50 text-red-700",
};

const STATUS_STYLES = {
  "To Do": "border-slate-300 bg-white text-slate-700",
  "In Progress": "border-blue-200 bg-blue-50 text-blue-700",
  Done: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

const FILTERS = [
  "All Tasks",
  "My Tasks",
  "Today's Tasks",
  "This Week",
  "Last Week",
  "High Priority",
  "Urgent",
  "Overdue",
];
const STATUS_STEPS = ["To Do", "In Progress", "Done"];

function ymd(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

// function formatDatePretty(dateStrOrIso) {
//   if (!dateStrOrIso) return "-";
//   const d = new Date(dateStrOrIso.includes("T") ? dateStrOrIso : `${dateStrOrIso}T00:00:00`);
//   if (Number.isNaN(d.getTime())) return "-";
//   return d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
// }
function formatDatePretty(dateStrOrIso) {
  if (!dateStrOrIso) return "-";
  const d = new Date(dateStrOrIso.includes("T") ? dateStrOrIso : `${dateStrOrIso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-IN", { 
    day: "2-digit", 
    month: "short", 
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata"
  });
}

function formatDateOnly(dateStr) {
  if (!dateStr) return "-";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}



function isPastDue(dateStr) {
  if (!dateStr) return false;
  const due = new Date(`${dateStr}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return due < today;
}

function startOfWeek(d) {
  const x = new Date(d);
  const day = x.getDay(); // 0 Sun..6 Sat
  const diff = (day === 0 ? -6 : 1) - day; // Monday
  x.setDate(x.getDate() + diff);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfWeek(d) {
  const s = startOfWeek(d);
  const e = new Date(s);
  e.setDate(e.getDate() + 6);
  e.setHours(23, 59, 59, 999);
  return e;
}

function dateInRange(dateStr, start, end) {
  if (!dateStr) return false;
  const dt = new Date(`${dateStr}T00:00:00`);
  return dt >= start && dt <= end;
}

function createdInLastDays(iso, days) {
  if (!iso) return false;
  const d = new Date(iso);
  const now = new Date();
  return now.getTime() - d.getTime() <= days * 24 * 60 * 60 * 1000;
}

function StatusPipeline({ value, onChange, disabled = false, compact = false, onClick }) {
  const currentIndex = STATUS_STEPS.indexOf(value);
  const activeIdx = currentIndex >= 0 ? currentIndex : 0;
  return (
    <div className={`flex items-center gap-1 ${compact ? "text-[11px]" : "text-xs"}`} onClick={onClick}>
      {STATUS_STEPS.map((step, idx) => {
        const isCurrent = idx === activeIdx;
        const isCompleted = activeIdx === STATUS_STEPS.length - 1 ? true : idx < activeIdx;
        const classes = isCurrent
          ? "bg-blue-600 text-white border-blue-600"
          : isCompleted
          ? "bg-emerald-600 text-white border-emerald-600"
          : "bg-slate-100 text-slate-500 border-slate-300";
        return (
          <div key={step} className="flex items-center gap-1">
            <button
              type="button"
              disabled={disabled}
              onClick={(e) => {
                e.stopPropagation();
                onChange(step);
              }}
              className={`rounded-full border px-2.5 py-1 font-semibold transition ${classes} ${
                disabled ? "cursor-not-allowed opacity-60" : "hover:opacity-90"
              }`}
            >
              {step}
            </button>
            {idx < STATUS_STEPS.length - 1 ? <span className="text-slate-400">→</span> : null}
          </div>
        );
      })}
    </div>
  );
}

export default function MyTasksPage() {
  const router = useRouter();
  const [sessionUser, setSessionUser] = useState(null);
  const [users, setUsers] = useState([]);
  const [userId, setUserId] = useState("");
  const [tasks, setTasks] = useState([]);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [campaignsById, setCampaignsById] = useState({});
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [view, setView] = useState("list"); // list | kanban
  const [activeFilter, setActiveFilter] = useState("All Tasks");
  const [search, setSearch] = useState("");
  const selectAllRef = useRef(null);
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");
  const [openActionMenu, setOpenActionMenu] = useState(null); // { task, top, right }
  const [confirmState, setConfirmState] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);

  useEffect(() => {
    if (!openActionMenu) return undefined;
    const close = () => setOpenActionMenu(null);
    document.addEventListener("mousedown", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [openActionMenu]);

  const onSort = (key) => {
    if (sortBy === key) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortOrder("asc");
    }
  };

  useEffect(() => {
    const startTime = Date.now();
    return () => {
      const timeSpent = Date.now() - startTime;
      if (timeSpent > 10000) {
        (async () => {
          const currentUserId = await getCurrentUserId();
          fetch("/api/audit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              user_id: currentUserId || "anonymous",
              event_type: "page_visit",
              page_name: "My Tasks",
              time_spent_ms: timeSpent,
              details: `Spent ${Math.round(timeSpent / 1000)} seconds on My Tasks page`,
              session_id: getCurrentSessionId(),
            }),
          }).catch(() => {});
        })();
      }
    };
  }, []);

  useEffect(() => {
    const loadInitial = async () => {
      setLoadingUsers(true);
      setError("");
      try {
        const [sess, usersRes, campsRes] = await Promise.all([
          getClientSession().catch(() => null),
          fetch("/api/users"),
          fetch("/api/campaigns"),
        ]);
        setSessionUser(sess || null);
        const [usersData, campsData] = await Promise.all([usersRes.json(), campsRes.json()]);
        if (campsRes.ok && !campsData?.error) {
          const map = {};
          for (const c of campsData.campaigns || []) map[c.id] = c;
          setCampaignsById(map);
        }
        if (!usersRes.ok || usersData?.error) throw new Error(usersData?.error || "Failed to load users.");
        const list = Array.isArray(usersData.users) ? usersData.users : [];
        setUsers(list);
        const qp =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("userId") || ""
            : "";
        const preferred = qp && list.some((u) => u.id === qp) ? qp : "";
        if (sess?.is_admin && preferred) setUserId(preferred);
      } catch (e) {
        setError(e?.message || "Failed to load users.");
      } finally {
        setLoadingUsers(false);
      }
    };
    loadInitial();
  }, []);

  const loadTasks = async () => {
    setLoadingTasks(true);
    setError("");
    try {
      const params = new URLSearchParams({
        sortBy: "created_at",
        sortOrder: "desc",
      });
      if (userId) {
        params.set("userId", userId);
      }
      const res = await fetch(`/api/tasks?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to load tasks.");
      const list = Array.isArray(data.tasks) ? data.tasks : [];
      // Avoid navigation/API calls with undefined ids
      setTasks(list.filter((t) => t && typeof t.id === "string" && t.id.length > 0));
    } catch (e) {
      setError(e?.message || "Failed to load tasks.");
    } finally {
      setLoadingTasks(false);
    }
  };

  useEffect(() => {
    if (loadingUsers) return;
    loadTasks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, loadingUsers]);

  const tasksFiltered = useMemo(() => {
    const q = String(search || "").trim().toLowerCase();
    const today = new Date();
    const weekStart = startOfWeek(today);
    const weekEnd = endOfWeek(today);
    const lastWeekStart = new Date(weekStart);
    lastWeekStart.setDate(lastWeekStart.getDate() - 7);
    const lastWeekEnd = new Date(weekEnd);
    lastWeekEnd.setDate(lastWeekEnd.getDate() - 7);

    let list = tasks.filter((t) => t && typeof t.id === "string" && t.id.length > 0);

    // Don't filter by userId here - it's already filtered by API
    // if (userId) {
    //   list = list.filter((t) => t.assignee_id === userId);
    // }

    if (activeFilter === "My Tasks") {
      const targetId = userId || sessionUser?.id || "";
      list = list.filter((t) => (targetId ? t.assignee_id === targetId : false));
    } else if (activeFilter === "Today's Tasks") {
      const todayStr = ymd(today);
      list = list.filter((t) => t.due_date === todayStr || String(t.created_at || "").startsWith(todayStr));
    } else if (activeFilter === "This Week") {
      list = list.filter((t) => dateInRange(t.due_date, weekStart, weekEnd));
    } else if (activeFilter === "Last Week") {
      list = list.filter((t) => dateInRange(t.due_date, lastWeekStart, lastWeekEnd));
    } else if (activeFilter === "High Priority") {
      list = list.filter((t) => t.priority === "High");
    } else if (activeFilter === "Urgent") {
      list = list.filter((t) => t.priority === "Urgent");
    } else if (activeFilter === "Overdue") {
      list = list.filter((t) => t.due_date && isPastDue(t.due_date) && t.status !== "Done");
    }

    if (q) {
      list = list.filter((t) => String(t.title || "").toLowerCase().includes(q));
    }

    const PRIORITY_RANK = { Low: 1, Medium: 2, High: 3, Urgent: 4 };
    const STATUS_RANK = { "To Do": 1, "In Progress": 2, Done: 3 };
    const usersById = new Map(users.map((u) => [u.id, u.name || ""]));

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === "auto_number") {
        cmp = String(a.auto_number || "").localeCompare(String(b.auto_number || ""), undefined, { numeric: true, sensitivity: "base" });
      } else if (sortBy === "title") {
        cmp = String(a.title || "").localeCompare(String(b.title || ""), undefined, { sensitivity: "base" });
      } else if (sortBy === "status") {
        cmp = (STATUS_RANK[a.status] || 0) - (STATUS_RANK[b.status] || 0);
      } else if (sortBy === "task_type") {
        cmp = String(a.task_type || "").localeCompare(String(b.task_type || ""), undefined, { sensitivity: "base" });
      } else if (sortBy === "assignee") {
        const na = usersById.get(a.assignee_id) || "Unassigned";
        const nb = usersById.get(b.assignee_id) || "Unassigned";
        cmp = na.localeCompare(nb, undefined, { sensitivity: "base" });
      } else if (sortBy === "priority") {
        cmp = (PRIORITY_RANK[a.priority] || 0) - (PRIORITY_RANK[b.priority] || 0);
      } else if (sortBy === "due_date") {
        const da = a.due_date ? Date.parse(a.due_date) || 0 : Number.MAX_SAFE_INTEGER;
        const db = b.due_date ? Date.parse(b.due_date) || 0 : Number.MAX_SAFE_INTEGER;
        cmp = da - db;
      } else if (sortBy === "campaign") {
        const ca = (a.campaign_id ? campaignsById[a.campaign_id]?.name : "") || "";
        const cb = (b.campaign_id ? campaignsById[b.campaign_id]?.name : "") || "";
        cmp = ca.localeCompare(cb, undefined, { sensitivity: "base" });
      } else {
        const ta = Date.parse(a.created_at || "") || 0;
        const tb = Date.parse(b.created_at || "") || 0;
        cmp = ta - tb;
      }
      return sortOrder === "asc" ? cmp : -cmp;
    });
  }, [tasks, activeFilter, search, userId, sessionUser?.id, users, campaignsById, sortBy, sortOrder]);


  // Keep selection in sync with currently loaded tasks
  useEffect(() => {
    setSelectedIds((prev) => {
      if (!prev || prev.size === 0) return prev;
      const existing = new Set(tasks.map((t) => t?.id).filter(Boolean));
      const next = new Set();
      prev.forEach((id) => {
        if (existing.has(id)) next.add(id);
      });
      return next.size === prev.size ? prev : next;
    });
  }, [tasks]);

  const visibleIds = useMemo(() => tasksFiltered.map((t) => t.id).filter(Boolean), [tasksFiltered]);
  const selectedVisibleCount = useMemo(() => {
    if (!selectedIds || selectedIds.size === 0) return 0;
    let n = 0;
    for (const id of visibleIds) if (selectedIds.has(id)) n += 1;
    return n;
  }, [selectedIds, visibleIds]);

  const allVisibleSelected = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;
  const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected;

  useEffect(() => {
    if (!selectAllRef.current) return;
    selectAllRef.current.indeterminate = someVisibleSelected;
  }, [someVisibleSelected]);

  const byStatus = useMemo(() => {
    const buckets = { "To Do": [], "In Progress": [], Done: [] };
    tasksFiltered.forEach((t) => {
      const k = buckets[t.status] ? t.status : "To Do";
      buckets[k].push(t);
    });
    return buckets;
  }, [tasksFiltered]);


  const updateStatus = async (taskId, status) => {
    setError("");
    setSuccess("");
    const existing = tasks.find((t) => t.id === taskId);
    const oldStatus = existing?.status || "";
    const taskTitle = existing?.title || "";
    try {
      const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to update task.");
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId ? { ...data.task, auto_number: data.task?.auto_number || t.auto_number } : t
        )
      );
      setSuccess("Task updated.");

      const currentUserId = await getCurrentUserId();
      fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: currentUserId || "anonymous",
          event_type: "action",
          page_name: "My Tasks",
          action_name: "Changed Task Status",
          details: `Task "${taskTitle || "Untitled task"}" moved from ${oldStatus || "Unknown"} to ${status}`,
          session_id: getCurrentSessionId(),
        }),
      }).catch(() => {});
    } catch (e) {
      setError(e?.message || "Failed to update task.");
    }
  };

  const openTaskDetail = (t) => {
    if (!t?.id) return;
    try {
      window.localStorage.setItem(
        PENDING_VIEW_TASK_KEY,
        JSON.stringify({
          taskId: String(t.id),
          taskTitle: String(t.title || ""),
          fromPage: "My Tasks",
          startedAt: Date.now(),
        })
      );
    } catch {
      // ignore
    }
    const returnTo = `/my-tasks${typeof window !== "undefined" ? window.location.search : ""}`;
    router.push(`/tasks/${encodeURIComponent(t.id)}?returnTo=${encodeURIComponent(returnTo)}`);
  };

  const deleteTask = (taskId) => {
    if (!taskId) {
      setError("This task is missing an id (cannot delete).");
      return;
    }
    const taskToDelete = tasks.find((t) => t.id === taskId);
    setConfirmState({
      mode: "single",
      taskId,
      title: "Delete Task",
      message: `Delete "${taskToDelete?.title || "this task"}"? This action cannot be undone.`,
    });
  };

  const toggleSelected = (taskId, checked) => {
    if (!taskId) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(taskId);
      else next.delete(taskId);
      return next;
    });
  };

  const toggleSelectAllVisible = (checked) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) visibleIds.forEach((id) => next.add(id));
      else visibleIds.forEach((id) => next.delete(id));
      return next;
    });
  };

  const handleExport = () => {
    const source = selectedIds.size > 0 ? tasksFiltered.filter((t) => selectedIds.has(t.id)) : tasksFiltered;
    if (!source.length) return;
    downloadCsvFile({
      filename: `tasks-${new Date().toISOString().slice(0, 10)}.csv`,
      headers: [
        "Task No.",
        "Task Title",
        "Milestone",
        "Created Date",
        "Status",
        "Task Type",
        "Assignee",
        "Priority",
        "Due Date",
        "Campaign",
      ],
      rows: source.map((t) => {
        const assignee = t.assignee_id ? users.find((u) => u.id === t.assignee_id) : null;
        const camp = t.campaign_id ? campaignsById[t.campaign_id] : null;
        return [
          t.auto_number || "TSK-001",
          t.title || "",
          t.milestone_name || "-",
          formatDatePretty(t.created_at),
          t.status || "To Do",
          t.task_type || "-",
          assignee?.name || "Unassigned",
          t.priority || "Medium",
          formatDateOnly(t.due_date),
          camp?.name || "-",
        ];
      }),
    });
  };

  const deleteSelected = () => {
    const ids = Array.from(selectedIds || []);
    if (ids.length === 0) return;
    setConfirmState({
      mode: "bulk",
      ids,
      title: "Delete Selected Tasks",
      message: `Delete ${ids.length} selected task${ids.length === 1 ? "" : "s"}? This action cannot be undone.`,
    });
  };

  const handleConfirmDelete = async () => {
    if (!confirmState) return;
    setDeleting(true);
    setError("");
    setSuccess("");
    try {
      if (confirmState.mode === "single" && confirmState.taskId) {
        const taskId = confirmState.taskId;
        const taskToDelete = tasks.find((t) => t.id === taskId);
        const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}`, { method: "DELETE" });
        const data = await res.json();
        if (!res.ok || data?.error) throw new Error(data?.error || "Failed to delete task.");
        setTasks((prev) => prev.filter((t) => t.id !== taskId));
        setSuccess("Task deleted.");

        const currentUserId = await getCurrentUserId();
        fetch("/api/audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: currentUserId || "anonymous",
            event_type: "action",
            page_name: "My Tasks",
            action_name: "Deleted Task",
            details: `Deleted task "${taskToDelete?.title || taskId}"`,
            session_id: getCurrentSessionId(),
          }),
        }).catch(() => {});
      } else if (confirmState.mode === "bulk" && confirmState.ids?.length) {
        const ids = confirmState.ids;
        const res = await fetch("/api/tasks/bulk-delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids }),
        });
        const data = await res.json();
        if (!res.ok || data?.error) throw new Error(data?.error || "Failed to delete selected tasks.");
        setTasks((prev) => prev.filter((t) => !selectedIds.has(t.id)));
        setSelectedIds(new Set());
        setSuccess(`Deleted ${data?.deletedCount ?? ids.length} task${(data?.deletedCount ?? ids.length) === 1 ? "" : "s"}.`);
      }
      setConfirmState(null);
    } catch (e) {
      setError(e?.message || "Failed to delete task.");
      setConfirmState(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <main className="min-h-full space-y-2.5 bg-[#f3f3f3] p-2.5 sm:p-3">
      <section className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0176d3] text-white">
              <ClipboardList size={15} />
            </div>
            <div className="flex items-baseline gap-2">
              <h1 className="text-sm font-bold text-[#032d60]">Task</h1>
              <span className="text-[11px] font-medium text-[#706e6b]">({tasksFiltered.length})</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative w-44 sm:w-52">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#706e6b]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tasks..."
                className="h-7 w-full rounded-md border border-[#c9c9c9] bg-white pl-8 pr-2.5 text-xs text-[#181818] outline-none transition focus:border-[#0176d3]"
              />
            </div>
            {sessionUser?.is_admin ? (
              <select
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                disabled={loadingUsers}
                aria-label="Assignee filter"
                className="h-7 rounded-md border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none focus:border-[#0176d3] disabled:bg-slate-100"
              >
                <option value="">Select user…</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role || "—"})
                  </option>
                ))}
              </select>
            ) : null}
            <ViewModeToggle view={view} onChange={setView} />
            <ExportButton
              onClick={handleExport}
              disabled={tasksFiltered.length === 0}
              label={selectedIds.size ? `Export (${selectedIds.size})` : "Export"}
            />
            <button
              type="button"
              onClick={() => setCreateTaskOpen(true)}
              className="inline-flex h-8 items-center rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white transition hover:bg-[#014486]"
            >
              New
            </button>
          </div>
        </div>

        {error ? (
          <div className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-[#ba0517]">
            {error}
          </div>
        ) : null}
        {success ? (
          <div className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-[#2e844a]">
            {success}
          </div>
        ) : null}
      </section>

      <section className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs">
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#dddbda] bg-[#fafaf9] px-3 py-2 custom-sidebar-scroll">
          {FILTERS.map((f) => (
            <button
              key={`f-${f}`}
              onClick={() => setActiveFilter(f)}
              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                activeFilter === f
                  ? "bg-[#0176d3] text-white"
                  : "border border-[#dddbda] bg-white text-[#444444] hover:bg-[#f3f3f3]"
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {loadingTasks ? (
          <div className="p-3">
            <TableSkeleton rows={6} cols={8} />
          </div>
        ) : view === "list" ? (
          <div className="overflow-x-auto bg-white">
            <table className="salesforce-table min-w-[980px]">
              <thead>
                <tr>
                  <th className="w-10 text-center">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={(e) => toggleSelectAllVisible(e.target.checked)}
                      onClick={(e) => e.stopPropagation()}
                      className="h-3.5 w-3.5 rounded border-[#c9c9c9] text-[#0176d3]"
                      aria-label="Select all visible tasks"
                    />
                  </th>
                  <SortableHeader label="Task No." sortKey="auto_number" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Task Title" sortKey="title" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Created Date" sortKey="created_at" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Status" sortKey="status" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Task Type" sortKey="task_type" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Assignee" sortKey="assignee" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Priority" sortKey="priority" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Due Date" sortKey="due_date" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Campaign" sortKey="campaign" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {!loadingTasks && tasksFiltered.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-6 text-center text-xs text-[#706e6b]">
                      No tasks found
                    </td>
                  </tr>
                ) : (
                  tasksFiltered.map((t) => {
                    const assignee = t.assignee_id ? users.find((u) => u.id === t.assignee_id) : null;
                    const camp = t.campaign_id ? campaignsById[t.campaign_id] : null;
                    const overdue = isPastDue(t.due_date) && t.status !== "Done";
                    const checked = selectedIds.has(t.id);
                    const detailHref = `/tasks/${encodeURIComponent(t.id)}?returnTo=${encodeURIComponent("/my-tasks")}`;
                    return (
                      <tr
                        key={`row-${t.id}`}
                      >
                        <td className="w-10 text-center" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => toggleSelected(t.id, e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-[#c9c9c9] text-[#0176d3]"
                            aria-label={`Select task ${t.title || ""}`}
                          />
                        </td>
                        <td
                          onClick={(e) => e.stopPropagation()}
                          className="whitespace-nowrap"
                        >
                          <Link
                            href={detailHref}
                            onClick={() => openTaskDetail(t)}
                            className="inline-block rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                          >
                            {t.auto_number || "TSK-001"}
                          </Link>
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="max-w-[300px]">
                            <Link
                              href={detailHref}
                              onClick={() => openTaskDetail(t)}
                              className="block truncate font-semibold text-[#0176d3] hover:underline"
                              title={t.title || ""}
                            >
                              {t.title}
                            </Link>
                            {t.milestone_name ? (
                              <div className="truncate text-[11px] text-[#706e6b]" title={t.milestone_name}>
                                Milestone: {t.milestone_name}
                              </div>
                            ) : null}
                          </div>
                        </td>
                        <td className="whitespace-nowrap text-xs text-[#444444]">
                          {formatDatePretty(t.created_at)}
                        </td>
                        <td>
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              STATUS_STYLES[t.status] || STATUS_STYLES["To Do"]
                            }`}
                          >
                            {t.status || "To Do"}
                          </span>
                        </td>
                        <td>
                          <span className="inline-flex whitespace-nowrap rounded-full border border-[#dddbda] bg-white px-2 py-0.5 text-[11px] font-medium text-[#444444]">
                            {t.task_type || "-"}
                          </span>
                        </td>
                        <td className="whitespace-nowrap text-xs text-[#444444]">
                          <div className="flex items-center gap-1.5">
                            <Avatar name={assignee?.name || "Unassigned"} imageUrl={assignee?.avatar} size="sm" />
                            <span>{assignee?.name || "Unassigned"}</span>
                          </div>
                        </td>
                        <td>
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              PRIORITY_STYLES[t.priority] || PRIORITY_STYLES.Medium
                            }`}
                          >
                            {t.priority || "Medium"}
                          </span>
                        </td>
                        <td className={`whitespace-nowrap text-xs ${overdue ? "font-semibold text-[#ba0517]" : "text-[#444444]"}`}>
                          {t.due_date ? formatDateOnly(t.due_date) : "-"}
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          {camp?.name ? (
                            <Link
                              href={`/campaigns/${t.campaign_id}`}
                              className="line-clamp-2 max-w-[200px] text-xs font-semibold text-[#0176d3] hover:underline"
                            >
                              {camp.name}
                            </Link>
                          ) : (
                            <span className="text-xs text-[#706e6b]">-</span>
                          )}
                        </td>
                        <td className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (openActionMenu?.task?.id === t.id) {
                                setOpenActionMenu(null);
                                return;
                              }
                              const rect = e.currentTarget.getBoundingClientRect();
                              setOpenActionMenu({
                                task: t,
                                top: rect.bottom + 4,
                                right: Math.max(8, window.innerWidth - rect.right),
                              });
                            }}
                            aria-haspopup="menu"
                            aria-expanded={openActionMenu?.task?.id === t.id}
                            className="inline-flex items-center gap-1 rounded-md border border-[#dddbda] bg-white px-2 py-1 text-xs font-medium text-[#181818] transition hover:border-[#0176d3] hover:bg-[#f3f3f3]"
                          >
                            <span>Action</span>
                            <ChevronDown size={12} className="text-[#706e6b]" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 p-3 lg:grid-cols-3">
            {Object.entries(byStatus).map(([status, list]) => (
              <div key={status} className="rounded-lg border border-[#dddbda] bg-[#f3f3f3] p-2.5">
                <div className="mb-2 flex items-center justify-between border-b border-[#dddbda] pb-1.5 px-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#032d60]">{status}</p>
                  <span className="rounded-full border border-[#dddbda] bg-white px-2 py-0.5 text-[11px] font-bold text-[#0176d3]">
                    {list.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {list.map((t) => {
                    const assignee = t.assignee_id ? users.find((u) => u.id === t.assignee_id) : null;
                    const camp = t.campaign_id ? campaignsById[t.campaign_id] : null;
                    const overdue = isPastDue(t.due_date) && t.status !== "Done";
                    return (
                      <article
                        key={`kb-${t.id}`}
                        onClick={() => {
                          if (!t?.id) {
                            setError("This task is missing an id (cannot open).");
                            return;
                          }
                          openTaskDetail(t);
                        }}
                        className="cursor-pointer rounded-md border border-[#dddbda] bg-white p-3 shadow-2xs hover:border-[#0176d3]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/tasks/${encodeURIComponent(t.id)}`}
                            onClick={(e) => e.stopPropagation()}
                            className="text-xs font-semibold text-[#0176d3] hover:underline"
                          >
                            {t.title}
                          </Link>
                          <div className="flex shrink-0 items-center gap-1">
                            <Link
                              href={`/tasks/${encodeURIComponent(t.id)}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                openTaskDetail(t);
                              }}
                              className="rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3] hover:underline"
                            >
                              {t.auto_number || "TSK-001"}
                            </Link>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                deleteTask(t?.id);
                              }}
                              className="rounded border border-[#dddbda] bg-white p-1 text-[#ba0517] hover:bg-red-50"
                              title="Delete"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>

                        <p className="mt-1 text-[11px] text-[#706e6b]">
                          Created: {formatDatePretty(t.created_at)}
                        </p>

                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              PRIORITY_STYLES[t.priority] || PRIORITY_STYLES.Medium
                            }`}
                          >
                            {t.priority || "Medium"}
                          </span>
                          <span className="inline-flex rounded-full border border-[#dddbda] bg-white px-2 py-0.5 text-[11px] text-[#444444]">
                            {t.task_type || "-"}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#dddbda] bg-white px-2 py-0.5 text-[11px] text-[#444444]">
                            <Avatar name={assignee?.name || "Unassigned"} imageUrl={assignee?.avatar} size="sm" />
                            {assignee?.name || "Unassigned"}
                          </span>
                          {t.due_date ? (
                            <span
                              className={`inline-flex rounded-full border border-[#dddbda] bg-white px-2 py-0.5 text-[11px] ${
                                overdue ? "font-semibold text-[#ba0517]" : "text-[#444444]"
                              }`}
                            >
                              Due {formatDateOnly(t.due_date)}
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-2 text-[11px] text-[#444444]">
                          Campaign:{" "}
                          {camp?.name ? (
                            <Link
                              href={`/campaigns/${t.campaign_id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="font-semibold text-[#0176d3] hover:underline"
                            >
                              {camp.name}
                            </Link>
                          ) : (
                            <span>-</span>
                          )}
                        </div>

                        <div className="mt-2.5">
                          <StatusPipeline
                            value={t.status || "To Do"}
                            onChange={(next) => updateStatus(t.id, next)}
                            compact
                            onClick={(e) => e.stopPropagation()}
                          />
                        </div>
                      </article>
                    );
                  })}
                  {list.length === 0 ? (
                    <div className="rounded-md border border-dashed border-[#dddbda] bg-white p-3 text-center text-xs text-[#706e6b]">
                      No tasks
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {openActionMenu?.task ? (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            top:
              typeof window !== "undefined"
                ? Math.min(openActionMenu.top, window.innerHeight - 130)
                : openActionMenu.top,
            right: openActionMenu.right,
          }}
          className="fixed z-[80] w-36 rounded-md border border-[#dddbda] bg-white py-1 shadow-lg"
          role="menu"
          aria-label="Task actions"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = openActionMenu.task;
              setOpenActionMenu(null);
              if (!target?.id) {
                setError("This task is missing an id (cannot open).");
                return;
              }
              openTaskDetail(target);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-[#181818] hover:bg-[#f3f3f3]"
          >
            <Eye size={13} className="text-[#706e6b]" />
            <span>View</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = openActionMenu.task;
              setOpenActionMenu(null);
              if (!target?.id) {
                setError("This task is missing an id (cannot open).");
                return;
              }
              openTaskDetail(target);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-[#181818] hover:bg-[#f3f3f3]"
          >
            <Pencil size={13} className="text-[#0176d3]" />
            <span>Edit</span>
          </button>
          <div className="my-1 border-t border-[#ecebea]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const targetId = openActionMenu.task?.id;
              setOpenActionMenu(null);
              deleteTask(targetId);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-[#ba0517] hover:bg-red-50"
          >
            <Trash2 size={13} />
            <span>Delete</span>
          </button>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleting) setConfirmState(null);
        }}
      />

      <SelectionActionBar
        count={selectedVisibleCount}
        deleting={deleting}
        onDeleteSelected={deleteSelected}
      />

      <CreateTaskModal
        open={createTaskOpen}
        onClose={() => setCreateTaskOpen(false)}
        campaigns={Object.values(campaignsById)}
        users={users}
        onCreated={async (_, createdList) => {
          await loadTasks();
          const count = Array.isArray(createdList) ? createdList.length : 1;
          setSuccess(`Created ${count} task${count === 1 ? "" : "s"}.`);
        }}
      />
    </main>
  );
}
