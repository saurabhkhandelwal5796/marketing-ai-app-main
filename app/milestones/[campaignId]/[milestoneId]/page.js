"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuditUserAndPage } from "../../../../lib/useAuditPageVisit";
import { Activity, ArrowLeft, Check, FileText, Flag, ListChecks, Plus, Save, Trash2 } from "lucide-react";
import { Lightbulb, TrendingUp, AlertCircle, Target, ChevronDown, ChevronUp } from "lucide-react";
import {
  ChildRecordsTable,
  LightningRecordTabs,
  MiscInfoCard,
  ObjectDetailLayout,
  ParentLookupCard,
} from "../../../../components/salesforce/ObjectPrimitives";
import { CreateTaskModal } from "../../../../components/salesforce/CreateMilestoneTaskModals";
import { formatDateTimeIST } from "../../../../lib/objectUtils";


function initials(name) {
  return String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0] || "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function formatDateLabel(value) {
  if (!value) return "-";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function statusBadgeStyles(status) {
  if (status === "Completed") return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (status === "In Progress") return "border-blue-200 bg-blue-50 text-blue-700";
  if (status === "Overdue") return "border-red-200 bg-red-50 text-red-700";
  return "border-slate-300 bg-slate-100 text-slate-700";
}

function progressBarColor(status) {
  if (status === "Completed") return "bg-emerald-500";
  if (status === "In Progress") return "bg-blue-500";
  if (status === "Overdue") return "bg-red-500";
  return "bg-slate-400";
}

const STATUSES = ["Not Started", "In Progress", "Completed", "Overdue"];

export default function MilestoneDetailPage() {
  useAuditUserAndPage("Milestones");
  const { campaignId, milestoneId } = useParams();

  const [milestone, setMilestone] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedIndicator, setSavedIndicator] = useState("");
  const [activityLog, setActivityLog] = useState([]);
  const [createTaskModalOpen, setCreateTaskModalOpen] = useState(false);

  // Editable fields
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [status, setStatus] = useState("Not Started");
  // AI Guidance states
