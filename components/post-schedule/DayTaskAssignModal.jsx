"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ClipboardList, Loader2, Search, Sparkles, UserCheck, X } from "lucide-react";
import { getClientSession } from "../../lib/sessionClient";
import { formatDateOnlyIST } from "../../lib/objectUtils";

const TASK_TYPES = [
  "LinkedIn Post",
  "Instagram Post",
  "Social Media Post",
  "Generic Task",
  "Blog Post",
  "Marketing Video",
  "Cold Email Campaign",
  "Company Research",
  "Email Newsletter",
  "Campaign Analysis",
  "Sales Coordination",
];

const PRIORITIES = ["Low", "Medium", "High", "Urgent"];

export default function DayTaskAssignModal({
  open,
  onClose,
  targetDate = "",
  isPast = false,
  initialMode = "create", // "create" | "assign"
  dayTasks = [],
  onCreated,
}) {
  const router = useRouter();

  const [mode, setMode] = useState(initialMode === "assign" ? "assign" : "create");
  const [sessionUser, setSessionUser] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [milestones, setMilestones] = useState([]);
  const [users, setUsers] = useState([]);
  const [existingTasks, setExistingTasks] = useState([]);
  const [loadingLookups, setLoadingLookups] = useState(false);

  // Create New Task fields
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [campaignId, setCampaignId] = useState("");
  const [milestoneId, setMilestoneId] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [taskType, setTaskType] = useState("LinkedIn Post");
  const [priority, setPriority] = useState("Medium");
  const [dueDate, setDueDate] = useState("");
  const [aiFocus, setAiFocus] = useState("");

  // Assign Existing Task fields
  const [taskSearch, setTaskSearch] = useState("");
  const [selectedExistingTaskId, setSelectedExistingTaskId] = useState("");
  const [assignUserId, setAssignUserId] = useState("");
  const [assignDueDate, setAssignDueDate] = useState("");

  const [generatingAi, setGeneratingAi] = useState(false);
  const [savingMode, setSavingMode] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setMode(initialMode === "assign" ? "assign" : "create");
    setDueDate(targetDate || "");
    setAssignDueDate(targetDate || "");
    setTaskType("LinkedIn Post");
    setPriority("Medium");
    setTitle("");
    setDescription("");
    setCampaignId("");
    setMilestoneId("");
    setAiFocus("");
    setTaskSearch("");
    const preferredDayTask =
      Array.isArray(dayTasks) && dayTasks.length > 0
        ? dayTasks.find((t) => !t?.assignee_id || !t?.assignee_name || t.assignee_name === "Unassigned") ||
          dayTasks[0]
        : null;
    setSelectedExistingTaskId(preferredDayTask?.id ? String(preferredDayTask.id) : "");
    setAssignUserId(preferredDayTask?.assignee_id ? String(preferredDayTask.assignee_id) : "");
  }, [open, targetDate, initialMode, dayTasks]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoadingLookups(true);

    (async () => {
      try {
        const [user, campRes, msRes, usersRes, tasksRes] = await Promise.all([
          getClientSession(),
          fetch("/api/campaigns?all=true", { cache: "no-store" }),
          fetch("/api/milestones", { cache: "no-store" }),
          fetch("/api/users?pageSize=50", { cache: "no-store" }),
          fetch("/api/tasks?limit=150", { cache: "no-store" }),
        ]);

        const [campData, msData, usersData, tasksData] = await Promise.all([
          campRes.json().catch(() => ({})),
          msRes.json().catch(() => ({})),
          usersRes.json().catch(() => ({})),
          tasksRes.json().catch(() => ({})),
        ]);

        if (!active) return;
        setSessionUser(user || null);
        setCampaigns(Array.isArray(campData?.campaigns) ? campData.campaigns : []);
        setMilestones(Array.isArray(msData?.milestones) ? msData.milestones : []);
        setUsers(Array.isArray(usersData?.users) ? usersData.users : []);
        setExistingTasks(Array.isArray(tasksData?.tasks) ? tasksData.tasks : []);

        if (user?.id) {
          setAssigneeId((prev) => prev || (!user.is_admin ? user.id : ""));
          setAssignUserId((prev) => prev || (!user.is_admin ? user.id : ""));
        }
      } catch {
        // Non-fatal; manual inputs remain available.
      } finally {
        if (active) setLoadingLookups(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [open]);

  const filteredMilestones = useMemo(() => {
    if (!campaignId) return milestones;
    return milestones.filter((m) => String(m.campaign_id || "") === String(campaignId));
  }, [milestones, campaignId]);

  const selectedCampaign = useMemo(
    () => campaigns.find((c) => String(c.id) === String(campaignId)) || null,
    [campaigns, campaignId]
  );

  const selectedMilestone = useMemo(
    () => milestones.find((m) => String(m.id) === String(milestoneId)) || null,
    [milestones, milestoneId]
  );

  const mergedTaskOptions = useMemo(() => {
    const byId = new Map();
    for (const t of Array.isArray(dayTasks) ? dayTasks : []) {
      if (t?.id) byId.set(String(t.id), { ...t, _onDay: true });
    }
    for (const t of existingTasks) {
      if (t?.id && !byId.has(String(t.id))) {
        byId.set(String(t.id), { ...t, _onDay: false });
      }
    }
    const list = Array.from(byId.values());
    const q = taskSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (t) =>
        String(t.title || "").toLowerCase().includes(q) ||
        String(t.auto_number || "").toLowerCase().includes(q) ||
        String(t.assignee_name || "").toLowerCase().includes(q)
    );
  }, [dayTasks, existingTasks, taskSearch]);

  const selectedExistingTask = useMemo(
    () => mergedTaskOptions.find((t) => String(t.id) === String(selectedExistingTaskId)) || null,
    [mergedTaskOptions, selectedExistingTaskId]
  );

  const handleExistingTaskSelect = (nextTaskId) => {
    setSelectedExistingTaskId(nextTaskId);
    const found = mergedTaskOptions.find((t) => String(t.id) === String(nextTaskId));
    if (found?.assignee_id) {
      setAssignUserId(String(found.assignee_id));
    }
  };

  const handleCampaignChange = (nextCampId) => {
    setCampaignId(nextCampId);
    if (nextCampId && milestoneId) {
      const m = milestones.find((item) => String(item.id) === String(milestoneId));
      if (m && String(m.campaign_id || "") !== String(nextCampId)) {
        setMilestoneId("");
      }
    }
  };

  const handleMilestoneChange = (nextMsId) => {
    setMilestoneId(nextMsId);
    if (nextMsId) {
      const m = milestones.find((item) => String(item.id) === String(nextMsId));
      if (m?.campaign_id && !campaignId) {
        setCampaignId(String(m.campaign_id));
      }
    }
  };

  const handleAiSuggest = async () => {
    setError("");
    setGeneratingAi(true);
    try {
      const formattedDay = targetDate ? formatDateOnlyIST(targetDate) : "this scheduled day";
      const focus =
        aiFocus.trim() ||
        `Create a ${taskType} task scheduled for ${formattedDay} (${targetDate || "today"}) so our team prepares and schedules a post for this slot.`;

      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: "task_generate",
          today: targetDate || new Date().toISOString().slice(0, 10),
          company: selectedCampaign?.company || selectedCampaign?.name || "Cloud Certitude",
          campaign: selectedCampaign?.goal || selectedCampaign?.name || taskType + " Brand & Lead Generation",
          website: selectedCampaign?.website || "",
          description: selectedCampaign?.description || "",
          milestoneTitle: selectedMilestone?.title || "",
          userPrompt: focus,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Failed to generate AI task suggestion.");

      if (data.title) setTitle(String(data.title));
      if (data.description) setDescription(String(data.description));
      if (data.taskType && TASK_TYPES.includes(data.taskType)) {
        setTaskType(data.taskType);
      }
      if (data.priority && PRIORITIES.includes(data.priority)) {
        setPriority(data.priority);
      }
    } catch (e) {
      setError(e?.message || "AI suggestion failed.");
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleCreateSubmit = async (openPostStudioAfter = false) => {
    if (!title.trim()) {
      setError("Please enter a Task Title or click AI Suggest.");
      return;
    }

    setError("");
    setSavingMode(openPostStudioAfter ? "studio" : "save");
    try {
      let createdTask = null;
      let routeId = "";

      if (milestoneId) {
        const res = await fetch(`/api/milestones/${milestoneId}/tasks`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            task_type: taskType,
            assignee_id: assigneeId || null,
            priority,
            due_date: dueDate || null,
            status: "Not Started",
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || "Failed to create milestone task.");
        createdTask = data?.task || null;
        if (createdTask?.id) routeId = `milestone:${createdTask.id}`;
      } else {
        const res = await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            task_type: taskType,
            assignee_id: assigneeId || null,
            priority,
            due_date: dueDate || null,
            status: "To Do",
            campaign_id: campaignId || null,
            campaign_context: selectedCampaign?.name || "",
            channel_tags: taskType === "LinkedIn Post" ? ["LinkedIn"] : taskType === "Instagram Post" ? ["Instagram"] : [],
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || "Failed to create task.");
        createdTask = data?.task || null;
        if (createdTask?.id) routeId = String(createdTask.id);
      }

      if (typeof onCreated === "function") {
        await onCreated(createdTask, routeId);
      }

      if (openPostStudioAfter && routeId) {
        onClose?.();
        router.push(`/tasks/${routeId}?tab=post`);
      } else {
        onClose?.();
      }
    } catch (e) {
      setError(e?.message || "Failed to create task.");
    } finally {
      setSavingMode("");
    }
  };

  const handleAssignSubmit = async (openPostStudioAfter = false) => {
    if (!selectedExistingTaskId) {
      setError("Please select an existing task to assign.");
      return;
    }

    setError("");
    setSavingMode(openPostStudioAfter ? "studio" : "save");
    try {
      const targetUserId = isAdmin ? assignUserId || null : sessionUser?.id || null;
      const res = await fetch(`/api/tasks/${encodeURIComponent(selectedExistingTaskId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignee_id: targetUserId,
          due_date: assignDueDate || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to assign task.");

      if (typeof onCreated === "function") {
        await onCreated(data?.task || null, selectedExistingTaskId);
      }

      if (openPostStudioAfter) {
        onClose?.();
        router.push(`/tasks/${encodeURIComponent(selectedExistingTaskId)}?tab=post`);
      } else {
        onClose?.();
      }
    } catch (e) {
      setError(e?.message || "Failed to assign task.");
    } finally {
      setSavingMode("");
    }
  };

  if (!open) return null;

  const isAdmin = Boolean(sessionUser?.is_admin);
  const displayDay = targetDate ? formatDateOnlyIST(targetDate) : "Selected Day";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      onClick={() => !savingMode && onClose?.()}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-[6px] border border-[#dddbda] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-[#dddbda] bg-[#f8f9fb] px-5 pt-3.5 pb-2.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#eef4ff] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#0176d3]">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {displayDay}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    isPast
                      ? "border border-[#f2c48d] bg-[#fff8ee] text-[#9a5514]"
                      : "border border-[#b9d6f2] bg-[#eef4ff] text-[#0176d3]"
                  }`}
                >
                  {isPast ? "Past Day Slot" : "Upcoming Content Slot"}
                </span>
              </div>
              <h2 className="mt-1.5 text-[16px] font-bold text-[#032d60]">
                {mode === "create" ? "Create New Task" : "Assign Existing Task"}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={Boolean(savingMode)}
              className="rounded-[4px] p-1 text-[#706e6b] hover:bg-[#ecebea] hover:text-[#181818] disabled:opacity-50"
              title="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Mode Tabs */}
          <div className="mt-3 flex gap-1.5 border-t border-[#ecebea] pt-2.5">
            <button
              type="button"
              onClick={() => {
                setMode("create");
                setError("");
              }}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                mode === "create"
                  ? "bg-[#0176d3] text-white"
                  : "border border-[#dddbda] bg-white text-[#514f4d] hover:bg-[#f3f3f3]"
              }`}
            >
              Create New Task
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("assign");
                setError("");
              }}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                mode === "assign"
                  ? "bg-[#0176d3] text-white"
                  : "border border-[#dddbda] bg-white text-[#514f4d] hover:bg-[#f3f3f3]"
              }`}
            >
              Assign Existing Task {dayTasks?.length ? `(${dayTasks.length} on day)` : ""}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="max-h-[70vh] space-y-4 overflow-y-auto px-5 py-4">
          {error ? (
            <div className="rounded-[4px] border border-[#f5c2c7] bg-[#fff5f5] px-3 py-2 text-[12px] font-medium text-[#ba0517]">
              {error}
            </div>
          ) : null}

          {mode === "create" ? (
            <>
              {/* AI Assist Strip */}
              <div className="rounded-[6px] border border-[#d8e6f8] bg-[#f4f8ff] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#032d60]">
                    <Sparkles className="h-3.5 w-3.5 text-[#0176d3]" />
                    Optional AI Task Brief Generator
                  </div>
                  <span className="text-[11px] text-[#5e6c84]">
                    Generates title & deliverables from Campaign / Milestone
                  </span>
                </div>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={aiFocus}
                    onChange={(e) => setAiFocus(e.target.value)}
                    placeholder="Optional topic focus (e.g., LinkedIn post on Q4 ROI case study)..."
                    className="flex-1 rounded-[4px] border border-[#dddbda] bg-white px-3 py-1.5 text-[13px] text-[#181818] focus:border-[#0176d3] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAiSuggest}
                    disabled={generatingAi || Boolean(savingMode)}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[4px] border border-[#0176d3] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#0176d3] transition hover:bg-[#eef4ff] disabled:opacity-60"
                  >
                    {generatingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    {generatingAi ? "Generating..." : "AI Suggest Task"}
                  </button>
                </div>
              </div>

              {/* Lookups Row */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#514f4d]">
                    Campaign (Optional)
                  </label>
                  <select
                    value={campaignId}
                    onChange={(e) => handleCampaignChange(e.target.value)}
                    disabled={loadingLookups}
                    className="w-full rounded-[4px] border border-[#dddbda] bg-white px-3 py-2 text-[13px] text-[#181818] focus:border-[#0176d3] focus:outline-none"
                  >
                    <option value="">-- Direct Task / No Campaign --</option>
                    {campaigns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.campaign_no ? `${c.campaign_no} · ` : ""}
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#514f4d]">
                    Milestone (Optional)
                  </label>
                  <select
                    value={milestoneId}
                    onChange={(e) => handleMilestoneChange(e.target.value)}
                    disabled={loadingLookups}
                    className="w-full rounded-[4px] border border-[#dddbda] bg-white px-3 py-2 text-[13px] text-[#181818] focus:border-[#0176d3] focus:outline-none"
                  >
                    <option value="">-- No Milestone --</option>
                    {filteredMilestones.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.auto_number ? `${m.auto_number} · ` : ""}
                        {m.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#514f4d]">
                  Task Title <span className="text-[#ba0517]">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={`e.g., ${taskType} for ${displayDay}`}
                  className="w-full rounded-[4px] border border-[#dddbda] bg-white px-3 py-2 text-[13px] text-[#181818] focus:border-[#0176d3] focus:outline-none"
                />
              </div>

              {/* Description */}
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#514f4d]">
                  Description & Post Angle
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Outline key talking points, CTA, target audience, or creative notes..."
                  className="w-full rounded-[4px] border border-[#dddbda] bg-white px-3 py-2 text-[13px] text-[#181818] focus:border-[#0176d3] focus:outline-none"
                />
              </div>

              {/* Assignment & Metadata */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="sm:col-span-2 lg:col-span-2">
                  <label className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#514f4d]">
                    <UserCheck className="h-3.5 w-3.5 text-[#0176d3]" />
                    Assign To
                  </label>
                  {isAdmin ? (
                    <select
                      value={assigneeId}
                      onChange={(e) => setAssigneeId(e.target.value)}
                      disabled={loadingLookups}
                      className="w-full rounded-[4px] border border-[#dddbda] bg-white px-3 py-2 text-[13px] text-[#181818] focus:border-[#0176d3] focus:outline-none"
                    >
                      <option value="">Unassigned</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name || u.email} {u.is_admin ? "(Admin)" : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="flex h-[38px] items-center rounded-[4px] border border-[#dddbda] bg-[#f8f9fb] px-3 text-[13px] text-[#3e3e3c]">
                      {sessionUser?.name || "Current User"} (Self)
                    </div>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#514f4d]">
                    Task Type
                  </label>
                  <select
                    value={taskType}
                    onChange={(e) => setTaskType(e.target.value)}
                    className="w-full rounded-[4px] border border-[#dddbda] bg-white px-3 py-2 text-[13px] text-[#181818] focus:border-[#0176d3] focus:outline-none"
                  >
                    {TASK_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#514f4d]">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full rounded-[4px] border border-[#dddbda] bg-white px-3 py-2 text-[13px] text-[#181818] focus:border-[#0176d3] focus:outline-none"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#514f4d]">
                    Target Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-[4px] border border-[#dddbda] bg-white px-3 py-2 text-[13px] text-[#181818] focus:border-[#0176d3] focus:outline-none"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <p className="text-[11px] leading-relaxed text-[#706e6b]">
                    Links directly to <span className="font-semibold text-[#181818]">{displayDay}</span> in Social Media Post{milestoneId ? " & selected Milestone" : ""}.
                  </p>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-3.5">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#514f4d]">
                  <ClipboardList className="h-3.5 w-3.5 text-[#0176d3]" />
                  Search & Select Existing Task <span className="text-[#ba0517]">*</span>
                </label>
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#706e6b]" />
                  <input
                    type="text"
                    value={taskSearch}
                    onChange={(e) => setTaskSearch(e.target.value)}
                    placeholder="Filter tasks by TSK number, title, or current assignee..."
                    className="w-full rounded-[4px] border border-[#dddbda] bg-white py-1.5 pl-8 pr-3 text-[12px] text-[#181818] focus:border-[#0176d3] focus:outline-none"
                  />
                </div>

                <select
                  value={selectedExistingTaskId}
                  onChange={(e) => handleExistingTaskSelect(e.target.value)}
                  disabled={loadingLookups}
                  className="w-full rounded-[4px] border border-[#dddbda] bg-white px-3 py-2 text-[13px] text-[#181818] focus:border-[#0176d3] focus:outline-none"
                >
                  <option value="">-- Select a Task --</option>
                  {mergedTaskOptions.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t._onDay ? "★ On This Day · " : ""}
                      {t.auto_number ? `${t.auto_number} · ` : ""}
                      {t.title} ({t.assignee_name || "Unassigned"})
                    </option>
                  ))}
                </select>
              </div>

              {selectedExistingTask ? (
                <div className="rounded-[6px] border border-[#e2e8f0] bg-[#f8fafc] p-3 text-[12px]">
                  <p className="font-bold text-[#032d60]">
                    {selectedExistingTask.auto_number} · {selectedExistingTask.title}
                  </p>
                  <p className="mt-0.5 text-[#514f4d]">
                    Current Assignee: <span className="font-semibold">{selectedExistingTask.assignee_name || "Unassigned"}</span>
                    {" · "}
                    Current Due Date:{" "}
                    <span className="font-semibold">
                      {selectedExistingTask.due_date ? formatDateOnlyIST(selectedExistingTask.due_date) : "None"}
                    </span>
                  </p>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#514f4d]">
                    <UserCheck className="h-3.5 w-3.5 text-[#0176d3]" />
                    Assign To User
                  </label>
                  {isAdmin ? (
                    <select
                      value={assignUserId}
                      onChange={(e) => setAssignUserId(e.target.value)}
                      disabled={loadingLookups}
                      className="w-full rounded-[4px] border border-[#dddbda] bg-white px-3 py-2 text-[13px] text-[#181818] focus:border-[#0176d3] focus:outline-none"
                    >
                      <option value="">Unassigned</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name || u.email} {u.is_admin ? "(Admin)" : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="flex h-[38px] items-center rounded-[4px] border border-[#dddbda] bg-[#f8f9fb] px-3 text-[13px] text-[#3e3e3c]">
                      {sessionUser?.name || "Current User"} (Self)
                    </div>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#514f4d]">
                    Schedule / Target Due Date
                  </label>
                  <input
                    type="date"
                    value={assignDueDate}
                    onChange={(e) => setAssignDueDate(e.target.value)}
                    className="w-full rounded-[4px] border border-[#dddbda] bg-white px-3 py-2 text-[13px] text-[#181818] focus:border-[#0176d3] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#dddbda] bg-[#f8f9fb] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(savingMode)}
            className="rounded-[4px] border border-[#dddbda] bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#3e3e3c] hover:bg-[#f3f3f3] disabled:opacity-50"
          >
            Cancel
          </button>

          {mode === "create" ? (
            <>
              <button
                type="button"
                onClick={() => handleCreateSubmit(false)}
                disabled={Boolean(savingMode)}
                className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#0176d3] bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#0176d3] hover:bg-[#eef4ff] disabled:opacity-50"
              >
                {savingMode === "save" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Create Task
              </button>
              <button
                type="button"
                onClick={() => handleCreateSubmit(true)}
                disabled={Boolean(savingMode)}
                className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#0176d3] px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-[#014486] disabled:opacity-50"
              >
                {savingMode === "studio" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Create & Open Post Studio →
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleAssignSubmit(false)}
                disabled={Boolean(savingMode)}
                className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#0176d3] bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#0176d3] hover:bg-[#eef4ff] disabled:opacity-50"
              >
                {savingMode === "save" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Assign Task
              </button>
              <button
                type="button"
                onClick={() => handleAssignSubmit(true)}
                disabled={Boolean(savingMode)}
                className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#0176d3] px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-[#014486] disabled:opacity-50"
              >
                {savingMode === "studio" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Assign & Open Post Studio →
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
