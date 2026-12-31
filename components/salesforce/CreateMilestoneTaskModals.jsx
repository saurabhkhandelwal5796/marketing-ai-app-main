"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Flag,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Square,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import ThinkingDisplay from "../ThinkingDisplay";

const TASK_TYPES = [
  "Generic Task",
  "LinkedIn Post",
  "Instagram Post",
  "Social Media Post",
  "Blog Post",
  "Marketing Video",
  "Cold Email Campaign",
  "Company Research",
  "Email Newsletter",
  "Campaign Analysis",
  "Sales Coordination",
];

const PRIORITIES = ["Low", "Medium", "High", "Urgent"];

function uid(prefix = "id") {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

function todayYmd() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function offsetYmd(daysAhead) {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function normalizeTaskType(raw) {
  const val = String(raw || "").trim();
  const found = TASK_TYPES.find((t) => t.toLowerCase() === val.toLowerCase());
  return found || "Generic Task";
}

function normalizePriority(raw) {
  const val = String(raw || "").trim();
  const found = PRIORITIES.find((p) => p.toLowerCase() === val.toLowerCase());
  return found || "Medium";
}

function makeBlankMilestone(defaultAssignee = "", defaultCampaignId = "") {
  return {
    id: uid("ms"),
    title: "",
    startDate: "",
    endDate: "",
    assigneeId: defaultAssignee,
    status: "Not Started",
    description: "",
    campaignId: defaultCampaignId || "",
    tasks: [],
  };
}

function makeBlankTask(defaultMilestoneId = "", defaultCampaignId = "") {
  return {
    id: uid("tsk"),
    title: "",
    campaignId: defaultCampaignId || "",
    milestoneId: defaultMilestoneId || "",
    taskType: "Generic Task",
    priority: "Medium",
    status: defaultMilestoneId ? "Not Started" : "To Do",
    assigneeId: "",
    dueDate: "",
    dueReason: "",
    description: "",
    channelTagsInput: "",
  };
}

/**
 * Unified Salesforce Lightning modal for creating & correcting Milestones + Related Tasks
 * both manually and conversationally with AI. (Always uses the multi-milestone UI without mode switching.)
 */
export function CreateMilestoneModal(props) {
  if (!props.open) return null;
  const fixedCamp = props.campaignId && props.campaignId !== "general" ? props.campaignId : "";
  return <CreateMilestoneModalInner key={fixedCamp || "general"} {...props} />;
}

function CreateMilestoneModalInner({
  open,
  onClose,
  campaignId = null,
  campaignName = "",
  company = "",
  website = "",
  campaignDescription = "",
  campaigns: providedCampaigns = [],
  users: providedUsers = null,
  onOpenFullAiPlan = null,
  onCreated,
}) {
  const fixedCampaignId = campaignId && campaignId !== "general" ? campaignId : "";

  const [fetchedUsers, setFetchedUsers] = useState([]);
  const [fetchedCampaigns, setFetchedCampaigns] = useState([]);
  const users = Array.isArray(providedUsers) && providedUsers.length > 0 ? providedUsers : fetchedUsers;
  const effectiveCampaigns = (() => {
    const base =
      Array.isArray(providedCampaigns) && providedCampaigns.length > 0
        ? providedCampaigns
        : fetchedCampaigns;
    if (fixedCampaignId && !base.some((c) => c.id === fixedCampaignId)) {
      return [{ id: fixedCampaignId, name: campaignName || "Current Campaign", company }, ...base];
    }
    return base;
  })();

  const [selectedCampaignId, setSelectedCampaignId] = useState(fixedCampaignId);

  // Unified multi-milestone state (starts with 1 clean expanded milestone card)
  const [initialSeed] = useState(() => makeBlankMilestone("", fixedCampaignId));
  const [milestonesList, setMilestonesList] = useState(() => [initialSeed]);
  const [expandedMsIds, setExpandedMsIds] = useState(() => new Set([initialSeed.id]));
  const [taskDraftsByMs, setTaskDraftsByMs] = useState({});

  // Conversational AI Copilot state
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiChatMessages, setAiChatMessages] = useState([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNotice, setAiNotice] = useState("");
  const aiAbortRef = useRef(null);
  const aiChatScrollRef = useRef(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || (Array.isArray(providedUsers) && providedUsers.length > 0)) return;
    let active = true;
    fetch("/api/users?pageSize=100")
      .then((r) => r.json())
      .then((d) => {
        if (active && Array.isArray(d?.users)) setFetchedUsers(d.users);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, providedUsers]);

  useEffect(() => {
    if (!open || (Array.isArray(providedCampaigns) && providedCampaigns.length > 0)) return;
    let active = true;
    fetch("/api/campaigns?all=true")
      .then((r) => r.json())
      .then((d) => {
        if (active && Array.isArray(d?.campaigns)) setFetchedCampaigns(d.campaigns);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, providedCampaigns]);

  if (!open) return null;

  const effectiveCampaignObj = selectedCampaignId
    ? effectiveCampaigns.find((c) => c.id === selectedCampaignId) || null
    : null;
  const activeCampaignId = selectedCampaignId || null;
  const activeCampaignName = effectiveCampaignObj?.name || (selectedCampaignId === fixedCampaignId ? campaignName : "");
  const activeCompany = effectiveCampaignObj?.company || (selectedCampaignId === fixedCampaignId ? company : "");
  const activeDescription =
    effectiveCampaignObj?.description || (selectedCampaignId === fixedCampaignId ? campaignDescription : "");

  const resetForm = () => {
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    const fresh = makeBlankMilestone();
    setSelectedCampaignId(fixedCampaignId);
    setMilestonesList([fresh]);
    setExpandedMsIds(new Set([fresh.id]));
    setTaskDraftsByMs({});
    setAiLoading(false);
    setAiPrompt("");
    setAiChatMessages([]);
    setAiNotice("");
    setError("");
  };

  const handleClose = () => {
    if (saving) return;
    resetForm();
    onClose?.();
  };

  const scrollChatBottom = () => {
    setTimeout(() => {
      if (aiChatScrollRef.current) {
        aiChatScrollRef.current.scrollTop = aiChatScrollRef.current.scrollHeight;
      }
    }, 30);
  };

  const applyMilestonesFromAi = (rawList) => {
    const mapped = (Array.isArray(rawList) ? rawList : []).map((m, idx) => {
      const existing = milestonesList[idx];
      const msId = existing?.id || uid(`ms-${idx}`);
      const mEnd = m?.end_date ? String(m.end_date) : existing?.endDate || "";
      const mAssignee = existing?.assigneeId || "";
      const aiTasks = Array.isArray(m?.tasks) ? m.tasks : [];
      return {
        id: msId,
        title: String(m?.title || existing?.title || `Milestone ${idx + 1}`),
        startDate: m?.start_date ? String(m.start_date) : existing?.startDate || "",
        endDate: mEnd,
        assigneeId: mAssignee,
        status: existing?.status || "Not Started",
        description: String(m?.description || existing?.description || ""),
        campaignId: existing?.campaignId || activeCampaignId || "",
        tasks: aiTasks.map((t, tIdx) => ({
          id: uid(`tsk-${idx}-${tIdx}`),
          title: String(t?.title || `Task ${tIdx + 1}`),
          description: String(t?.description || ""),
          task_type: normalizeTaskType(t?.taskType || t?.task_type),
          priority: normalizePriority(t?.priority),
          assignee_id: mAssignee,
          due_date: mEnd,
        })),
      };
    });
    if (!mapped.length) return;

    const totalTasks = mapped.reduce((acc, m) => acc + m.tasks.length, 0);
    setMilestonesList(mapped);
    setExpandedMsIds((prev) => {
      const next = new Set(prev);
      next.add(mapped[0].id);
      return next;
    });
    setAiNotice(
      `Updated ${mapped.length} milestone${mapped.length === 1 ? "" : "s"} & ${totalTasks} related task${
        totalTasks === 1 ? "" : "s"
      }. Make manual edits below or keep chatting with AI.`
    );
  };

  const sendMilestoneChat = async (overrideMessage = null, { forceGenerate = false } = {}) => {
    if (aiAbortRef.current) {
      aiAbortRef.current.abort();
      aiAbortRef.current = null;
      setAiLoading(false);
      return;
    }

    const msgText = String(overrideMessage !== null ? overrideMessage : aiPrompt).trim();
    if (!msgText && !forceGenerate) return;

    const priorHistory = aiChatMessages;
    if (msgText) {
      setAiChatMessages((prev) => [...prev, { role: "user", content: msgText }]);
      if (overrideMessage === null) setAiPrompt("");
      scrollChatBottom();
    }

    setAiLoading(true);
    setError("");
    const controller = new AbortController();
    aiAbortRef.current = controller;

    try {
      const currentDraftList = milestonesList.map((m) => ({
        title: m.title,
        start_date: m.startDate,
        end_date: m.endDate,
        description: m.description,
        tasks: (m.tasks || []).map((t) => ({
          title: t.title,
          description: t.description || "",
          taskType: t.task_type,
          priority: t.priority,
        })),
      }));

      const nextHistory = msgText ? [...priorHistory, { role: "user", content: msgText }] : priorHistory;
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          step: "milestone_chat",
          company: activeCompany || "",
          campaign: activeCampaignName || "",
          website: website || "",
          description: activeDescription || "",
          userMessage: msgText,
          forceGenerate,
          preferMultiple: milestonesList.length > 1,
          chatHistory: nextHistory,
          currentDraft: currentDraftList,
          today: todayYmd(),
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to talk with AI.");

      if (data.reply) {
        setAiChatMessages((prev) => [...prev, { role: "assistant", content: String(data.reply) }]);
        scrollChatBottom();
      }
      if ((data.updateForm || forceGenerate) && Array.isArray(data.milestones) && data.milestones.length > 0) {
        applyMilestonesFromAi(data.milestones);
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
      setError(err?.message || "Failed to chat with AI.");
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
        setAiLoading(false);
      }
    }
  };

  const updateMilestone = (msId, patch) => {
    setMilestonesList((prev) => prev.map((m) => (m.id === msId ? { ...m, ...patch } : m)));
  };

  const updateTask = (msId, taskId, patch) => {
    setMilestonesList((prev) =>
      prev.map((m) =>
        m.id === msId
          ? { ...m, tasks: (m.tasks || []).map((t) => (t.id === taskId ? { ...t, ...patch } : t)) }
          : m
      )
    );
  };

  const addTaskToMilestone = (msId) => {
    const draft = taskDraftsByMs[msId] || {};
    const clean = String(draft.title || "").trim();
    if (!clean) return;
    setMilestonesList((prev) =>
      prev.map((m) =>
        m.id === msId
          ? {
              ...m,
              tasks: [
                ...(m.tasks || []),
                {
                  id: uid("tsk"),
                  title: clean,
                  description: String(draft.description || "").trim(),
                  task_type: draft.task_type || "Generic Task",
                  priority: draft.priority || "Medium",
                  assignee_id: m.assigneeId || "",
                  due_date: m.endDate || "",
                },
              ],
            }
          : m
      )
    );
    setTaskDraftsByMs((prev) => ({
      ...prev,
      [msId]: {
        title: "",
        description: "",
        task_type: draft.task_type || "Generic Task",
        priority: draft.priority || "Medium",
      },
    }));
  };

  const removeTaskFromMilestone = (msId, taskId) => {
    setMilestonesList((prev) =>
      prev.map((m) =>
        m.id === msId ? { ...m, tasks: (m.tasks || []).filter((t) => t.id !== taskId) } : m
      )
    );
  };

  const addBlankMilestone = () => {
    const nextMs = makeBlankMilestone("", activeCampaignId || "");
    setMilestonesList((prev) => [...prev, nextMs]);
    setExpandedMsIds((prev) => {
      const next = new Set(prev);
      next.add(nextMs.id);
      return next;
    });
  };

  const hasAnyTitle = milestonesList.some((m) => String(m.title || "").trim().length > 0);
  const totalTasksCount = milestonesList.reduce((acc, m) => acc + (m.tasks?.length || 0), 0);
  const canSubmit =
    milestonesList.length > 0 && milestonesList.every((m) => String(m.title || "").trim().length > 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    for (let i = 0; i < milestonesList.length; i += 1) {
      const m = milestonesList[i];
      if (!String(m.title || "").trim()) {
        setError(`Milestone #${i + 1} requires a title.`);
        return;
      }
      if (m.startDate && m.endDate && m.endDate < m.startDate) {
        setError(`Milestone #${i + 1} due date cannot be earlier than start date.`);
        return;
      }
      for (let j = 0; j < (m.tasks || []).length; j += 1) {
        if (!String(m.tasks[j]?.title || "").trim()) {
          setError(`Milestone #${i + 1}, Task #${j + 1} requires a title.`);
          return;
        }
      }
    }

    setSaving(true);
    setError("");
    try {
      const createdMilestones = [];
      for (const m of milestonesList) {
        const res = await fetch("/api/milestones", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: String(m.title || "").trim(),
            description: String(m.description || "").trim(),
            start_date: m.startDate || null,
            end_date: m.endDate || null,
            assignee_id: m.assigneeId || null,
            status: m.status || "Not Started",
            campaign_id: activeCampaignId || null,
          }),
        });
        const data = await res.json();
        if (!res.ok || data?.error) throw new Error(data?.error || "Failed to create milestone.");

        const newMilestoneId = data?.milestone?.id;
        createdMilestones.push(data.milestone);

        if (newMilestoneId && Array.isArray(m.tasks) && m.tasks.length > 0) {
          for (const task of m.tasks) {
            const tRes = await fetch(`/api/milestones/${encodeURIComponent(newMilestoneId)}/tasks`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                title: String(task.title || "").trim(),
                description: String(task.description || "").trim(),
                task_type: task.task_type || "Generic Task",
                priority: task.priority || "Medium",
                assignee_id: task.assignee_id || m.assigneeId || null,
                due_date: task.due_date || m.endDate || null,
                status: "Not Started",
              }),
            });
            const tData = await tRes.json().catch(() => ({}));
            if (!tRes.ok || tData?.error) {
              throw new Error(tData?.error || `Milestone created, but failed adding task "${task.title}".`);
            }
          }
        }
      }

      resetForm();
      await onCreated?.(createdMilestones[0] || null, totalTasksCount, createdMilestones);
      onClose?.();
    } catch (err) {
      setError(err?.message || "Failed to create milestone(s).");
    } finally {
      setSaving(false);
    }
  };

  const borderAccents = ["border-l-[#0176d3]", "border-l-[#6366f1]", "border-l-[#0284c7]", "border-l-[#0d9488]"];

  const quickChips = hasAnyTitle
    ? [
        "Add 2 more actionable tasks to each milestone",
        "Extend timelines by 1 week",
        "Sharpen titles & descriptions for clarity",
      ]
    : [
        "Suggest 1 milestone with tasks",
        "Create 3 sequential milestones with tasks",
        "Plan 2 LinkedIn & cold email sprint milestones",
      ];

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/45 p-3 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-milestone-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xl">
        {/* Salesforce Modal Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#dddbda] bg-[#fafaf9] px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#0176d3] text-white">
              <Flag size={15} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="create-milestone-modal-title" className="text-sm font-bold text-[#032d60]">
                  New Milestones ({milestonesList.length})
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#eef4ff] px-2 py-0.5 text-[10px] font-bold text-[#0176d3]">
                  <Sparkles size={10} />
                  AI &amp; Manual Editor
                </span>
              </div>
              {activeCampaignName ? (
                <p className="truncate text-[11px] text-[#706e6b]">
                  {activeCompany ? `${activeCompany} • ` : ""}Campaign: {activeCampaignName}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {onOpenFullAiPlan ? (
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onOpenFullAiPlan();
                }}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-[#0176d3]/40 bg-[#eef4ff] px-2.5 text-[11px] font-semibold text-[#0176d3] transition hover:bg-[#dcebff]"
                title="Open full Campaign Strategy Milestone Planner"
              >
                <Wand2 size={11} />
                Full Strategy Plan
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleClose}
              disabled={saving}
              className="rounded p-1 text-[#706e6b] hover:bg-[#e5e5e5] hover:text-[#181818]"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {/* Conversational AI Milestone & Task Copilot */}
            <div className="rounded-lg border border-[#0176d3]/35 bg-gradient-to-br from-[#eef4ff] via-[#f7faff] to-[#fafaf9] p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <MessageSquare size={13} className="text-[#0176d3]" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#032d60]">
                    Talk with AI Copilot
                  </span>
                  <span className="text-[11px] text-[#706e6b]">
                    — create or correct milestones &amp; related tasks by chatting
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => sendMilestoneChat(null, { forceGenerate: true })}
                  disabled={saving || aiLoading}
                  className="inline-flex h-7 items-center gap-1 rounded-full bg-[#0176d3] px-3 text-[11px] font-semibold text-white transition hover:bg-[#014486] disabled:opacity-50"
                >
                  <Sparkles size={11} />
                  {hasAnyTitle ? "Apply AI Corrections" : "Generate with AI"}
                </button>
              </div>

              <div
                ref={aiChatScrollRef}
                className="mb-2 max-h-36 space-y-1.5 overflow-y-auto rounded-md border border-[#dddbda] bg-white p-2.5"
              >
                {aiChatMessages.length === 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs text-[#444444]">
                      Describe the milestone(s) and related tasks you want{activeCampaignName ? ` for "${activeCampaignName}"` : ""}, or ask AI to update what you already entered below:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {quickChips.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          disabled={aiLoading || saving}
                          onClick={() => sendMilestoneChat(chip)}
                          className="rounded-full border border-[#0176d3]/30 bg-[#eef4ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#0176d3] transition hover:bg-[#dcebff]"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {aiChatMessages.map((msg, idx) => (
                      <div key={idx} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`max-w-[85%] rounded-lg px-2.5 py-1.5 text-xs leading-relaxed ${
                            msg.role === "user"
                              ? "bg-[#0176d3] text-white"
                              : "border border-[#dddbda] bg-[#fafaf9] text-[#181818]"
                          }`}
                        >
                          {msg.content}
                        </div>
                      </div>
                    ))}
                    {hasAnyTitle && !aiLoading ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {quickChips.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            disabled={aiLoading || saving}
                            onClick={() => sendMilestoneChat(chip)}
                            className="rounded-full border border-[#dddbda] bg-[#fafaf9] px-2 py-0.5 text-[10px] font-semibold text-[#0176d3] hover:bg-[#eef4ff]"
                          >
                            + {chip}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-[#c9c9c9] bg-white px-2.5 py-1">
                  <Wand2 size={14} className="shrink-0 text-[#0176d3]" />
                  <input
                    type="text"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        sendMilestoneChat();
                      }
                    }}
                    placeholder="Ask AI to create or correct (e.g., 'Create 3 phases' or 'Change milestone 1 task 2 to LinkedIn Post')..."
                    disabled={aiLoading || saving}
                    className="h-6 w-full border-0 bg-transparent text-xs text-[#181818] outline-none placeholder:text-[#706e6b]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => sendMilestoneChat()}
                  disabled={saving || (!aiLoading && !aiPrompt.trim())}
                  className={`inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white transition disabled:opacity-50 ${
                    aiLoading ? "bg-[#181818] hover:bg-[#333333]" : "bg-[#032d60] hover:bg-[#0176d3]"
                  }`}
                >
                  {aiLoading ? (
                    <>
                      <Square size={11} className="fill-current" />
                      Stop AI
                    </>
                  ) : (
                    <>
                      <Send size={12} />
                      Chat with AI
                    </>
                  )}
                </button>
              </div>

              {aiLoading ? (
                <div className="mt-2 rounded-md border border-[#dddbda] bg-white px-3 py-2">
                  <ThinkingDisplay preset="milestone_generate" className="text-xs" />
                </div>
              ) : aiNotice ? (
                <p className="mt-1.5 text-[11px] font-semibold text-[#2e844a]">✓ {aiNotice}</p>
              ) : null}
            </div>

            {/* Always-visible Campaign Lookup */}
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-[#dddbda] bg-[#fafaf9] px-3 py-2">
              <label className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                Campaign
              </label>
              <select
                value={selectedCampaignId}
                onChange={(e) => setSelectedCampaignId(e.target.value)}
                className="h-7 min-w-[220px] flex-1 rounded border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
              >
                <option value="">None (No Campaign Linked)</option>
                {effectiveCampaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.campaign_no || c.auto_number ? `${c.campaign_no || c.auto_number} · ` : ""}
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {error ? (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#ba0517]">
                {error}
              </div>
            ) : null}

            {/* Unified Multi-Milestone & Related Tasks Editor */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">
                    Milestones &amp; Related Tasks ({milestonesList.length} Milestone{milestonesList.length === 1 ? "" : "s"} • {totalTasksCount} Task{totalTasksCount === 1 ? "" : "s"})
                  </h3>
                  <p className="text-[11px] text-[#706e6b]">
                    Edit any milestone or related task field manually below, or ask AI above to make corrections.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {milestonesList.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (expandedMsIds.size === milestonesList.length) {
                          setExpandedMsIds(new Set());
                        } else {
                          setExpandedMsIds(new Set(milestonesList.map((m) => m.id)));
                        }
                      }}
                      className="rounded-full border border-[#dddbda] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#444444] hover:bg-[#f3f3f3]"
                    >
                      {expandedMsIds.size === milestonesList.length ? "Collapse All" : "Expand All"}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={addBlankMilestone}
                    className="inline-flex h-7 items-center gap-1 rounded-full border border-[#0176d3] bg-[#eef4ff] px-3 text-[11px] font-semibold text-[#0176d3] transition hover:bg-[#dcebff]"
                  >
                    <Plus size={12} />
                    Add Milestone
                  </button>
                </div>
              </div>

              {milestonesList.map((m, idx) => {
                const isExpanded = expandedMsIds.has(m.id);
                const draftT = taskDraftsByMs[m.id] || {
                  title: "",
                  task_type: "Generic Task",
                  priority: "Medium",
                };
                return (
                  <div
                    key={m.id}
                    className={`overflow-hidden rounded-lg border border-[#dddbda] border-l-4 ${
                      borderAccents[idx % borderAccents.length]
                    } bg-white shadow-2xs`}
                  >
                    {/* Card Header — inline editable Milestone Title + quick controls */}
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#fafaf9] px-3 py-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="inline-flex h-5 min-w-[26px] items-center justify-center rounded bg-[#eef4ff] px-1.5 font-mono text-[11px] font-bold text-[#0176d3]">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <input
                          type="text"
                          value={m.title}
                          onChange={(e) => updateMilestone(m.id, { title: e.target.value })}
                          placeholder={`Milestone ${idx + 1} title *`}
                          className="h-7 min-w-0 flex-1 rounded border border-[#c9c9c9] bg-white px-2.5 text-xs font-semibold text-[#181818] outline-none focus:border-[#0176d3]"
                        />
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="rounded-full border border-[#dddbda] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0176d3]">
                          {m.tasks?.length || 0} task{(m.tasks?.length || 0) === 1 ? "" : "s"}
                        </span>
                        <select
                          value={m.assigneeId || ""}
                          onChange={(e) => updateMilestone(m.id, { assigneeId: e.target.value })}
                          className="h-7 w-32 rounded border border-[#c9c9c9] bg-white px-1.5 text-[11px] text-[#181818] outline-none focus:border-[#0176d3]"
                          title="Milestone Assignee"
                        >
                          <option value="">Assignee</option>
                          {users.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name}
                            </option>
                          ))}
                        </select>
                        {milestonesList.length > 1 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setMilestonesList((prev) => prev.filter((item) => item.id !== m.id))
                            }
                            className="rounded p-1 text-[#706e6b] hover:bg-red-50 hover:text-[#ba0517]"
                            title="Remove milestone"
                          >
                            <Trash2 size={13} />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedMsIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(m.id)) next.delete(m.id);
                              else next.add(m.id);
                              return next;
                            })
                          }
                          className="rounded border border-[#dddbda] bg-white p-1 text-[#706e6b] hover:bg-[#f3f2f2] hover:text-[#181818]"
                          title={isExpanded ? "Collapse details & tasks" : "Expand details & tasks"}
                        >
                          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>
                      </div>
                    </div>

                    {/* Expanded Milestone Body + Related Tasks */}
                    {isExpanded ? (
                      <div className="space-y-3 border-t border-[#e5e5e5] p-3">
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                              Start Date
                            </label>
                            <input
                              type="date"
                              value={m.startDate}
                              onChange={(e) => updateMilestone(m.id, { startDate: e.target.value })}
                              className="mt-1 h-7 w-full rounded border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <div className="flex items-center justify-between">
                              <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                                Due Date
                              </label>
                              <div className="flex gap-1">
                                {[7, 14, 30].map((d) => (
                                  <button
                                    key={d}
                                    type="button"
                                    onClick={() => updateMilestone(m.id, { endDate: offsetYmd(d) })}
                                    className="rounded border border-[#dddbda] bg-[#fafaf9] px-1.5 py-0.5 text-[10px] font-semibold text-[#0176d3] hover:bg-[#eef4ff]"
                                  >
                                    +{d}d
                                  </button>
                                ))}
                              </div>
                            </div>
                            <input
                              type="date"
                              value={m.endDate}
                              onChange={(e) => updateMilestone(m.id, { endDate: e.target.value })}
                              className="mt-1 h-7 w-full rounded border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                              Status
                            </label>
                            <select
                              value={m.status || "Not Started"}
                              onChange={(e) => updateMilestone(m.id, { status: e.target.value })}
                              className="mt-1 h-7 w-full rounded border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                            >
                              <option value="Not Started">Not Started</option>
                              <option value="In Progress">In Progress</option>
                              <option value="Completed">Completed</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                            Description
                          </label>
                          <textarea
                            value={m.description}
                            onChange={(e) => updateMilestone(m.id, { description: e.target.value })}
                            rows={2}
                            placeholder="Key deliverables and success criteria..."
                            className="mt-1 w-full rounded border border-[#c9c9c9] bg-white px-2.5 py-1.5 text-xs leading-relaxed text-[#181818] outline-none focus:border-[#0176d3]"
                          />
                        </div>

                        {/* Related Tasks Sub-Panel inside this Milestone */}
                        <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-2.5 space-y-2">
                          <div className="flex items-center justify-between">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#032d60]">
                              Related Tasks ({m.tasks?.length || 0})
                            </p>
                            <span className="text-[10px] text-[#706e6b]">
                              Edit title, type, priority, assignee, or due date inline
                            </span>
                          </div>

                          {Array.isArray(m.tasks) && m.tasks.length > 0 ? (
                            <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
                              {m.tasks.map((t, tIdx) => (
                                <div
                                  key={t.id}
                                  className="rounded border border-[#dddbda] bg-white p-2 space-y-1.5"
                                >
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-mono text-[10px] font-bold text-[#706e6b]">
                                      #{tIdx + 1}
                                    </span>
                                    <input
                                      type="text"
                                      value={t.title}
                                      onChange={(e) =>
                                        updateTask(m.id, t.id, { title: e.target.value })
                                      }
                                      placeholder={`Task #${tIdx + 1} title *`}
                                      className="h-7 min-w-0 flex-1 rounded border border-[#c9c9c9] bg-white px-2 text-xs font-medium text-[#181818] outline-none focus:border-[#0176d3]"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => removeTaskFromMilestone(m.id, t.id)}
                                      className="rounded p-1 text-[#706e6b] hover:bg-red-50 hover:text-[#ba0517]"
                                      title="Remove task"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                                    <select
                                      value={t.task_type}
                                      onChange={(e) =>
                                        updateTask(m.id, t.id, { task_type: e.target.value })
                                      }
                                      className="h-6 rounded border border-[#dddbda] bg-[#eef4ff] px-1.5 text-[10px] font-semibold text-[#0176d3] outline-none"
                                      title="Task Type"
                                    >
                                      {TASK_TYPES.map((tt) => (
                                        <option key={tt} value={tt}>
                                          {tt}
                                        </option>
                                      ))}
                                    </select>
                                    <select
                                      value={t.priority}
                                      onChange={(e) =>
                                        updateTask(m.id, t.id, { priority: e.target.value })
                                      }
                                      className="h-6 rounded border border-[#dddbda] bg-[#f3f3f3] px-1.5 text-[10px] font-semibold text-[#444444] outline-none"
                                      title="Priority"
                                    >
                                      {PRIORITIES.map((p) => (
                                        <option key={p} value={p}>
                                          {p}
                                        </option>
                                      ))}
                                    </select>
                                    <select
                                      value={t.assignee_id || ""}
                                      onChange={(e) =>
                                        updateTask(m.id, t.id, { assignee_id: e.target.value })
                                      }
                                      className="h-6 rounded border border-[#dddbda] bg-white px-1.5 text-[10px] text-[#444444] outline-none"
                                      title="Task Assignee (defaults to milestone assignee)"
                                    >
                                      <option value="">Assignee (Inherit)</option>
                                      {users.map((u) => (
                                        <option key={u.id} value={u.id}>
                                          {u.name}
                                        </option>
                                      ))}
                                    </select>
                                    <input
                                      type="date"
                                      value={t.due_date || ""}
                                      onChange={(e) =>
                                        updateTask(m.id, t.id, { due_date: e.target.value })
                                      }
                                      className="h-6 rounded border border-[#dddbda] bg-white px-1.5 text-[10px] text-[#444444] outline-none"
                                      title="Task Due Date"
                                    />
                                  </div>
                                  <div>
                                    <textarea
                                      rows={2}
                                      value={t.description || ""}
                                      onChange={(e) =>
                                        updateTask(m.id, t.id, { description: e.target.value })
                                      }
                                      placeholder="Task description & deliverables (auto-filled by AI, editable manually)..."
                                      className="w-full rounded border border-[#dddbda] bg-[#fafaf9] px-2 py-1 text-[11px] leading-snug text-[#181818] outline-none focus:border-[#0176d3] focus:bg-white"
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : null}

                          {/* Inline Add Task Row */}
                          <div className="space-y-1.5">
                            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-12">
                              <input
                                type="text"
                                value={draftT.title || ""}
                                onChange={(e) =>
                                  setTaskDraftsByMs((prev) => ({
                                    ...prev,
                                    [m.id]: { ...draftT, title: e.target.value },
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    addTaskToMilestone(m.id);
                                  }
                                }}
                                placeholder="Add task title manually (press Enter)..."
                                className="h-7 rounded border border-[#c9c9c9] bg-white px-2 text-xs outline-none focus:border-[#0176d3] sm:col-span-5"
                              />
                              <select
                                value={draftT.task_type || "Generic Task"}
                                onChange={(e) =>
                                  setTaskDraftsByMs((prev) => ({
                                    ...prev,
                                    [m.id]: { ...draftT, task_type: e.target.value },
                                  }))
                                }
                                className="h-7 rounded border border-[#c9c9c9] bg-white px-1.5 text-[11px] outline-none sm:col-span-3"
                              >
                                {TASK_TYPES.map((tt) => (
                                  <option key={tt} value={tt}>
                                    {tt}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={draftT.priority || "Medium"}
                                onChange={(e) =>
                                  setTaskDraftsByMs((prev) => ({
                                    ...prev,
                                    [m.id]: { ...draftT, priority: e.target.value },
                                  }))
                                }
                                className="h-7 rounded border border-[#c9c9c9] bg-white px-1.5 text-[11px] outline-none sm:col-span-2"
                              >
                                {PRIORITIES.map((p) => (
                                  <option key={p} value={p}>
                                    {p}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => addTaskToMilestone(m.id)}
                                disabled={!String(draftT.title || "").trim()}
                                className="inline-flex h-7 items-center justify-center gap-1 rounded border border-[#0176d3] bg-white px-2 text-[11px] font-semibold text-[#0176d3] hover:bg-[#eef4ff] disabled:opacity-50 sm:col-span-2"
                              >
                                <Plus size={11} />
                                Add Task
                              </button>
                            </div>
                            <input
                              type="text"
                              value={draftT.description || ""}
                              onChange={(e) =>
                                setTaskDraftsByMs((prev) => ({
                                  ...prev,
                                  [m.id]: { ...draftT, description: e.target.value },
                                }))
                              }
                              placeholder="Optional description for new task..."
                              className="h-7 w-full rounded border border-[#dddbda] bg-white px-2 text-[11px] outline-none focus:border-[#0176d3]"
                            />
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#dddbda] bg-[#fafaf9] px-4 py-2.5">
            <button
              type="button"
              onClick={handleClose}
              disabled={saving}
              className="rounded-full border border-[#747474] bg-white px-4 py-1.5 text-xs font-semibold text-[#444444] hover:bg-[#f3f3f3] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || aiLoading || !canSubmit}
              className="rounded-full bg-[#0176d3] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#014486] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? "Creating..."
                : `Create ${milestonesList.length} Milestone${milestonesList.length === 1 ? "" : "s"}${
                    totalTasksCount ? ` & ${totalTasksCount} Task(s)` : ""
                  }`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * Unified Salesforce Lightning modal for creating & correcting Tasks both manually and conversationally with AI.
 * (Always uses the multi-task UI without Single/Multiple switching.)
 */
export function CreateTaskModal(props) {
  if (!props.open) return null;
  const fixedCamp = props.campaignId && props.campaignId !== "general" ? props.campaignId : "";
  return (
    <CreateTaskModalInner
      key={`${fixedCamp}-${props.defaultMilestoneId || "none"}`}
      {...props}
    />
  );
}

function CreateTaskModalInner({
  open,
  onClose,
  campaignId = null,
  campaignName = "",
  company = "",
  website = "",
  campaignDescription = "",
  campaigns: providedCampaigns = [],
  milestones: providedMilestones = [],
  defaultMilestoneId = "",
  defaultContext = "",
  users: providedUsers = null,
  onCreated,
}) {
  const [fetchedUsers, setFetchedUsers] = useState([]);
  const [fetchedCampaigns, setFetchedCampaigns] = useState([]);
  const [fetchedMilestones, setFetchedMilestones] = useState([]);
  const users = Array.isArray(providedUsers) && providedUsers.length > 0 ? providedUsers : fetchedUsers;

  const fixedCampaignId = campaignId && campaignId !== "general" ? campaignId : "";

  const campaigns = (() => {
    const base =
      Array.isArray(providedCampaigns) && providedCampaigns.length > 0
        ? providedCampaigns
        : fetchedCampaigns;
    if (fixedCampaignId && !base.some((c) => c.id === fixedCampaignId)) {
      return [{ id: fixedCampaignId, name: campaignName || "Current Campaign" }, ...base];
    }
    return base;
  })();

  const milestones = (() => {
    const base =
      Array.isArray(providedMilestones) && providedMilestones.length > 0
        ? providedMilestones
        : fetchedMilestones;
    if (defaultMilestoneId && !base.some((m) => m.id === defaultMilestoneId)) {
      return [
        { id: defaultMilestoneId, title: "Current Milestone", campaign_id: fixedCampaignId || null },
        ...base,
      ];
    }
    return base;
  })();

  // Unified multi-task state (starts cleanly with 1 expanded task card)
  const [initialTask] = useState(() => makeBlankTask(defaultMilestoneId, fixedCampaignId));
  const [tasksList, setTasksList] = useState(() => [initialTask]);
  const [dueLoadingById, setDueLoadingById] = useState({});

  // Conversational AI Copilot state
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiChatMessages, setAiChatMessages] = useState([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNotice, setAiNotice] = useState("");
  const aiAbortRef = useRef(null);
  const aiChatScrollRef = useRef(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || (Array.isArray(providedUsers) && providedUsers.length > 0)) return;
    let active = true;
    fetch("/api/users?pageSize=100")
      .then((r) => r.json())
      .then((d) => {
        if (active && Array.isArray(d?.users)) setFetchedUsers(d.users);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, providedUsers]);

  useEffect(() => {
    if (!open || (Array.isArray(providedCampaigns) && providedCampaigns.length > 0)) return;
    let active = true;
    fetch("/api/campaigns?all=true")
      .then((r) => r.json())
      .then((d) => {
        if (active && Array.isArray(d?.campaigns)) setFetchedCampaigns(d.campaigns);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, providedCampaigns]);

  useEffect(() => {
    if (!open || (Array.isArray(providedMilestones) && providedMilestones.length > 0)) return;
    let active = true;
    fetch("/api/milestones")
      .then((r) => r.json())
      .then((d) => {
        if (active && Array.isArray(d?.milestones)) setFetchedMilestones(d.milestones);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, providedMilestones]);

  if (!open) return null;

  const primaryTask = tasksList[0];
  const primaryCampaign = campaigns.find((c) => c.id === (primaryTask?.campaignId || "")) || null;
  const primaryMilestone = milestones.find((m) => m.id === (primaryTask?.milestoneId || "")) || null;

  const resetForm = () => {
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    setTasksList([makeBlankTask(defaultMilestoneId, fixedCampaignId)]);
    setDueLoadingById({});
    setAiLoading(false);
    setAiPrompt("");
    setAiChatMessages([]);
    setAiNotice("");
    setError("");
  };

  const handleClose = () => {
    if (saving) return;
    resetForm();
    onClose?.();
  };

  const scrollTaskChatBottom = () => {
    setTimeout(() => {
      if (aiChatScrollRef.current) {
        aiChatScrollRef.current.scrollTop = aiChatScrollRef.current.scrollHeight;
      }
    }, 30);
  };

  const applyTasksFromAi = (rawList) => {
    const mapped = (Array.isArray(rawList) ? rawList : []).map((t, idx) => {
      const existing = tasksList[idx];
      const nextMsId = existing ? existing.milestoneId || "" : defaultMilestoneId || "";
      const nextCampId = existing ? existing.campaignId || "" : fixedCampaignId || "";
      return {
        id: existing?.id || uid(`tsk-${idx}`),
        title: String(t?.title || existing?.title || ""),
        campaignId: nextCampId,
        milestoneId: nextMsId,
        taskType: normalizeTaskType(t?.taskType),
        priority: normalizePriority(t?.priority),
        status: existing?.status || (nextMsId ? "Not Started" : "To Do"),
        assigneeId: existing?.assigneeId || "",
        dueDate: t?.suggested_due_date ? String(t.suggested_due_date) : existing?.dueDate || "",
        dueReason: t?.due_reason ? String(t.due_reason) : existing?.dueReason || "",
        description: t?.description ? String(t.description) : existing?.description || "",
        channelTagsInput: Array.isArray(t?.channelTags)
          ? t.channelTags.join(", ")
          : existing?.channelTagsInput || "",
      };
    });
    if (!mapped.length) return;
    setTasksList(mapped);
    setAiNotice(
      `Updated ${mapped.length} task${mapped.length === 1 ? "" : "s"} from AI chat. Make manual corrections below or keep chatting with AI.`
    );
  };

  const sendTaskChat = async (overrideMessage = null, { forceGenerate = false } = {}) => {
    if (aiAbortRef.current) {
      aiAbortRef.current.abort();
      aiAbortRef.current = null;
      setAiLoading(false);
      return;
    }

    const msgText = String(overrideMessage !== null ? overrideMessage : aiPrompt).trim();
    if (!msgText && !forceGenerate) return;

    const priorHistory = aiChatMessages;
    if (msgText) {
      setAiChatMessages((prev) => [...prev, { role: "user", content: msgText }]);
      if (overrideMessage === null) setAiPrompt("");
      scrollTaskChatBottom();
    }

    setAiLoading(true);
    setError("");
    const controller = new AbortController();
    aiAbortRef.current = controller;

    try {
      const currentDraftList = tasksList.map((t) => ({
        title: t.title,
        description: t.description,
        taskType: t.taskType,
        priority: t.priority,
        suggested_due_date: t.dueDate,
        channelTags: String(t.channelTagsInput || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      }));

      const nextHistory = msgText ? [...priorHistory, { role: "user", content: msgText }] : priorHistory;
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          step: "task_chat",
          company: primaryCampaign?.company || company || "",
          campaign: primaryCampaign?.name || campaignName || "",
          website: website || "",
          description: primaryCampaign?.description || campaignDescription || defaultContext || "",
          milestoneTitle: primaryMilestone?.title || "",
          userMessage: msgText,
          forceGenerate,
          preferMultiple: tasksList.length > 1,
          chatHistory: nextHistory,
          currentDraft: currentDraftList,
          today: todayYmd(),
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to talk with AI.");

      if (data.reply) {
        setAiChatMessages((prev) => [...prev, { role: "assistant", content: String(data.reply) }]);
        scrollTaskChatBottom();
      }
      if ((data.updateForm || forceGenerate) && Array.isArray(data.tasks) && data.tasks.length > 0) {
        applyTasksFromAi(data.tasks);
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
      setError(err?.message || "Failed to chat with AI.");
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
        setAiLoading(false);
      }
    }
  };

  const updateTask = (taskId, patch) => {
    setTasksList((prev) => prev.map((t) => (t.id === taskId ? { ...t, ...patch } : t)));
  };

  const handleSuggestDueDateForTask = async (taskItem) => {
    const cleanTitle = String(taskItem.title || "").trim();
    if (!cleanTitle) {
      setError("Enter a task title first so AI can suggest a due date.");
      return;
    }
    setDueLoadingById((prev) => ({ ...prev, [taskItem.id]: true }));
    setError("");
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: "due_date_suggest",
          today: todayYmd(),
          title: cleanTitle,
          taskType: taskItem.taskType,
          priority: taskItem.priority,
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Due date suggestion failed.");
      updateTask(taskItem.id, {
        dueDate: data.suggested_date ? String(data.suggested_date) : taskItem.dueDate,
        dueReason: data.reason ? String(data.reason) : "",
      });
    } catch (err) {
      setError(err?.message || "Failed to suggest due date.");
    } finally {
      setDueLoadingById((prev) => ({ ...prev, [taskItem.id]: false }));
    }
  };

  const hasAnyTitle = tasksList.some((t) => String(t.title || "").trim().length > 0);
  const canSubmit = tasksList.length > 0 && tasksList.every((t) => String(t.title || "").trim().length > 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    for (let i = 0; i < tasksList.length; i += 1) {
      if (!String(tasksList[i].title || "").trim()) {
        setError(`Task #${i + 1} requires a title.`);
        return;
      }
    }

    setSaving(true);
    setError("");
    try {
      const createdList = [];
      for (const item of tasksList) {
        const cleanTitle = String(item.title || "").trim();
        const targetMilestoneId = item.milestoneId || "";
        const targetCampaignId = item.campaignId || "";

        if (targetMilestoneId) {
          const mappedStatus =
            item.status === "Done" || item.status === "Completed"
              ? "Completed"
              : item.status === "In Progress"
                ? "In Progress"
                : "Not Started";
          const res = await fetch(`/api/milestones/${encodeURIComponent(targetMilestoneId)}/tasks`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: cleanTitle,
              description: String(item.description || "").trim(),
              task_type: item.taskType || "Generic Task",
              priority: item.priority || "Medium",
              status: mappedStatus,
              assignee_id: item.assigneeId || null,
              due_date: item.dueDate || null,
            }),
          });
          const data = await res.json();
          if (!res.ok || data?.error) throw new Error(data?.error || "Failed to create milestone task.");
          createdList.push(data.task);
        } else {
          const tags = String(item.channelTagsInput || "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
          const res = await fetch("/api/tasks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: cleanTitle,
              description: String(item.description || "").trim() || null,
              task_type: item.taskType || "Generic Task",
              priority: item.priority || "Medium",
              status: item.status === "Completed" ? "Done" : item.status === "Not Started" ? "To Do" : item.status || "To Do",
              assignee_id: item.assigneeId || null,
              due_date: item.dueDate || null,
              channel_tags: tags,
              campaign_context: defaultContext || campaignDescription || "",
              campaign_id: targetCampaignId || null,
            }),
          });
          const data = await res.json();
          if (!res.ok || data?.error) throw new Error(data?.error || "Failed to create task.");
          createdList.push(data.task);
        }
      }

      resetForm();
      await onCreated?.(createdList[0] || null, createdList);
      onClose?.();
    } catch (err) {
      setError(err?.message || "Failed to create task(s).");
    } finally {
      setSaving(false);
    }
  };

  const quickChips = hasAnyTitle
    ? [
        "Add 2 LinkedIn & Email follow-up tasks",
        "Set all priorities to High & add due dates",
        "Sharpen task titles & descriptions",
      ]
    : [
        "Suggest 1 high-priority task",
        "Create 4 multi-channel campaign tasks",
        "Create 3 LinkedIn & Email outreach tasks",
      ];

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/45 p-3 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-task-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xl">
        {/* Salesforce Modal Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#dddbda] bg-[#fafaf9] px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#0176d3] text-white">
              <ClipboardList size={15} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="create-task-modal-title" className="text-sm font-bold text-[#032d60]">
                  New Tasks ({tasksList.length})
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#eef4ff] px-2 py-0.5 text-[10px] font-bold text-[#0176d3]">
                  <Sparkles size={10} />
                  AI &amp; Manual Editor
                </span>
              </div>
              {campaignName ? (
                <p className="truncate text-[11px] text-[#706e6b]">
                  {company ? `${company} • ` : ""}Campaign: {campaignName}
                </p>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={saving}
            className="rounded p-1 text-[#706e6b] hover:bg-[#e5e5e5] hover:text-[#181818]"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {/* Conversational AI Task Copilot */}
            <div className="rounded-lg border border-[#0176d3]/35 bg-gradient-to-br from-[#eef4ff] via-[#f7faff] to-[#fafaf9] p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <MessageSquare size={13} className="text-[#0176d3]" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#032d60]">
                    Talk with AI Copilot
                  </span>
                  <span className="text-[11px] text-[#706e6b]">
                    — create or correct one or multiple tasks by chatting
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => sendTaskChat(null, { forceGenerate: true })}
                  disabled={saving || aiLoading}
                  className="inline-flex h-7 items-center gap-1 rounded-full bg-[#0176d3] px-3 text-[11px] font-semibold text-white transition hover:bg-[#014486] disabled:opacity-50"
                >
                  <Sparkles size={11} />
                  {hasAnyTitle ? "Apply AI Corrections" : "Generate with AI"}
                </button>
              </div>

              <div
                ref={aiChatScrollRef}
                className="mb-2 max-h-36 space-y-1.5 overflow-y-auto rounded-md border border-[#dddbda] bg-white p-2.5"
              >
                {aiChatMessages.length === 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs text-[#444444]">
                      Tell me what task(s) to plan
                      {primaryMilestone?.title
                        ? ` under "${primaryMilestone.title}"`
                        : primaryCampaign?.name || campaignName
                          ? ` for "${primaryCampaign?.name || campaignName}"`
                          : ""}
                      , or ask AI to update what you already edited below:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {quickChips.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          disabled={aiLoading || saving}
                          onClick={() => sendTaskChat(chip)}
                          className="rounded-full border border-[#0176d3]/30 bg-[#eef4ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#0176d3] transition hover:bg-[#dcebff]"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {aiChatMessages.map((msg, idx) => (
                      <div key={idx} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`max-w-[85%] rounded-lg px-2.5 py-1.5 text-xs leading-relaxed ${
                            msg.role === "user"
                              ? "bg-[#0176d3] text-white"
                              : "border border-[#dddbda] bg-[#fafaf9] text-[#181818]"
                          }`}
                        >
                          {msg.content}
                        </div>
                      </div>
                    ))}
                    {hasAnyTitle && !aiLoading ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {quickChips.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            disabled={aiLoading || saving}
                            onClick={() => sendTaskChat(chip)}
                            className="rounded-full border border-[#dddbda] bg-[#fafaf9] px-2 py-0.5 text-[10px] font-semibold text-[#0176d3] hover:bg-[#eef4ff]"
                          >
                            + {chip}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-[#c9c9c9] bg-white px-2.5 py-1">
                  <Wand2 size={14} className="shrink-0 text-[#0176d3]" />
                  <input
                    type="text"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        sendTaskChat();
                      }
                    }}
                    placeholder="Ask AI to create or correct tasks (e.g., 'Create 4 outreach tasks' or 'Make task 1 Urgent')..."
                    disabled={aiLoading || saving}
                    className="h-6 w-full border-0 bg-transparent text-xs text-[#181818] outline-none placeholder:text-[#706e6b]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => sendTaskChat()}
                  disabled={saving || (!aiLoading && !aiPrompt.trim())}
                  className={`inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white transition disabled:opacity-50 ${
                    aiLoading ? "bg-[#181818] hover:bg-[#333333]" : "bg-[#032d60] hover:bg-[#0176d3]"
                  }`}
                >
                  {aiLoading ? (
                    <>
                      <Square size={11} className="fill-current" />
                      Stop AI
                    </>
                  ) : (
                    <>
                      <Send size={12} />
                      Chat with AI
                    </>
                  )}
                </button>
              </div>

              {aiLoading ? (
                <div className="mt-2 rounded-md border border-[#dddbda] bg-white px-3 py-2">
                  <ThinkingDisplay preset="general" className="text-xs" />
                </div>
              ) : aiNotice ? (
                <p className="mt-1.5 text-[11px] font-semibold text-[#2e844a]">✓ {aiNotice}</p>
              ) : null}
            </div>

            {error ? (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#ba0517]">
                {error}
              </div>
            ) : null}

            {/* Unified Multi-Task Cards Editor */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">
                    Tasks ({tasksList.length})
                  </h3>
                  <p className="text-[11px] text-[#706e6b]">
                    Edit any task manually below or ask AI above to update/add tasks.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setTasksList((prev) => [...prev, makeBlankTask(defaultMilestoneId, fixedCampaignId)])
                  }
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-[#0176d3] bg-[#eef4ff] px-3 text-[11px] font-semibold text-[#0176d3] transition hover:bg-[#dcebff]"
                >
                  <Plus size={12} />
                  Add Task
                </button>
              </div>

              {tasksList.map((t, idx) => {
                const rowLinked = Boolean(t.milestoneId);
                const dueLoading = Boolean(dueLoadingById[t.id]);
                const matchingMilestones = t.campaignId
                  ? milestones.filter((m) => m.campaign_id === t.campaignId)
                  : milestones;
                const linkScopeLabel =
                  t.campaignId && t.milestoneId
                    ? "Campaign + Milestone"
                    : t.milestoneId
                      ? "Under Milestone"
                      : t.campaignId
                        ? "Under Campaign"
                        : "Standalone Task";
                return (
                  <div
                    key={t.id}
                    className="space-y-2.5 rounded-lg border border-[#dddbda] border-l-4 border-l-[#0176d3] bg-[#fafaf9] p-3"
                  >
                    {/* Header: #idx + Title + Scope Badge + Delete */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-5 min-w-[26px] items-center justify-center rounded bg-[#eef4ff] px-1.5 font-mono text-[11px] font-bold text-[#0176d3]">
                        #{idx + 1}
                      </span>
                      <input
                        type="text"
                        value={t.title}
                        onChange={(e) => updateTask(t.id, { title: e.target.value })}
                        placeholder={`Task #${idx + 1} title *`}
                        className="h-8 min-w-[180px] flex-1 rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs font-semibold text-[#181818] outline-none focus:border-[#0176d3]"
                      />
                      <span className="shrink-0 rounded-full border border-[#0176d3]/25 bg-[#eef4ff] px-2 py-0.5 text-[10px] font-semibold text-[#0176d3]">
                        {linkScopeLabel}
                      </span>
                      {tasksList.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => setTasksList((prev) => prev.filter((x) => x.id !== t.id))}
                          className="rounded p-1.5 text-[#706e6b] hover:bg-red-50 hover:text-[#ba0517]"
                          title="Remove task"
                        >
                          <Trash2 size={13} />
                        </button>
                      ) : null}
                    </div>

                    {/* Lookups: Campaign + Milestone */}
                    <div className="grid grid-cols-1 gap-2 rounded-md border border-[#e5e5e5] bg-white p-2 sm:grid-cols-2">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                          Campaign
                        </label>
                        <select
                          value={t.campaignId || ""}
                          onChange={(e) => {
                            const newCid = e.target.value;
                            const currentMs = milestones.find((m) => m.id === t.milestoneId);
                            const keepMs =
                              !t.milestoneId ||
                              !newCid ||
                              currentMs?.campaign_id === newCid;
                            updateTask(t.id, {
                              campaignId: newCid,
                              milestoneId: keepMs ? t.milestoneId : "",
                              status: !keepMs
                                ? "To Do"
                                : t.status,
                            });
                          }}
                          className="mt-0.5 h-7 w-full rounded border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                        >
                          <option value="">None (No Campaign / Standalone)</option>
                          {campaigns.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.campaign_no || c.auto_number ? `${c.campaign_no || c.auto_number} · ` : ""}
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                          Milestone
                        </label>
                        <select
                          value={t.milestoneId || ""}
                          onChange={(e) => {
                            const newMid = e.target.value;
                            const matched = milestones.find((m) => m.id === newMid);
                            const nextCampaignId =
                              matched?.campaign_id ? matched.campaign_id : t.campaignId || "";
                            const nextStatus = newMid
                              ? t.status === "Done"
                                ? "Completed"
                                : t.status === "To Do"
                                  ? "Not Started"
                                  : t.status || "Not Started"
                              : t.status === "Completed"
                                ? "Done"
                                : t.status === "Not Started"
                                  ? "To Do"
                                  : t.status || "To Do";
                            updateTask(t.id, {
                              milestoneId: newMid,
                              campaignId: nextCampaignId,
                              status: nextStatus,
                            });
                          }}
                          className="mt-0.5 h-7 w-full rounded border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                        >
                          <option value="">None (No Milestone)</option>
                          {matchingMilestones.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.auto_number ? `${m.auto_number} · ` : ""}
                              {m.title}
                              {!t.campaignId && m.campaign_name && m.campaign_name !== "-"
                                ? ` (${m.campaign_name})`
                                : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Task Type, Assignee, Status, Due Date (+ AI Suggest) */}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                          Task Type
                        </label>
                        <select
                          value={t.taskType}
                          onChange={(e) => updateTask(t.id, { taskType: e.target.value })}
                          className="mt-0.5 h-7 w-full rounded border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                        >
                          {TASK_TYPES.map((tt) => (
                            <option key={tt} value={tt}>
                              {tt}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                          Assignee
                        </label>
                        <select
                          value={t.assigneeId || ""}
                          onChange={(e) => updateTask(t.id, { assigneeId: e.target.value })}
                          className="mt-0.5 h-7 w-full rounded border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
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
                          value={t.status || (rowLinked ? "Not Started" : "To Do")}
                          onChange={(e) => updateTask(t.id, { status: e.target.value })}
                          className="mt-0.5 h-7 w-full rounded border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                        >
                          <option value={rowLinked ? "Not Started" : "To Do"}>
                            {rowLinked ? "Not Started" : "To Do"}
                          </option>
                          <option value="In Progress">In Progress</option>
                          <option value={rowLinked ? "Completed" : "Done"}>
                            {rowLinked ? "Completed" : "Done"}
                          </option>
                        </select>
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                            Due Date
                          </label>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => handleSuggestDueDateForTask(t)}
                              disabled={dueLoading || saving}
                              className="rounded border border-[#0176d3]/40 bg-[#eef4ff] px-1 py-0.5 text-[9px] font-semibold text-[#0176d3] hover:bg-[#dcebff] disabled:opacity-50"
                              title="Suggest due date with AI"
                            >
                              {dueLoading ? "..." : "✦ AI"}
                            </button>
                            {[3, 7].map((d) => (
                              <button
                                key={d}
                                type="button"
                                onClick={() => updateTask(t.id, { dueDate: offsetYmd(d), dueReason: "" })}
                                className="rounded border border-[#dddbda] bg-white px-1 py-0.5 text-[9px] font-semibold text-[#0176d3] hover:bg-[#eef4ff]"
                              >
                                +{d}d
                              </button>
                            ))}
                          </div>
                        </div>
                        <input
                          type="date"
                          value={t.dueDate || ""}
                          onChange={(e) => updateTask(t.id, { dueDate: e.target.value })}
                          className="mt-0.5 h-7 w-full rounded border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                        />
                        {t.dueReason ? (
                          <p className="mt-0.5 text-[10px] italic text-[#706e6b]">{t.dueReason}</p>
                        ) : null}
                      </div>
                    </div>

                    {/* Priority Pills */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b] mr-1">
                        Priority:
                      </span>
                      {PRIORITIES.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => updateTask(t.id, { priority: p })}
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                            t.priority === p
                              ? "border-[#0176d3] bg-[#0176d3] text-white"
                              : "border-[#c9c9c9] bg-white text-[#444444] hover:bg-[#f3f3f3]"
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>

                    {/* Description (always editable for both AI & Manual, and both Milestone & Direct tasks) */}
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                        Task Description
                      </label>
                      <textarea
                        rows={2}
                        value={t.description || ""}
                        onChange={(e) => updateTask(t.id, { description: e.target.value })}
                        placeholder="Describe deliverables, steps, or instructions (manually or via AI)..."
                        className="mt-0.5 w-full rounded border border-[#c9c9c9] bg-white px-2.5 py-1.5 text-xs leading-relaxed text-[#181818] outline-none focus:border-[#0176d3]"
                      />
                    </div>

                    {/* Channel Tags for direct campaign / general tasks */}
                    {!rowLinked ? (
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                          Channel Tags
                        </label>
                        <input
                          type="text"
                          value={t.channelTagsInput || ""}
                          onChange={(e) => updateTask(t.id, { channelTagsInput: e.target.value })}
                          placeholder="e.g., LinkedIn, Email"
                          className="mt-0.5 h-7 w-full rounded border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#dddbda] bg-[#fafaf9] px-4 py-2.5">
            <button
              type="button"
              onClick={handleClose}
              disabled={saving}
              className="rounded-full border border-[#747474] bg-white px-4 py-1.5 text-xs font-semibold text-[#444444] hover:bg-[#f3f3f3] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || aiLoading || !canSubmit}
              className="rounded-full bg-[#0176d3] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#014486] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? "Creating..."
                : `Create ${tasksList.length} Task${tasksList.length === 1 ? "" : "s"}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
