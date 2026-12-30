"use client";

import { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarClock, FileText, ListChecks, Sparkles } from "lucide-react";
import ThinkingDisplay from "../../../components/ThinkingDisplay";
import TaskPostStudio from "../../../components/tasks/TaskPostStudio";
import { getCurrentSessionId, getCurrentUserId } from "../../../lib/getCurrentUserId";
import {
  ChildRecordsTable,
  LightningRecordTabs,
  MiscInfoCard,
  ObjectDetailLayout,
  ParentLookupCard,
} from "../../../components/salesforce/ObjectPrimitives";
import { formatDateOnlyIST, formatDateTimeIST } from "../../../lib/objectUtils";

const PENDING_VIEW_TASK_KEY = "audit.pendingViewedTask";

const PRIORITIES = ["Low", "Medium", "High", "Urgent"];
const TASK_TYPES = [
  "Generic Task",
  "LinkedIn Post",
  "Social Media Post",
  "Blog Post",
  "Marketing Video",
  "Cold Email Campaign",
  "Company Research",
  "Email Newsletter",
  "Campaign Analysis",
  "Sales Coordination",
];
const STATUS_STEPS = ["To Do", "In Progress", "Done"];

function StatusPipeline({ value, onChange }) {
  const currentIndex = STATUS_STEPS.indexOf(value);
  const activeIdx = currentIndex >= 0 ? currentIndex : 0;

  return (
    <div className="flex flex-wrap items-center gap-1 text-xs w-full">
      {STATUS_STEPS.map((step, idx) => {
        const isCurrent = idx === activeIdx;
        const isCompleted = activeIdx === STATUS_STEPS.length - 1 ? true : idx < activeIdx;
        const classes = isCurrent || isCompleted
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-slate-100 text-slate-500 border-slate-300";


        return (
          <div key={step} className="flex min-w-[90px] flex-1 items-center gap-1">
            <button
              type="button"
              onClick={() => onChange(step)}
              className={`w-full rounded-full border px-3 py-1.5 text-center font-semibold transition hover:opacity-90 ${classes}`}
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

function todayYmd() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDatePretty(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
}



export default function TaskDetailPage({ params }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [task, setTask] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingToast, setSavingToast] = useState("");
  const [error, setError] = useState("");

  const [guideLoading, setGuideLoading] = useState(false);
  const [guideText, setGuideText] = useState("");
  const [dueReason, setDueReason] = useState("");
  const [relatedTasks, setRelatedTasks] = useState([]);

  // Next.js passes params as a Promise in this version.
  const resolvedParams = use(params);
  const taskId = decodeURIComponent(resolvedParams?.id || "");
  const returnTo = String(searchParams.get("returnTo") || "").trim();
  const requestedTab = String(searchParams.get("tab") || "").trim();
  const [activeTab, setActiveTab] = useState(
    requestedTab === "post" || requestedTab === "ai-guide" || requestedTab === "related"
      ? requestedTab
      : "details"
  );
  const [taskPosts, setTaskPosts] = useState([]);
  const [loadingTaskPosts, setLoadingTaskPosts] = useState(true);
  const [linkedinConnected, setLinkedinConnected] = useState(false);
  const [linkedinName, setLinkedinName] = useState("");

  const loadTaskPosts = useCallback(async () => {
    if (!taskId || taskId === "undefined") return [];
    setLoadingTaskPosts(true);
    try {
      const postsRes = await fetch(`/api/task-posts?taskId=${encodeURIComponent(taskId)}`);
      const postsData = await postsRes.json();
      if (postsRes.ok && Array.isArray(postsData?.posts)) {
        setTaskPosts(postsData.posts);
        setLinkedinConnected(Boolean(postsData.linkedinConnected));
        setLinkedinName(postsData.linkedinDisplayName || "");
        return postsData.posts;
      }
    } catch {
      // ignore
    } finally {
      setLoadingTaskPosts(false);
    }
    return [];
  }, [taskId]);

  const assignee = useMemo(() => {
    if (!task?.assignee_id) return null;
    return users.find((u) => u.id === task.assignee_id) || null;
  }, [task?.assignee_id, users]);

  const showSaved = () => {
    setSavingToast("Saved");
    setTimeout(() => setSavingToast(""), 1500);
  };

  const patch = async (patchBody) => {
    if (!taskId) return;
    setError("");
    try {
      const prevStatus = task?.status || "";
      
      const apiEndpoint = `/api/tasks/${encodeURIComponent(taskId)}`;
      
      const res = await fetch(apiEndpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patchBody),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to save.");
      setTask(data.task);
      showSaved();

      if (patchBody && Object.prototype.hasOwnProperty.call(patchBody, "status")) {
        const nextStatus = String(patchBody.status || "");
        if (nextStatus && nextStatus !== prevStatus) {
          const currentUserId = await getCurrentUserId();
          fetch("/api/audit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              user_id: currentUserId || "anonymous",
              event_type: "action",
              page_name: "My Tasks",
              action_name: "Changed Task Status",
              details: `Task "${String(data?.task?.title || task?.title || "Untitled task")}" moved from ${prevStatus || "Unknown"} to ${nextStatus}`,
              session_id: getCurrentSessionId(),
            }),
          }).catch(() => {});
        }
      }
    } catch (e) {
      setError(e?.message || "Failed to save.");
    }
  };

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError("");
      if (!taskId || taskId === "undefined") {
        setTask(null);
        setError("Missing task id.");
        setLoading(false);
        return;
      }
      try {
        // Check if this is a milestone task
        const isMilestoneTask = taskId.startsWith('milestone:');
        let taskRes;
        
        // if (isMilestoneTask) {
        //   // For milestone tasks, we need to parse the milestone ID and task ID
        //   const [milestoneId, actualTaskId] = taskId.replace('milestone:', '').split('/');
        //   taskRes = await fetch(`/api/milestones/${encodeURIComponent(milestoneId)}/tasks/${encodeURIComponent(actualTaskId)}`);
        // } else {
        //   // Regular task
        //   taskRes = await fetch(`/api/tasks/${encodeURIComponent(taskId)}`);
        // }
        // AFTER
        taskRes = await fetch(`/api/tasks/${encodeURIComponent(taskId)}`);

        
        // const [taskData, userRes] = await Promise.all([taskRes, fetch("/api/users")]);
        // const taskResult = await taskRes.json();
        // const userData = await userRes.json();
        const userRes = await fetch("/api/users");
        const taskResult = await taskRes.json();
        const userData = await userRes.json();
        const taskData = taskRes;

        
        if (!taskData.ok || taskResult?.error) throw new Error(taskResult?.error || "Failed to load task.");
        if (!userRes.ok || userData?.error) throw new Error(userData?.error || "Failed to load users.");
        setTask(taskResult.task);
        setUsers(Array.isArray(userData.users) ? userData.users : []);
        await loadTaskPosts();
        if (taskResult?.task?.campaign_id) {
          try {
            const relRes = await fetch(`/api/tasks?campaignId=${encodeURIComponent(taskResult.task.campaign_id)}&sortBy=created_at&sortOrder=desc`);
            const relData = await relRes.json();
            if (relRes.ok && Array.isArray(relData?.tasks)) {
              setRelatedTasks(relData.tasks.filter((t) => t.id !== taskResult.task.id));
            }
          } catch {
            // non-critical
          }
        }
      } catch (e) {
        setError(e?.message || "Failed to load.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [taskId, loadTaskPosts]);

  useEffect(() => {
    const onPublished = () => loadTaskPosts();
    window.addEventListener("task-post-published", onPublished);
    return () => window.removeEventListener("task-post-published", onPublished);
  }, [loadTaskPosts]);

  useEffect(() => {
    if (!taskId) return undefined;
    let timer = null;
    try {
      const raw = window.localStorage.getItem(PENDING_VIEW_TASK_KEY);
      if (!raw) return undefined;
      const pending = JSON.parse(raw);
      if (!pending || String(pending.taskId || "") !== String(taskId)) return undefined;
      const title = String(pending.taskTitle || task?.title || "");
      const startedAt = Number(pending.startedAt || 0);
      if (!startedAt) return undefined;

      const remaining = Math.max(0, 10_000 - (Date.now() - startedAt));
      timer = window.setTimeout(() => {
        getCurrentUserId().then((currentUserId) => {
          fetch("/api/audit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              user_id: currentUserId || "anonymous",
              event_type: "action",
              page_name: "My Tasks",
              action_name: "Viewed Task",
              details: `Viewed task "${title || "Untitled task"}" for at least 10 seconds`,
              session_id: getCurrentSessionId(),
            }),
          }).catch(() => {});
        });
        try {
          window.localStorage.removeItem(PENDING_VIEW_TASK_KEY);
        } catch {
          // ignore
        }
      }, remaining);
    } catch {
      // ignore
    }
    return () => {
      if (timer) window.clearTimeout(timer);
    };
  }, [taskId, task?.title]);

  const suggestDueDate = async () => {
    if (!task) return;
    setError("");
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: "due_date_suggest",
          today: todayYmd(),
          title: task.title,
          taskType: task.task_type,
          priority: task.priority,
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to suggest due date.");
      setDueReason(data.reason || "");
      await patch({ due_date: data.suggested_date || null });
    } catch (e) {
      setError(e?.message || "Failed to suggest due date.");
    }
  };

  const parseGuide = (text) => {
    const headers = [
      "WHAT THIS TASK MEANS",
      "WHAT YOU NEED BEFORE STARTING",
      "STEP-BY-STEP INSTRUCTIONS",
      "PRO TIPS",
      "HOW TO KNOW YOU ARE DONE",
    ];
    const lines = String(text || "").split("\n");
    const sections = [];
    let current = null;
    const flush = () => {
      if (current) sections.push(current);
      current = null;
    };
    for (const line of lines) {
      const trimmed = line.trim();
      const isHeader = headers.includes(trimmed) || (trimmed && /^[A-Z0-9][A-Z0-9 \+\-]{6,}$/.test(trimmed));
      if (isHeader && trimmed === trimmed.toUpperCase()) {
        flush();
        current = { title: trimmed, body: "" };
      } else {
        if (!current) current = { title: "GUIDE", body: "" };
        current.body += (current.body ? "\n" : "") + line;
      }
    }
    flush();
    // Bonus section = any section after the required 5 headers
    const main = [];
    const bonus = [];
    for (const s of sections) {
      if (headers.includes(s.title)) main.push(s);
      else bonus.push(s);
    }
    return { main, bonus };
  };

  const generateGuide = async () => {
    if (!task) return;
    setGuideLoading(true);
    setError("");
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: "task_guide",
          task,
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to generate guide.");
      setGuideText(data.guide || "");

      const currentUserId = await getCurrentUserId();
      fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: currentUserId || "anonymous",
          event_type: "action",
          page_name: "My Tasks",
          action_name: "Asked AI Suggestion",
          details: `Requested AI suggestion for task "${String(task.title || "Untitled task")}"`,
          session_id: getCurrentSessionId(),
        }),
      }).catch(() => {});
    } catch (e) {
      setError(e?.message || "Failed to generate guide.");
    } finally {
      setGuideLoading(false);
    }
  };

  if (loading) {
    return (
      <main className="p-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-sm">
          Loading task...
        </div>
      </main>
    );
  }

  if (!task) {
    return (
      <main className="p-6">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          {error || "Task not found."}
        </div>
      </main>
    );
  }

  const parentCampaignHref = task.campaign_id ? `/campaigns/${task.campaign_id}` : null;
  const parentMilestoneHref = task.milestone_id
    ? `/milestones/${task.campaign_id || "general"}/${task.milestone_id}`
    : null;

  return (
    <ObjectDetailLayout
      header={
        <section className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Task</span>
                <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3]">
                  {task.auto_number || "TSK-001"}
                </span>
                <span className="rounded-full border border-[#dddbda] bg-[#fafaf9] px-2 py-0.5 text-[10px] font-semibold text-[#181818]">
                  {task.status || "To Do"}
                </span>
              </div>
              <h1 className="mt-0.5 truncate text-sm font-bold text-[#032d60]" title={task.title || "Untitled Task"}>
                {task.title || "Untitled Task"}
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {savingToast ? (
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#2e844a]">
                  {savingToast}
                </span>
              ) : null}
              <button
                onClick={() => {
                  if (returnTo) router.push(returnTo);
                  else router.back();
                }}
                className="rounded-full border border-[#747474] bg-white px-3 py-1 text-xs font-semibold text-[#0176d3] hover:bg-[#f3f3f3]"
              >
                ← Back to Tasks
              </button>
            </div>
          </div>

          {error ? (
            <div className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-[#ba0517]">{error}</div>
          ) : null}
        </section>
      }
      left={
        <LightningRecordTabs
          activeTab={activeTab}
          onChange={setActiveTab}
          tabs={[
            {
              id: "details",
              label: "Details",
              icon: FileText,
              content: (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">
                      Task Title
                    </label>
                    <input
                      value={task.title || ""}
                      onChange={(e) => setTask((prev) => ({ ...prev, title: e.target.value }))}
                      onBlur={() => patch({ title: task.title })}
                      className="mt-1 w-full rounded-md border border-[#c9c9c9] px-3 py-1.5 text-sm font-semibold text-[#181818] outline-none transition focus:border-[#0176d3] focus:ring-2 focus:ring-[#0176d3]/20"
                    />
                  </div>

                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">Status Path</p>
                    <StatusPipeline value={task.status || "To Do"} onChange={(next) => patch({ status: next })} />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">
                        Priority
                      </label>
                      <select
                        value={task.priority || "Medium"}
                        onChange={(e) => patch({ priority: e.target.value })}
                        className="mt-1 w-full rounded-md border border-[#c9c9c9] bg-white px-2.5 py-1.5 text-xs font-medium text-[#181818] outline-none transition focus:border-[#0176d3]"
                      >
                        {PRIORITIES.map((p) => (
                          <option key={`prio-${p}`} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">
                        Task Type
                      </label>
                      <select
                        value={task.task_type || "Generic Task"}
                        onChange={(e) => patch({ task_type: e.target.value })}
                        className="mt-1 w-full rounded-md border border-[#c9c9c9] bg-white px-2.5 py-1.5 text-xs font-medium text-[#181818] outline-none transition focus:border-[#0176d3]"
                      >
                        {TASK_TYPES.map((tt) => (
                          <option key={`type-${tt}`} value={tt}>
                            {tt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">Description</p>
                    <textarea
                      value={task.description || ""}
                      onChange={(e) => setTask((prev) => ({ ...prev, description: e.target.value }))}
                      onBlur={() => patch({ description: task.description })}
                      rows={4}
                      className="mt-1 w-full resize-none rounded-md border border-[#c9c9c9] px-3 py-2 text-xs text-[#181818] outline-none transition focus:border-[#0176d3] focus:ring-2 focus:ring-[#0176d3]/20"
                    />
                  </div>

                  {Array.isArray(task.channel_tags) && task.channel_tags.length ? (
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">Channel Tags</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {task.channel_tags.map((tag) => (
                          <span
                            key={`tag-${tag}`}
                            className="rounded-full border border-[#dddbda] bg-[#fafaf9] px-2.5 py-0.5 text-[11px] text-[#444444]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">Campaign Context</p>
                    <div className="mt-1 whitespace-pre-wrap rounded-md border border-[#dddbda] bg-[#fafaf9] px-3 py-2 text-xs text-[#444444]">
                      {task.campaign_context || "—"}
                    </div>
                  </div>
                </div>
              ),
            },
            {
              id: "post",
              label: "Post & Schedule",
              icon: CalendarClock,
              count: taskPosts.length,
              content: (
                <TaskPostStudio
                  task={task}
                  currentUserName={assignee?.name || "Marketing Team"}
                  initialPostId={searchParams.get("postId") || ""}
                  externalPosts={taskPosts}
                  externalLoadingPosts={loadingTaskPosts}
                  externalLinkedinConnected={linkedinConnected}
                  externalLinkedinName={linkedinName}
                  onPostsChanged={loadTaskPosts}
                />
              ),
            },
            {
              id: "ai-guide",
              label: "AI Task Guide",
              icon: Sparkles,
              content: (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">✦ AI Task Guide</h3>
                      <p className="text-[11px] text-[#706e6b]">Step-by-step execution guide and copy-ready drafts for this task</p>
                    </div>
                    <button
                      onClick={generateGuide}
                      className="rounded-full bg-[#0176d3] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#014486]"
                    >
                      {guideText ? "Regenerate Guide" : "Generate Guide"}
                    </button>
                  </div>

                  {guideLoading ? (
                    <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-3 text-xs text-[#444444]">
                      <ThinkingDisplay preset="general" />
                    </div>
                  ) : null}

                  {!guideLoading && !guideText ? (
                    <div className="rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] p-6 text-center text-xs text-[#706e6b]">
                      Click &ldquo;Generate Guide&rdquo; to create tailored AI execution steps and copy-ready snippets for this task.
                    </div>
                  ) : null}

                  {guideText ? (
                    <div className="space-y-2.5">
                      {(() => {
                        const { main, bonus } = parseGuide(guideText);
                        return (
                          <>
                            {main.map((s) => (
                              <div key={s.title} className="rounded-md border border-[#dddbda] bg-white p-3">
                                <div className="border-b border-[#f3f3f3] pb-1.5 text-xs font-semibold text-[#181818]">
                                  {s.title}
                                </div>
                                <div className="mt-1.5 whitespace-pre-wrap text-xs leading-5 text-[#444444]">
                                  {s.body.trim()}
                                </div>
                              </div>
                            ))}
                            {bonus.map((s) => (
                              <div key={`bonus-${s.title}`} className="rounded-md border border-[#dddbda] bg-white p-3">
                                <div className="border-b border-[#f3f3f3] pb-1.5 text-xs font-semibold text-[#181818]">
                                  {s.title}
                                </div>
                                <div className="mt-2 rounded-md border border-[#dddbda] bg-[#fafaf9] p-2.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="text-[11px] font-semibold text-[#444444]">Copy-ready</p>
                                    <button
                                      onClick={() => navigator.clipboard.writeText(String(s.body || "").trim())}
                                      className="rounded-full border border-[#747474] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0176d3] hover:bg-[#f3f3f3]"
                                    >
                                      Copy
                                    </button>
                                  </div>
                                  <pre className="mt-1.5 whitespace-pre-wrap text-xs leading-5 text-[#181818]">
                                    {String(s.body || "").trim()}
                                  </pre>
                                </div>
                              </div>
                            ))}
                          </>
                        );
                      })()}
                    </div>
                  ) : null}
                </div>
              ),
            },
            {
              id: "related",
              label: task.campaign_id ? "Related Tasks" : "Deliverables & Siblings",
              icon: ListChecks,
              count: relatedTasks.length,
              content: (
                <ChildRecordsTable
                  title={task.campaign_id ? "Related Campaign Tasks" : "Task Deliverables & Context"}
                  count={relatedTasks.length}
                  columns={[
                    {
                      key: "title",
                      label: "Task Title",
                      render: (row) => (
                        <Link
                          href={`/tasks/${encodeURIComponent(row.id)}`}
                          className="font-semibold text-[#0176d3] hover:underline"
                        >
                          {row.title}
                        </Link>
                      ),
                    },
                    {
                      key: "created_at",
                      label: "Created Date",
                      render: (row) => <span className="whitespace-nowrap text-xs text-[#444444]">{formatDateTimeIST(row.created_at)}</span>,
                    },
                    {
                      key: "status",
                      label: "Status",
                      render: (row) => (
                        <span className="rounded-full border border-[#dddbda] bg-[#fafaf9] px-2 py-0.5 text-[11px] font-semibold text-[#181818]">
                          {row.status || "To Do"}
                        </span>
                      ),
                    },
                    {
                      key: "auto_number",
                      label: "Task No.",
                      render: (row) => (
                        <Link
                          href={`/tasks/${encodeURIComponent(row.id)}`}
                          className="inline-block rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                        >
                          {row.auto_number || "TSK-001"}
                        </Link>
                      ),
                    },
                    {
                      key: "due_date",
                      label: "Due Date",
                      render: (row) => <span className="text-xs text-[#444444]">{formatDateOnlyIST(row.due_date)}</span>,
                    },
                  ]}
                  rows={relatedTasks.map((rt) => ({ ...rt, key: rt.id }))}
                  emptyText="No related sibling tasks found."
                />
              ),
            },
          ]}
        />
      }
      right={
        activeTab === "post" ? null : (
          <MiscInfoCard
            title="Record Information"
            autoNumber={task.auto_number || "TSK-001"}
            autoNumberLabel="Task Number"
            createdAt={task.created_at}
          >
            <ParentLookupCard
              label="Parent Campaign"
              title={task.campaign_name ? `${task.campaign_no ? `${task.campaign_no} · ` : ""}${task.campaign_name}` : task.campaign_id ? "Open Campaign" : null}
              href={parentCampaignHref}
              emptyText="No parent campaign linked"
            />
            {task.milestone_id || task.milestone_name ? (
              <ParentLookupCard
                label="Parent Milestone"
                title={task.milestone_name || "Open Milestone"}
                href={parentMilestoneHref}
                emptyText="None"
              />
            ) : null}

            <div className="space-y-2.5 pt-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">Assignee</p>
                <select
                  value={task.assignee_id || ""}
                  onChange={(e) => patch({ assignee_id: e.target.value || null, assignee_team: null })}
                  className="mt-1 w-full rounded-md border border-[#c9c9c9] bg-white px-2.5 py-1.5 text-xs text-[#181818]"
                >
                  <option value="">Unassigned</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.avatar || ""} {u.name} — {u.role || "—"}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">Due Date</p>
                  <button
                    type="button"
                    onClick={suggestDueDate}
                    className="rounded-full border border-[#747474] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0176d3] hover:bg-[#f3f3f3]"
                  >
                    AI Suggest
                  </button>
                </div>
                <input
                  type="date"
                  value={task.due_date || ""}
                  onChange={(e) => patch({ due_date: e.target.value || null })}
                  className="mt-1 w-full rounded-md border border-[#c9c9c9] bg-white px-2.5 py-1.5 text-xs text-[#181818]"
                />
                {/^\d{4}-\d{2}-\d{2}/.test(String(task.due_date || "")) ? (
                  <Link
                    href={`/post-schedule/${String(task.due_date).slice(0, 4)}/${String(task.due_date).slice(5, 7)}/${String(task.due_date).slice(0, 10)}`}
                    className="mt-1 inline-block text-[11px] font-semibold text-[#0176d3] hover:underline"
                  >
                    View Day in Social Media Post →
                  </Link>
                ) : null}
                {dueReason ? <p className="mt-1 text-[11px] italic text-[#706e6b]">{dueReason}</p> : null}
              </div>
            </div>
          </MiscInfoCard>
        )
      }
    />
  );
}