const [guidanceData, setGuidanceData] = useState(null);
const [guidanceLoading, setGuidanceLoading] = useState(false);
const [guidanceError, setGuidanceError] = useState("");
const [guidanceOpen, setGuidanceOpen] = useState(false);



  const saveTimeoutRef = useRef(null);
  const isInitialLoad = useRef(true);

  const addLog = useCallback((message) => {
    const now = new Date();
    const time = now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
    setActivityLog((prev) => [{ message, time }, ...prev].slice(0, 20));
  }, []);

  // Load milestone data + users
  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const [milestonesRes, usersRes] = await Promise.all([
          fetch("/api/milestones"),
          fetch("/api/users"),
        ]);
        const milestonesData = await milestonesRes.json();
        const usersData = await usersRes.json();

        if (!milestonesRes.ok) throw new Error(milestonesData?.error || "Failed to load milestones.");
        if (usersRes.ok && Array.isArray(usersData?.users)) setUsers(usersData.users);

        const all = Array.isArray(milestonesData?.milestones) ? milestonesData.milestones : [];
        const found = all.find((m) => m.id === milestoneId);
        if (!found) throw new Error("Milestone not found.");

        setMilestone(found);
        setTitle(found.title || "");
        setDescription(found.description || "");
        setStartDate(found.start_date || "");
        setEndDate(found.end_date || "");
        setAssigneeId(found.assignee_id || "");
        setStatus(found.status || "Not Started");
        setTasks(Array.isArray(found.tasks) ? found.tasks : []);
      } catch (err) {
        setError(err?.message || "Failed to load milestone.");
      } finally {
        setLoading(false);
        // Mark initial load as complete after a brief delay
        setTimeout(() => { isInitialLoad.current = false; }, 500);
      }
    };
    load();
  }, [milestoneId]);

  // Auto-save milestone fields (debounced)
  const autoSaveMilestone = useCallback(
    (fieldsToSave, logMessage) => {
      if (isInitialLoad.current) return;
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);

      saveTimeoutRef.current = setTimeout(async () => {
        setSaving(true);
        setSavedIndicator("");
        try {
          const res = await fetch(`/api/milestones/${milestoneId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(fieldsToSave),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data?.error || "Save failed");
          setSavedIndicator("Saved");
          if (logMessage) addLog(logMessage);
          setTimeout(() => setSavedIndicator(""), 2000);
        } catch (err) {
          setSavedIndicator("Save failed");
          setTimeout(() => setSavedIndicator(""), 3000);
        } finally {
          setSaving(false);
        }
      }, 800);
    },
    [milestoneId, addLog]
  );

  // Field change handlers with auto-save
  const handleTitleChange = (val) => {
    setTitle(val);
    autoSaveMilestone({ title: val }, "Title changed");
  };
  const handleDescriptionChange = (val) => {
    setDescription(val);
    autoSaveMilestone({ description: val }, "Description updated");
  };
  const handleStartDateChange = (val) => {
    setStartDate(val);
    autoSaveMilestone({ start_date: val }, "Start date changed");
  };
  const handleEndDateChange = (val) => {
    setEndDate(val);
    autoSaveMilestone({ end_date: val }, "End date changed");
  };
  const handleAssigneeChange = (val) => {
    setAssigneeId(val);
    const userName = users.find((u) => u.id === val)?.name || "Unknown";
    autoSaveMilestone({ assignee_id: val || null }, `Assignee updated to ${userName}`);
  };

  // Task checkbox toggle
  const handleTaskToggle = async (taskId, currentStatus) => {
    const newStatus = currentStatus === "Completed" ? "Not Started" : "Completed";

    // Optimistic update
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t))
    );

    try {
      const res = await fetch(`/api/milestones/${milestoneId}/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to update task");
      setStatus(data.status);
      setMilestone((prev) => prev ? { ...prev, progress: data.progress, status: data.status } : prev);
      addLog(`Task marked as ${newStatus}`);
    } catch (err) {
      // Revert
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: currentStatus } : t))
      );
    }
  };

  // Delete task
  const handleDeleteTask = async (taskId) => {
    const removed = tasks.find((t) => t.id === taskId);
    setTasks((prev) => prev.filter((t) => t.id !== taskId));

    try {
      const res = await fetch(`/api/milestones/tasks/${taskId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to delete task");
      addLog(`Task "${removed?.title || ""}" deleted`);

      // Refresh milestone data to get updated progress
      const milestonesRes = await fetch("/api/milestones");
      const milestonesData = await milestonesRes.json();
      if (milestonesRes.ok) {
        const all = Array.isArray(milestonesData?.milestones) ? milestonesData.milestones : [];
        const found = all.find((m) => m.id === milestoneId);
        if (found) {
          setMilestone(found);
          setStatus(found.status);
          setTasks(Array.isArray(found.tasks) ? found.tasks : []);
        }
      }
    } catch (err) {
      if (removed) setTasks((prev) => [...prev, removed]);
    }
  };

  // Get AI Guidance
const handleGetGuidance = async () => {
  if (guidanceData && !guidanceOpen) {
    setGuidanceOpen(true);
    return;
  }

  setGuidanceLoading(true);
  setGuidanceError("");
  setGuidanceOpen(true);

  try {
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        step: "milestone_guidance",
        company: milestone?.campaign_name || "",
        campaign: title,
        description: description,
        milestoneTitle: title,
        milestoneDescription: description,
        milestoneTasks: tasks,
        milestoneStatus: status,
        milestoneProgress: progress,
      }),
    });

    const data = await res.json();
    if (!res.ok || data?.error) throw new Error(data?.error || "Failed to get guidance");

    setGuidanceData(data);
    addLog("AI guidance generated");
  } catch (err) {
    setGuidanceError(err?.message || "Failed to generate guidance");
  } finally {
    setGuidanceLoading(false);
  }
};


  // Manual save all button
  const handleSaveAll = async () => {
    setSaving(true);
    setSavedIndicator("");
    try {
      const res = await fetch(`/api/milestones/${milestoneId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          start_date: startDate,
          end_date: endDate,
          assignee_id: assigneeId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Save failed");
      setSavedIndicator("All changes saved");
      addLog("All changes saved");
      setTimeout(() => setSavedIndicator(""), 2500);
    } catch (err) {
      setSavedIndicator("Save failed");
      setTimeout(() => setSavedIndicator(""), 3000);
    } finally {
      setSaving(false);
    }
  };

  const completedCount = tasks.filter((t) => t.status === "Completed").length;
  const progress = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-50 p-6">
        <div className="mx-auto max-w-4xl">
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
            Loading milestone...
          </div>
        </div>
      </main>
    );
  }

  if (error && !milestone) {
    return (
      <main className="min-h-screen bg-slate-50 p-6">
        <div className="mx-auto max-w-4xl space-y-4">
          <Link
            href="/milestones"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-slate-900"
          >
            <ArrowLeft size={16} />
            Back to Milestones
          </Link>
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-700 shadow-sm">
            {error}
          </div>
        </div>
      </main>
    );
  }

  const parentCampaignHref = milestone?.campaign_id ? `/campaigns/${milestone.campaign_id}` : null;

  return (
    <>
    <ObjectDetailLayout
      header={
        <section className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0176d3] text-white">
                <Flag size={15} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Milestone</span>
                  <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3]">
                    {milestone?.auto_number || "MS-001"}
                  </span>
                </div>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  className="mt-0.5 w-full border-none bg-transparent p-0 text-sm font-bold text-[#032d60] placeholder-[#706e6b] outline-none focus:ring-0"
                  placeholder="Milestone title..."
                />
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Link
                href="/milestones"
                className="inline-flex items-center gap-1 rounded-full border border-[#747474] bg-white px-3 py-1.5 text-xs font-semibold text-[#0176d3] transition hover:bg-[#f3f3f3]"
              >
                <ArrowLeft size={13} />
                Back to Milestones
              </Link>

              {savedIndicator && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    savedIndicator === "Save failed"
                      ? "bg-red-50 text-[#ba0517]"
                      : "bg-emerald-50 text-[#2e844a]"
                  }`}
                >
                  {savedIndicator}
                </span>
              )}
              {saving && (
                <span className="text-xs text-[#706e6b] animate-pulse">Saving...</span>
              )}

              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  addLog(`Status changed to ${e.target.value}`);
                }}
                className={`cursor-pointer appearance-none rounded-full border px-3 py-1 text-xs font-semibold outline-none ${statusBadgeStyles(status)}`}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>

              <button
                onClick={handleSaveAll}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0176d3] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#014486] disabled:opacity-50"
              >
                <Save size={13} />
                Save Changes
              </button>
            </div>
          </div>

          {/* Progress bar */}
          <div className="mt-3 border-t border-[#f3f3f3] pt-2.5">
            <div className="mb-1 flex items-center justify-between text-xs font-medium text-[#444444]">
              <span>Progress</span>
              <span>{progress}% — {completedCount}/{tasks.length} tasks done</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-500 ${progressBarColor(status)}`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        </section>
      }
      left={
        <LightningRecordTabs
          defaultTab="details"
          tabs={[
            {
              id: "details",
              label: "Details",
              icon: FileText,
              content: (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div>
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">Start Date</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => handleStartDateChange(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#c9c9c9] bg-white px-3 py-1.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">End Date</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => handleEndDateChange(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#c9c9c9] bg-white px-3 py-1.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">Assignee</label>
                    <select
                      value={assigneeId}
                      onChange={(e) => handleAssigneeChange(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#c9c9c9] bg-white px-3 py-1.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                    >
                      <option value="">Unassigned</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>{u.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">Description</label>
                    <textarea
                      value={description}
                      onChange={(e) => handleDescriptionChange(e.target.value)}
                      rows={5}
                      className="mt-1 w-full resize-none rounded-md border border-[#c9c9c9] bg-white px-3 py-2 text-xs leading-5 text-[#181818] outline-none focus:border-[#0176d3]"
                      placeholder="Add a description for this milestone..."
                    />
                  </div>
                </div>
              ),
            },
            {
              id: "tasks",
              label: "Tasks",
              icon: ListChecks,
              count: tasks.length,
              content: (
                <div className="space-y-3">
                  <ChildRecordsTable
                    title="Tasks"
                    count={tasks.length}
                    headerAction={
                      <button
                        type="button"
                        onClick={() => setCreateTaskModalOpen(true)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#0176d3] px-3 py-1 text-xs font-semibold text-white transition hover:bg-[#014486]"
                      >
                        <Plus size={13} />
                        New Task
                      </button>
                    }
                    columns={[
                      {
                        key: "title",
                        label: "Task Title",
                        render: (t) => (
                          <Link
                            href={`/tasks/${encodeURIComponent(`milestone:${t.id}`)}`}
                            className={`font-semibold hover:underline ${
                              t.status === "Completed" ? "text-[#706e6b] line-through" : "text-[#0176d3]"
                            }`}
                          >
                            {t.title}
                          </Link>
                        ),
                      },
                      {
                        key: "created_at",
                        label: "Created Date",
                        render: (t) => <span className="whitespace-nowrap text-xs text-[#444444]">{formatDateTimeIST(t.created_at)}</span>,
                      },
                      {
                        key: "status",
                        label: "Status",
                        render: (t) => (
                          <button
                            type="button"
                            onClick={() => handleTaskToggle(t.id, t.status)}
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold transition ${statusBadgeStyles(t.status)}`}
                            title="Click to toggle status"
                          >
                            {t.status || "Not Started"}
                          </button>
                        ),
                      },
                      {
                        key: "auto_number",
                        label: "Task No.",
                        render: (t) => (
                          <Link
                            href={`/tasks/${encodeURIComponent(`milestone:${t.id}`)}`}
                            className="inline-block rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                          >
                            {t.auto_number || `TSK-${String((t._idx ?? 0) + 1).padStart(3, "0")}`}
                          </Link>
                        ),
                      },
                      {
                        key: "task_type",
                        label: "Task Type",
                        render: (t) => <span className="text-xs text-[#444444]">{t.task_type || "Generic Task"}</span>,
                      },
                      {
                        key: "assignee_name",
                        label: "Assignee",
                        render: (t) => (
                          <span className="text-xs text-[#444444]">
                            {t.assignee_name && t.assignee_name !== "-" ? t.assignee_name : "Unassigned"}
                          </span>
                        ),
                      },
                      {
                        key: "actions",
                        label: "Actions",
                        render: (t) => (
                          <button
                            onClick={() => handleDeleteTask(t.id)}
                            className="rounded p-1 text-[#706e6b] transition hover:bg-red-50 hover:text-[#ba0517]"
                            title="Delete task"
                          >
                            <Trash2 size={13} />
                          </button>
                        ),
                      },
                    ]}
                    rows={tasks.map((t, idx) => ({ ...t, _idx: idx, key: t.id }))}
                    emptyText="No tasks yet. Click + New Task above to create tasks with AI or manually."
                  />
                </div>
              ),
            },
            {
              id: "guidance",
              label: "AI Guidance",
              icon: Lightbulb,
              content: (
                <div className="space-y-3">
                  <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#eef4ff] text-[#0176d3]">
                        <Lightbulb size={16} />
                      </div>
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">
                          AI Milestone Guidance
                        </h3>
                        <p className="text-[11px] text-[#706e6b]">
                          Recommendations to achieve this milestone faster
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={handleGetGuidance}
                      disabled={guidanceLoading}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#0176d3] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#014486] disabled:opacity-50"
                    >
                      {guidanceLoading ? (
                        <>Generating...</>
                      ) : guidanceData ? (
                        <>
                          {guidanceOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          {guidanceOpen ? "Hide" : "Show"} Guidance
                        </>
                      ) : (
                        <>
                          <Lightbulb size={14} />
                          Get AI Guidance
                        </>
                      )}
                    </button>
                  </div>

                  {guidanceError && (
                    <div className="rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-[#ba0517]">
                      {guidanceError}
                    </div>
                  )}

                  {!guidanceData && !guidanceLoading && !guidanceError ? (
                    <div className="rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] p-6 text-center text-xs text-[#706e6b]">
                      Click &ldquo;Get AI Guidance&rdquo; to generate tailored action steps, best practices, and success metrics for this milestone.
                    </div>
                  ) : null}

                  {guidanceOpen && guidanceData && (
                    <div className="space-y-3">
                      <div className="rounded-md border border-blue-100 bg-[#eef4ff]/60 p-3">
                        <p className="whitespace-pre-wrap text-xs leading-5 text-[#181818]">
                          {guidanceData.guidance}
                        </p>
                      </div>

                      <div>
                        <div className="mb-2 flex items-center gap-1.5">
                          <Target className="text-[#2e844a]" size={15} />
                          <h4 className="text-xs font-semibold text-[#181818]">Key Recommendations</h4>
                        </div>
                        <div className="space-y-1.5">
                          {guidanceData.keyRecommendations?.map((rec, idx) => (
                            <div key={idx} className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50/40 p-2.5">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2e844a] text-[10px] font-bold text-white">
                                {idx + 1}
                              </span>
                              <p className="text-xs text-[#181818]">{rec}</p>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="mb-2 flex items-center gap-1.5">
                          <TrendingUp className="text-[#0176d3]" size={15} />
                          <h4 className="text-xs font-semibold text-[#181818]">Action Steps</h4>
                        </div>
                        <div className="space-y-2">
                          {guidanceData.actionSteps?.map((action, idx) => (
                            <div key={idx} className="rounded-md border border-[#dddbda] bg-white p-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex-1">
                                  <p className="text-xs font-semibold text-[#181818]">{action.step}</p>
                                  <p className="mt-0.5 text-xs text-[#444444]">{action.description}</p>
                                </div>
                                <span className="shrink-0 rounded-full border border-blue-200 bg-[#eef4ff] px-2 py-0.5 text-[11px] font-medium text-[#0176d3]">
                                  {action.estimatedTime}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="mb-2 flex items-center gap-1.5">
                          <Check className="text-purple-600" size={15} />
                          <h4 className="text-xs font-semibold text-[#181818]">Best Practices</h4>
                        </div>
                        <ul className="space-y-1.5">
                          {guidanceData.bestPractices?.map((practice, idx) => (
                            <li key={idx} className="flex items-start gap-2 rounded-md border border-purple-100 bg-purple-50/40 p-2.5 text-xs text-[#181818]">
                              <span className="text-purple-600">✓</span>
                              <span>{practice}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div>
                        <div className="mb-2 flex items-center gap-1.5">
                          <AlertCircle className="text-[#dd7a01]" size={15} />
                          <h4 className="text-xs font-semibold text-[#181818]">Common Pitfalls to Avoid</h4>
                        </div>
                        <ul className="space-y-1.5">
                          {guidanceData.commonPitfalls?.map((pitfall, idx) => (
                            <li key={idx} className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50/40 p-2.5 text-xs text-[#181818]">
                              <span>⚠️</span>
                              <span>{pitfall}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div>
                        <div className="mb-2 flex items-center gap-1.5">
                          <TrendingUp className="text-indigo-600" size={15} />
                          <h4 className="text-xs font-semibold text-[#181818]">Success Metrics</h4>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {guidanceData.successMetrics?.map((metric, idx) => (
                            <div key={idx} className="rounded-md border border-indigo-200 bg-indigo-50/40 p-2.5 text-xs font-medium text-[#181818]">
                              {metric}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ),
            },
            {
              id: "activity",
              label: "Activity Log",
              icon: Activity,
              count: activityLog.length,
              content:
                activityLog.length === 0 ? (
                  <div className="rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] p-6 text-center text-xs text-[#706e6b]">
                    No changes logged in this session yet.
                  </div>
                ) : (
                  <div className="max-h-72 space-y-2 overflow-y-auto">
                    {activityLog.map((entry, idx) => (
                      <div key={idx} className="flex items-center gap-2 rounded-md border border-[#ecebea] bg-[#fafaf9] px-3 py-2 text-xs">
                        <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-[#706e6b] border border-[#dddbda]">
                          {entry.time}
                        </span>
                        <span className="text-[#181818]">{entry.message}</span>
                      </div>
                    ))}
                  </div>
                ),
            },
          ]}
        />
      }
      right={
        <>
          {/* Right: Miscellaneous + Parent Record Lookup */}
          <MiscInfoCard
            title="Miscellaneous & Parent Lookup"
            autoNumber={milestone?.auto_number || "MS-001"}
            autoNumberLabel="Milestone Number"
            createdAt={milestone?.created_at}
            updatedAt={milestone?.updated_at}
          >
            <ParentLookupCard
              label="Parent Campaign"
              title={
                milestone?.campaign_name && milestone.campaign_name !== "-"
                  ? `${milestone.campaign_no ? `${milestone.campaign_no} · ` : ""}${milestone.campaign_name}`
                  : milestone?.campaign_id
                  ? "Open Campaign"
                  : null
              }
              href={parentCampaignHref}
              emptyText="General (No Campaign)"
            />
            <ParentLookupCard
              label="Campaign Milestones Group"
              title="View All Campaign Milestones"
              href={`/milestones/${campaignId}`}
            />
            <div className="flex items-center justify-between pt-1 text-xs">
              <span className="font-medium text-[#706e6b]">Tasks</span>
              <span className="font-semibold text-[#181818]">{completedCount}/{tasks.length} completed</span>
            </div>
          </MiscInfoCard>
        </>
      }
    />
    <CreateTaskModal
      open={createTaskModalOpen}
      onClose={() => setCreateTaskModalOpen(false)}
      campaignId={milestone?.campaign_id || null}
      campaignName={milestone?.campaign_name && milestone.campaign_name !== "-" ? milestone.campaign_name : ""}
      campaignDescription={description || milestone?.description || ""}
      defaultMilestoneId={milestoneId}
      users={users}
      onCreated={async (created, createdList) => {
        const items = Array.isArray(createdList) && createdList.length ? createdList : created ? [created] : [];
        if (items.length) {
          setTasks((prev) => [...prev, ...items]);
          addLog(
            items.length > 1
              ? `${items.length} tasks added via AI`
              : `Task "${items[0].title}" added`
          );
          try {
            const res = await fetch("/api/milestones");
            const data = await res.json();
            const found = (data?.milestones || []).find((m) => m.id === milestoneId);
            if (found) {
              setMilestone(found);
              setStatus(found.status);
              setTasks(Array.isArray(found.tasks) ? found.tasks : []);
            }
          } catch {
            // non-critical
          }
        }
      }}
    />
    </>
  );
}
