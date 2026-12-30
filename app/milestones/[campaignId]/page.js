"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuditUserAndPage } from "../../../lib/useAuditPageVisit";
// import { ArrowLeft, ChevronDown, ChevronRight, Pencil, Trash2 } from "lucide-react";
import { ArrowLeft, ChevronDown, ChevronRight, ExternalLink, FileText, Flag, ListChecks, Pencil, Plus, Trash2 } from "lucide-react";
import Avatar from "../../../components/Avatar";
import { LightningRecordTabs } from "../../../components/salesforce/ObjectPrimitives";
import { CreateMilestoneModal, CreateTaskModal } from "../../../components/salesforce/CreateMilestoneTaskModals";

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

  return "border-slate-300 bg-white text-slate-700";
}

function progressBarStyles(status) {
  if (status === "Completed") return "bg-emerald-500";
  if (status === "In Progress") return "bg-blue-500";
  if (status === "Overdue") return "bg-red-500";
  return "bg-slate-400";
}

export default function CampaignMilestonesPage() {
  useAuditUserAndPage("Milestones");
  const { campaignId } = useParams();
  const router = useRouter();
  
  const [milestones, setMilestones] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expandedMilestones, setExpandedMilestones] = useState(new Set());
  const [assigningTaskId, setAssigningTaskId] = useState("");
  const [assignmentNoticeByTaskId, setAssignmentNoticeByTaskId] = useState({});
  const [editingMilestoneId, setEditingMilestoneId] = useState(null);
  const [editForm, setEditForm] = useState({
    title: "",
    description: "",
    start_date: "",
    end_date: "",
    assignee_id: "",
    status: ""
  });
  const [savingMilestone, setSavingMilestone] = useState(false);
  const [openActionMenuId, setOpenActionMenuId] = useState(null);
  const [deletingMilestoneId, setDeletingMilestoneId] = useState(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createTaskForMilestoneId, setCreateTaskForMilestoneId] = useState("");

  const actionMenuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (actionMenuRef.current && !actionMenuRef.current.contains(e.target)) {
        setOpenActionMenuId(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);



  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      setError("");
      try {
        const [milestoneRes, userRes] = await Promise.all([fetch("/api/milestones"), fetch("/api/users")]);
        const [milestoneData, userData] = await Promise.all([milestoneRes.json(), userRes.json()]);
        if (!milestoneRes.ok || milestoneData?.error) {
          throw new Error(milestoneData?.error || "Failed to load milestones.");
        }
        if (userRes.ok && !userData?.error) {
          setUsers(Array.isArray(userData?.users) ? userData.users : []);
        }
        
        let allMilestones = Array.isArray(milestoneData?.milestones) ? milestoneData.milestones : [];
        if (campaignId === "general") {
          allMilestones = allMilestones.filter(m => !m.campaign_id);
        } else {
          allMilestones = allMilestones.filter(m => m.campaign_id === campaignId);
        }
        
        // Sort newest created first by default (matches Salesforce default Created Date desc)
        allMilestones.sort((a, b) => {
          const aTime = a?.created_at ? new Date(a.created_at).getTime() : 0;
          const bTime = b?.created_at ? new Date(b.created_at).getTime() : 0;
          return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
        });
        
        setMilestones(allMilestones);
        setExpandedMilestones(new Set());
      } catch (err) {
        setError(err?.message || "Failed to load campaign milestones.");
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [campaignId]);

  const toggleExpand = (id) => {
    setExpandedMilestones(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleTaskToggle = async (milestoneId, taskId, currentStatus) => {
    const newStatus = currentStatus === "Completed" ? "Not Started" : "Completed";
    
    // Optimistic update
    setMilestones(prev => prev.map(m => {
      if (m.id !== milestoneId) return m;
      
      const newTasks = m.tasks.map(t => {
        if (t.id !== taskId) return t;
        return { ...t, status: newStatus };
      });
      
      const completedCount = newTasks.filter(t => t.status === "Completed").length;
      const progress = newTasks.length > 0 ? Math.round((completedCount / newTasks.length) * 100) : 0;
      
      let status = "Not Started";
      if (completedCount === newTasks.length && newTasks.length > 0) status = "Completed";
      else if (completedCount > 0) status = "In Progress";
      // Simplified status logic for optimistic update
      
      return {
        ...m,
        tasks: newTasks,
        tasks_done: completedCount,
        progress,
        status
      };
    }));

    try {
      const res = await fetch(`/api/milestones/${milestoneId}/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update task");
      
      // Update with exact server values
      setMilestones(prev => prev.map(m => {
        if (m.id !== milestoneId) return m;
        return {
          ...m,
          progress: data.progress,
          status: data.status,
          tasks: m.tasks.map(t => t.id === taskId ? { ...t, status: newStatus } : t)
        };
      }));
    } catch (err) {
      console.error(err);
      // Revert optimism if needed (ignoring for brevity, can re-fetch)
    }
  };

  const handleTaskAssign = async (milestone, taskId, assigneeId) => {
    const selectedId = assigneeId || null;
    const selectedUser = selectedId ? users.find((u) => u.id === selectedId) : null;

    setAssigningTaskId(taskId);
    setAssignmentNoticeByTaskId((prev) => ({ ...prev, [taskId]: "" }));

    // Optimistic update for immediate feedback.
    setMilestones((prev) =>
      prev.map((m) =>
        m.id !== milestone.id
          ? m
          : {
              ...m,
              tasks: (m.tasks || []).map((t) =>
                t.id === taskId
                  ? {
                      ...t,
                      assignee_id: selectedId,
                      assignee_name: selectedUser?.name || "-",
                      campaign_id: m.campaign_id || null,
                      milestone_id: m.id,
                    }
                  : t
              ),
            }
      )
    );

    try {
      const res = await fetch(`/api/milestones/${milestone.id}/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignee_id: selectedId,
          milestone_id: milestone.id,
          campaign_id: milestone.campaign_id || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to assign task.");

      setMilestones((prev) =>
        prev.map((m) =>
          m.id !== milestone.id
            ? m
            : {
                ...m,
                tasks: (m.tasks || []).map((t) =>
                  t.id === taskId
                    ? {
                        ...t,
                        ...data.task,
                        campaign_id: m.campaign_id || null,
                        milestone_id: m.id,
                      }
                    : t
                ),
              }
        )
      );
      setAssignmentNoticeByTaskId((prev) => ({ ...prev, [taskId]: "Assigned" }));
      setTimeout(() => {
        setAssignmentNoticeByTaskId((prev) => ({ ...prev, [taskId]: "" }));
      }, 1200);
    } catch (err) {
      setError(err?.message || "Failed to assign task.");
    } finally {
      setAssigningTaskId("");
    }
  };

    const handleMilestoneStatusChange = async (milestoneId, newStatus) => {
    setMilestones(prev => prev.map(m => m.id === milestoneId ? { ...m, status: newStatus } : m));
    try {
      const res = await fetch(`/api/milestones/${milestoneId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update status");
    } catch (err) {
      setError(err?.message || "Failed to update milestone status.");
    }
  };


  const startEditingMilestone = (milestone) => {
    setEditingMilestoneId(milestone.id);
    setEditForm({
      title: milestone.title || "",
      description: milestone.description || "",
      start_date: milestone.start_date || "",
      end_date: milestone.end_date || "",
      assignee_id: milestone.assignee_id || "",
      status: milestone.status || "Not Started"
    });
  };

  const cancelEditingMilestone = () => {
    setEditingMilestoneId(null);
    setEditForm({
      title: "",
      description: "",
      start_date: "",
      end_date: "",
      assignee_id: "",
      status: ""
    });
  };

  const saveMilestoneChanges = async (milestoneId) => {
    setSavingMilestone(true);
    setError("");
    try {
      const res = await fetch(`/api/milestones/${milestoneId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to update milestone.");
      
      // Update local state
      setMilestones(prev => prev.map(m => 
        m.id === milestoneId ? { ...m, ...editForm } : m
      ));
      
      cancelEditingMilestone();
    } catch (err) {
      setError(err?.message || "Failed to update milestone.");
    } finally {
      setSavingMilestone(false);
    }
  };

  const handleDeleteMilestone = async (milestoneId) => {
    if (!confirm("Are you sure you want to delete this milestone?")) return;
    setDeletingMilestoneId(milestoneId);
    setError("");
    try {
      const res = await fetch(`/api/milestones/${milestoneId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to delete milestone.");
      setMilestones(prev => prev.filter(m => m.id !== milestoneId));
    } catch (err) {
      setError(err?.message || "Failed to delete milestone.");
    } finally {
      setDeletingMilestoneId(null);
    }
  };

  const reloadMilestones = useCallback(async () => {
    try {
      const res = await fetch("/api/milestones");
      const data = await res.json();
      if (!res.ok || data?.error) return;
      let list = Array.isArray(data?.milestones) ? data.milestones : [];
      if (campaignId === "general") list = list.filter((m) => !m.campaign_id);
      else list = list.filter((m) => m.campaign_id === campaignId);
      list.sort((a, b) => {
        const aTime = a?.created_at ? new Date(a.created_at).getTime() : 0;
        const bTime = b?.created_at ? new Date(b.created_at).getTime() : 0;
        return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
      });
      setMilestones(list);
    } catch {
      // ignore reload errors
    }
  }, [campaignId]);

  const campaignName = milestones[0]?.campaign_name && milestones[0]?.campaign_name !== "-" ? milestones[0]?.campaign_name : "General Campaign";
  const campaignNo = milestones[0]?.campaign_no || "";
  const totalTasksCount = milestones.reduce((acc, m) => acc + (m.task_count || (Array.isArray(m.tasks) ? m.tasks.length : 0)), 0);
  const totalTasksDone = milestones.reduce((acc, m) => acc + (m.tasks_done || 0), 0);
  const overallProgress = milestones.length > 0 ? Math.round(milestones.reduce((acc, m) => acc + (m.progress || 0), 0) / milestones.length) : 0;

  return (
    <main className="min-h-full bg-[#f3f3f3] p-2.5 sm:p-3">
      <div className="w-full space-y-2.5">
        <section className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#0176d3] text-white">
                <Flag size={15} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Campaign Milestones</span>
                  {campaignNo ? (
                    <Link
                      href={`/campaigns/${campaignId}`}
                      className="rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3] hover:underline"
                    >
                      {campaignNo}
                    </Link>
                  ) : null}
                  <span className="rounded bg-[#f3f3f3] px-1.5 py-0.5 text-[10px] font-semibold text-[#444444]">
                    {milestones.length} Milestone{milestones.length === 1 ? "" : "s"}
                  </span>
                  <span className="rounded bg-[#ebf7e6] px-1.5 py-0.5 text-[10px] font-semibold text-[#2e844a]">
                    {totalTasksDone}/{totalTasksCount} Tasks Done
                  </span>
                </div>
                <h1 className="mt-0.5 truncate text-sm font-bold text-[#032d60]" title={campaignName}>{campaignName}</h1>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <div className="hidden w-36 sm:block">
                <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                  <span>Progress</span>
                  <span className="text-[#0176d3]">{overallProgress}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5e5e5]">
                  <div
                    className="h-full rounded-full bg-[#0176d3] transition-all duration-500"
                    style={{ width: `${overallProgress}%` }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => router.push("/milestones")}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-[#747474] bg-white px-3 text-xs font-semibold text-[#0176d3] transition hover:bg-[#f3f3f3]"
              >
                <ArrowLeft size={13} />
                Milestones
              </button>
              {campaignId && campaignId !== "general" ? (
                <Link
                  href={`/campaigns/${campaignId}`}
                  className="inline-flex h-8 items-center gap-1 rounded-full border border-[#747474] bg-white px-3 text-xs font-semibold text-[#0176d3] transition hover:bg-[#f3f3f3]"
                >
                  Campaign
                  <ExternalLink size={12} />
                </Link>
              ) : null}
              <button
                type="button"
                onClick={() => setShowCreateForm(true)}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white transition hover:bg-[#014486]"
              >
                <Plus size={13} />
                New Milestone
              </button>
            </div>
          </div>
        </section>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
            Loading campaign details...
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-700 shadow-sm">
            {error}
          </div>
        ) : milestones.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
            No milestones found for this campaign.
          </div>
        ) : (
          <>
            <section className="space-y-2.5">
              {milestones.map((milestone, idx) => {
                const isExpanded = expandedMilestones.has(milestone.id);
                return (
                  <div key={milestone.id} className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs transition-all">
                        <div
                            onClick={() => toggleExpand(milestone.id)}
                            className="flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-[#fafaf9]"
                          >

                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                          {String(idx + 1).padStart(2, "0")}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-2">
                            <Link
                              href={`/milestones/${campaignId}/${milestone.id}`}
                              onClick={(e) => e.stopPropagation()}
                              title={milestone.title}
                              className="truncate font-semibold text-[#0176d3] hover:underline"
                            >
                              {milestone.title}
                            </Link>
                            <Link
                              href={`/milestones/${campaignId}/${milestone.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="shrink-0 rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3] hover:underline"
                            >
                              {milestone.auto_number || `MS-${String(idx + 1).padStart(3, "0")}`}
                            </Link>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span>{formatDateLabel(milestone.start_date)} - {formatDateLabel(milestone.end_date)}</span>
                            <span>•</span>
                            <span className="flex items-center gap-1.5">
                              <Avatar name={milestone.assignee_name || "Unassigned"} imageUrl={milestone.assignee_avatar} size="sm" />
                              {milestone.assignee_name || "Unassigned"}
                            </span>
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex shrink-0 items-center gap-4">
                        <div className="hidden sm:block w-32">
                          <div className="flex items-center justify-between text-xs font-medium text-slate-600 mb-1.5">
                            <span>{milestone.progress}%</span>
                            <span>{milestone.tasks_done}/{milestone.task_count} tasks</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${progressBarStyles(milestone.status)}`}
                              style={{ width: `${milestone.progress}%` }}
                            />
                          </div>
                        </div>
                        {/* <span className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold ${statusBadgeStyles(milestone.status)}`}>
                          {milestone.status}
                        </span> */}
<select
  value={milestone.status}
  onClick={(e) => e.stopPropagation()}
  onChange={(e) => {
    e.stopPropagation();
    handleMilestoneStatusChange(milestone.id, e.target.value);
  }}
  className={`shrink-0 cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold outline-none ${statusBadgeStyles(milestone.status)}`}
>
  <option value="Not Started">Not Started</option>
  <option value="In Progress">In Progress</option>
  <option value="Completed">Completed</option>
</select>


                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpand(milestone.id);
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {isExpanded ? "Hide Detail" : "View in Detail"}
                        </button>
                        <div className="text-slate-400">
                          {isExpanded ? <ChevronDown size={20} /> : <ChevronRight size={20} />}
                        </div>
                      </div>
                    {/* </button> */}
                   </div>


                    {/* {isExpanded && (
                      <div className="border-t border-slate-100 bg-slate-50/50 p-5">
                        <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                          <div className="rounded-xl border border-slate-200 bg-white p-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Title</p>
                            <p className="mt-1 text-sm font-semibold text-slate-900">{milestone.title || "-"}</p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Assignee</p>
                            <p className="mt-1 text-sm text-slate-700">{milestone.assignee_name || "Unassigned"}</p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Start Date</p>
                            <p className="mt-1 text-sm text-slate-700">{formatDateLabel(milestone.start_date)}</p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Due Date</p>
                            <p className="mt-1 text-sm text-slate-700">{formatDateLabel(milestone.end_date)}</p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Status</p>
                            <p className="mt-1 text-sm text-slate-700">{milestone.status || "Not Started"}</p>
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-white p-3 md:col-span-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Description</p>
                            <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{milestone.description || "-"}</p>
                          </div>
                        </div>

                        {(!milestone.tasks || milestone.tasks.length === 0) ? ( */}
                         {isExpanded && (
  <div className="border-t border-[#dddbda] bg-[#f3f3f3]/60 p-3">
    {editingMilestoneId === milestone.id ? (
      // EDIT MODE
      <div className="space-y-3 rounded-lg border border-[#dddbda] bg-white p-3.5 shadow-2xs">
        <div className="flex items-center justify-between border-b border-[#f3f3f3] pb-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">Edit Milestone</h4>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={cancelEditingMilestone}
              disabled={savingMilestone}
              className="rounded-full border border-[#747474] bg-white px-3 py-1 text-xs font-semibold text-[#444444] hover:bg-[#f3f3f3] disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => saveMilestoneChanges(milestone.id)}
              disabled={savingMilestone}
              className="rounded-full bg-[#0176d3] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[#014486] disabled:opacity-60"
            >
              {savingMilestone ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-4">
          <div className="md:col-span-2">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
              Title
            </label>
            <input
              type="text"
              value={editForm.title}
              onChange={(e) => setEditForm(prev => ({ ...prev, title: e.target.value }))}
              className="mt-1 h-8 w-full rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
              Assignee
            </label>
            <select
              value={editForm.assignee_id}
              onChange={(e) => setEditForm(prev => ({ ...prev, assignee_id: e.target.value }))}
              className="mt-1 h-8 w-full rounded-md border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
            >
              <option value="">Unassigned</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
              Status
            </label>
            <select
              value={editForm.status}
              onChange={(e) => setEditForm(prev => ({ ...prev, status: e.target.value }))}
              className="mt-1 h-8 w-full rounded-md border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
            >
              <option value="Not Started">Not Started</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
              Start Date
            </label>
            <input
              type="date"
              value={editForm.start_date}
              onChange={(e) => setEditForm(prev => ({ ...prev, start_date: e.target.value }))}
              className="mt-1 h-8 w-full rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
              Due Date
            </label>
            <input
              type="date"
              value={editForm.end_date}
              onChange={(e) => setEditForm(prev => ({ ...prev, end_date: e.target.value }))}
              className="mt-1 h-8 w-full rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
            />
          </div>

          <div className="md:col-span-4">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
              Description
            </label>
            <textarea
              value={editForm.description}
              onChange={(e) => setEditForm(prev => ({ ...prev, description: e.target.value }))}
              rows={3}
              className="mt-1 w-full rounded-md border border-[#c9c9c9] bg-white px-2.5 py-2 text-xs leading-relaxed text-[#181818] outline-none focus:border-[#0176d3]"
            />
          </div>
        </div>
      </div>
    ) : (
      <LightningRecordTabs
        defaultTab="details"
        rightSlot={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCreateTaskForMilestoneId(milestone.id)}
              className="inline-flex h-7 items-center gap-1 rounded-full bg-[#0176d3] px-2.5 text-[11px] font-semibold text-white hover:bg-[#014486]"
            >
              <Plus size={12} />
              New Task
            </button>
            <Link
              href={`/milestones/${campaignId}/${milestone.id}`}
              className="inline-flex h-7 items-center gap-1 rounded-full border border-[#dddbda] bg-white px-2.5 text-[11px] font-semibold text-[#0176d3] hover:bg-[#eef4ff]"
            >
              Open Record <ExternalLink size={11} />
            </Link>
            <div className="relative" ref={openActionMenuId === milestone.id ? actionMenuRef : null}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenActionMenuId(prev => prev === milestone.id ? null : milestone.id);
                }}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-[#747474] bg-white px-2.5 text-[11px] font-semibold text-[#181818] hover:bg-[#f3f3f3]"
              >
                Actions
                <ChevronDown size={11} />
              </button>
              {openActionMenuId === milestone.id && (
                <div className="absolute right-0 top-full z-20 mt-1 w-36 overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-lg">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenActionMenuId(null);
                      startEditingMilestone(milestone);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-[#181818] hover:bg-[#eef4ff] hover:text-[#0176d3]"
                  >
                    <Pencil size={13} />
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={deletingMilestoneId === milestone.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenActionMenuId(null);
                      handleDeleteMilestone(milestone.id);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-[#ba0517] hover:bg-red-50 disabled:opacity-60"
                  >
                    <Trash2 size={13} />
                    {deletingMilestoneId === milestone.id ? "Deleting..." : "Delete"}
                  </button>
                </div>
              )}
            </div>
          </div>
        }
        tabs={[
          {
            id: "details",
            label: "Milestone Details",
            icon: FileText,
            content: (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
                  <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] px-3 py-2 md:col-span-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Title</p>
                    <p className="mt-0.5 text-xs font-bold text-[#032d60]">{milestone.title || "-"}</p>
                  </div>
                  <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] px-3 py-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Assignee</p>
                    <p className="mt-0.5 text-xs font-semibold text-[#181818]">{milestone.assignee_name || "Unassigned"}</p>
                  </div>
                  <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] px-3 py-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Status</p>
                    <p className="mt-0.5 text-xs font-semibold text-[#181818]">{milestone.status || "Not Started"}</p>
                  </div>
                  <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] px-3 py-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Start Date</p>
                    <p className="mt-0.5 text-xs font-medium text-[#181818]">{formatDateLabel(milestone.start_date)}</p>
                  </div>
                  <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] px-3 py-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Due Date</p>
                    <p className="mt-0.5 text-xs font-medium text-[#181818]">{formatDateLabel(milestone.end_date)}</p>
                  </div>
                  <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] px-3 py-2 md:col-span-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Progress</p>
                    <p className="mt-0.5 text-xs font-semibold text-[#0176d3]">
                      {milestone.progress || 0}% ({milestone.tasks_done || 0}/{milestone.task_count || 0} tasks done)
                    </p>
                  </div>
                </div>
                <div className="rounded-md border border-[#dddbda] bg-white px-3 py-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Description</p>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-[#444444]">{milestone.description || "-"}</p>
                </div>
              </div>
            ),
          },
          {
            id: "tasks",
            label: "Tasks",
            icon: ListChecks,
            count: Array.isArray(milestone.tasks) ? milestone.tasks.length : 0,
            content: !milestone.tasks || milestone.tasks.length === 0 ? (
              <p className="py-5 text-center text-xs text-[#706e6b]">No tasks in this milestone.</p>
            ) : (
              <div className="overflow-x-auto rounded-md border border-[#dddbda] bg-white">
                <table className="salesforce-table">
                  <thead>
                    <tr>
                      <th>Task Title</th>
                      <th>Task No.</th>
                      <th>Task Type</th>
                      <th>Status</th>
                      <th>Assignee</th>
                      <th className="text-right">Open</th>
                    </tr>
                  </thead>
                  <tbody>
                    {milestone.tasks.map((task, tIdx) => {
                      const isCompleted = task.status === "Completed";
                      const returnTo = `/milestones/${campaignId}`;
                      const taskHref = `/tasks/${encodeURIComponent(`milestone:${task.id}`)}?returnTo=${encodeURIComponent(returnTo)}`;
                      return (
                        <tr key={task.id}>
                          <td>
                            <Link
                              href={taskHref}
                              className={`font-semibold hover:underline ${
                                isCompleted ? "text-[#706e6b] line-through" : "text-[#0176d3]"
                              }`}
                            >
                              {task.title}
                            </Link>
                          </td>
                          <td>
                            <Link
                              href={taskHref}
                              className="inline-block rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                            >
                              {task.auto_number || `TSK-${String(tIdx + 1).padStart(3, "0")}`}
                            </Link>
                          </td>
                          <td className="text-xs text-[#444444]">{task.task_type || "Generic Task"}</td>
                          <td>
                            <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeStyles(task.status)}`}>
                              {task.status || "Not Started"}
                            </span>
                          </td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center gap-1.5">
                              <select
                                value={task.assignee_id || ""}
                                onChange={(e) => handleTaskAssign(milestone, task.id, e.target.value)}
                                disabled={assigningTaskId === task.id}
                                className="rounded-md border border-[#c9c9c9] bg-white px-2 py-1 text-xs text-[#181818] outline-none focus:border-[#0176d3] disabled:opacity-60"
                              >
                                <option value="">Unassigned</option>
                                {users.map((u) => (
                                  <option key={u.id} value={u.id}>
                                    {u.name}
                                  </option>
                                ))}
                              </select>
                              {assignmentNoticeByTaskId[task.id] ? (
                                <span className="text-[11px] font-semibold text-[#2e844a]">
                                  {assignmentNoticeByTaskId[task.id]}
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                router.push(taskHref);
                              }}
                              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0176d3] text-white transition hover:bg-[#014486]"
                              title="View task details"
                            >
                              <ChevronRight size={13} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ),
          },
        ]}
      />
    )}
  </div>
)}
                  </div>
                );
              })}
            </section>
          </>
        )}
      </div>
   
      <CreateMilestoneModal
        open={showCreateForm}
        onClose={() => setShowCreateForm(false)}
        campaignId={campaignId}
        campaignName={campaignName}
        campaignDescription={milestones[0]?.description || ""}
        users={users}
        onCreated={reloadMilestones}
      />
      <CreateTaskModal
        open={Boolean(createTaskForMilestoneId)}
        onClose={() => setCreateTaskForMilestoneId("")}
        campaignId={campaignId}
        campaignName={campaignName}
        campaignDescription={milestones[0]?.description || ""}
        milestones={milestones}
        defaultMilestoneId={createTaskForMilestoneId}
        users={users}
        onCreated={reloadMilestones}
      />
    </main>
  );
}

