"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CircleHelp, ClipboardList, FileText, Flag, Megaphone, Paperclip, Plus, Sparkles } from "lucide-react";
import NextBestActions from "./NextBestActions";
import OutputCard from "./OutputCard";
import SendModal from "./SendModal";
import MarketingAnalysisOutput from "./MarketingAnalysisOutput";
import { useAuditSessionUserId } from "../lib/useAuditPageVisit";
import { getCurrentSessionId, getCurrentUserId } from "../lib/getCurrentUserId";
import {
  ChildRecordsTable,
  LightningRecordTabs,
  MiscInfoCard,
  ParentLookupCard,
} from "./salesforce/ObjectPrimitives";
import { CreateMilestoneModal, CreateTaskModal } from "./salesforce/CreateMilestoneTaskModals";
import { formatDateOnlyIST, formatDateTimeIST } from "../lib/objectUtils";

const DEFAULT_ACTIONS = ["LinkedIn", "Email", "WhatsApp", "Instagram", "Blog", "SMS"];

const getId = () => `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const defaultChatMessages = () => [
  {
    id: getId(),
    role: "assistant",
    content:
      "Share your campaign brief here. I will build a detailed marketing plan, suggest channels, and generate content.",
  },
];

const deriveActionsFromPlanSteps = (steps, selectedIds) => {
  const selected = steps.filter((step) => selectedIds.includes(step.id));
  return Array.from(new Set(selected.flatMap((step) => step.channels || [])));
};

const toActionResponseMap = (raw) => {
  if (!raw || typeof raw !== "object") return {};
  return raw.outputs && typeof raw.outputs === "object" ? { ...raw.outputs } : {};
};

const generateCampaignTitle = ({ plan = [], aiMessage = "", campaign = "", company = "" }) => {
  const firstPlan = Array.isArray(plan) ? plan[0] : null;
  const source = String(firstPlan?.title || firstPlan?.description || aiMessage || "").trim();
  const cleaned = source
    .replace(/\s+/g, " ")
    .replace(/^step\s*\d+\s*[:.\-]\s*/i, "")
    .replace(/^\d+\s*[:.\-]\s*/i, "")
    .replace(/^\(?\d+\)?\s*/i, "")
    .replace(/^this campaign focuses on\s*/i, "")
    .replace(/^campaign focuses on\s*/i, "")
    .replace(/^marketing plan for\s*/i, "");
  const sentence = cleaned
    .split(/[.!?]/)
    .map((part) => part.trim())
    .find(Boolean);
  const fallback = `Regarding ${campaign || "campaign"} - ${company || "company"}`;
  const words = String(sentence || fallback).split(/\s+/).filter(Boolean);
  return words.slice(0, 10).join(" ") || fallback;
};

function HelpIcon({ text }) {
  return (
    <span className="group relative ml-1 inline-flex align-middle">
      <CircleHelp size={14} className="text-slate-400" />
      <span className="pointer-events-none absolute left-1/2 top-full z-20 mt-2 hidden w-56 -translate-x-1/2 rounded-md bg-slate-900 px-2.5 py-2 text-xs font-normal text-white shadow-lg group-hover:block">
        {text}
      </span>
    </span>
  );
}

export default function CampaignBuilder({ campaignId }) {
  const auditUserId = useAuditSessionUserId();
  const [campaignRecord, setCampaignRecord] = useState(null);
  const [loadingCampaign, setLoadingCampaign] = useState(true);
  const [savingCampaign, setSavingCampaign] = useState(false);

  const [inputsOpen, setInputsOpen] = useState(true);

  const [company, setCompany] = useState("Cloud Certitude");
  const [campaign, setCampaign] = useState("Marketing Campaign");
  const [website, setWebsite] = useState("https://www.cloudcertitude.com/");
  const [location, setLocation] = useState("");
  const [attachmentName, setAttachmentName] = useState("");
  const [description, setDescription] = useState(
    "You are a senior marketing strategist. Create a complete marketing plan based on: Campaign Name: Get new projects Company: Cloud Certitude Website: CloudCertitude.com Target Audience: New Companies of any domain for which we work and experience like, real estate, interior, manufacturing and many more, details can be fetched from our company website Goal: Need new projects Industry: IT consultancy Provide: 1. Strategy Overview 2. Channel Plan 3. Weekly Execution Plan (4 weeks) 4. Content Ideas 5. Sample LinkedIn post 6. Sample Email Campaign 7. Tools to use"
  );
  const [isFocused, setIsFocused] = useState(false);
  const [isLeftPanelExpanded, setIsLeftPanelExpanded] = useState(false);
  const [chatMessages, setChatMessages] = useState(defaultChatMessages);
  const [marketingPlan, setMarketingPlan] = useState([]);
  const [selectedStepIds, setSelectedStepIds] = useState([]);
  const [recommendedActions, setRecommendedActions] = useState([]);
  const [selectedActions, setSelectedActions] = useState([]);
  const [outputs, setOutputs] = useState({});
  const [askLoading, setAskLoading] = useState(false);
  const [generateLoading, setGenerateLoading] = useState(false);
  const [regeneratingAction, setRegeneratingAction] = useState("");
  const [error, setError] = useState("");
  const [sendSuccess, setSendSuccess] = useState("");
  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [sendLoading, setSendLoading] = useState(false);
  const [sendTarget, setSendTarget] = useState({ channel: "", content: "" });

  const lastSavedPayloadRef = useRef("");
  const hydratedRef = useRef(false);
  const leftPanelRef = useRef(null);
  const campaignCreatedAuditLoggedRef = useRef(false);
  const askAbortRef = useRef(null);
  const generateContentAbortRef = useRef(null);

  const [historyMarketingDetails, setHistoryMarketingDetails] = useState(null);
  const [historyTargetAudience, setHistoryTargetAudience] = useState(null);
  const [historyAiMessage, setHistoryAiMessage] = useState("");
  const [childMilestones, setChildMilestones] = useState([]);
  const [childTasks, setChildTasks] = useState([]);
  const [recordTabOverride, setRecordTabOverride] = useState(null);
  const [createMilestoneOpen, setCreateMilestoneOpen] = useState(false);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);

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
              page_name: "Campaign",
              time_spent_ms: timeSpent,
              details: `Spent ${Math.round(timeSpent / 1000)} seconds on Campaign page`,
              session_id: getCurrentSessionId(),
            }),
          }).catch(() => {});
        })();
      }
    };
  }, []);

  const latestUserMessage = useMemo(() => {
    const msg = [...chatMessages].reverse().find((item) => item.role === "user");
    return msg?.content || description;
  }, [chatMessages, description]);

  const dynamicActions = useMemo(
    () => deriveActionsFromPlanSteps(marketingPlan, selectedStepIds),
    [marketingPlan, selectedStepIds]
  );

  useEffect(() => {
    setSelectedActions((prev) => prev.filter((item) => dynamicActions.includes(item)));
  }, [dynamicActions]);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (!leftPanelRef.current) return;
      if (!leftPanelRef.current.contains(event.target)) {
        setIsLeftPanelExpanded(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    return () => {
      askAbortRef.current?.abort();
      generateContentAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const loadCampaign = async () => {
      setLoadingCampaign(true);
      setError("");
      try {
        const res = await fetch(`/api/campaigns/${campaignId}`);
        const data = await res.json();
        if (!res.ok || data?.error) throw new Error(data?.error || "Failed to load campaign.");

        const record = data.campaign || {};
        setCampaignRecord(record);
        setCompany(record.company || "Cloud Certitude");
        setCampaign(record.goal || "Marketing Campaign");
        setWebsite(record.website || "https://www.cloudcertitude.com/");
        setLocation(record.location || "");
        setAttachmentName(record.attachment_name || "");
        setDescription(
          record.description ||
            "You are a senior marketing strategist. Create a complete marketing plan based on: Campaign Name: Get new projects Company: Cloud Certitude Website: CloudCertitude.com Target Audience: New Companies of any domain for which we work and experience like, real estate, interior, manufacturing and many more, details can be fetched from our company website Goal: Need new projects Industry: IT consultancy Provide: 1. Strategy Overview 2. Channel Plan 3. Weekly Execution Plan (4 weeks) 4. Content Ideas 5. Sample LinkedIn post 6. Sample Email Campaign 7. Tools to use"
        );
        setChatMessages(Array.isArray(record.chat_messages) && record.chat_messages.length ? record.chat_messages : defaultChatMessages());
        setMarketingPlan(Array.isArray(record.marketing_plan) ? record.marketing_plan : []);
        setSelectedStepIds(Array.isArray(record.selected_step_ids) ? record.selected_step_ids : []);
        setRecommendedActions(Array.isArray(record.recommended_actions) ? record.recommended_actions : []);
        setSelectedActions(Array.isArray(record.selected_actions) ? record.selected_actions : []);
        setOutputs(record.outputs && typeof record.outputs === "object" ? record.outputs : {});
        lastSavedPayloadRef.current = JSON.stringify({
          company: record.company || "Cloud Certitude",
          goal: record.goal || "Marketing Campaign",
          website: record.website || "https://www.cloudcertitude.com/",
          location: record.location || "",
          attachment_name: record.attachment_name || "",
          description:
            record.description ||
            "You are a senior marketing strategist. Create a complete marketing plan based on: Campaign Name: Get new projects Company: Cloud Certitude Website: CloudCertitude.com Target Audience: New Companies of any domain for which we work and experience like, real estate, interior, manufacturing and many more, details can be fetched from our company website Goal: Need new projects Industry: IT consultancy Provide: 1. Strategy Overview 2. Channel Plan 3. Weekly Execution Plan (4 weeks) 4. Content Ideas 5. Sample LinkedIn post 6. Sample Email Campaign 7. Tools to use",
          chat_messages: Array.isArray(record.chat_messages) && record.chat_messages.length ? record.chat_messages : defaultChatMessages(),
          marketing_plan: Array.isArray(record.marketing_plan) ? record.marketing_plan : [],
          selected_step_ids: Array.isArray(record.selected_step_ids) ? record.selected_step_ids : [],
          recommended_actions: Array.isArray(record.recommended_actions) ? record.recommended_actions : [],
          selected_actions: Array.isArray(record.selected_actions) ? record.selected_actions : [],
          outputs: record.outputs && typeof record.outputs === "object" ? record.outputs : {},
        });
      } catch (err) {
        setError(err.message || "Unable to load campaign.");
      } finally {
        hydratedRef.current = true;
        setLoadingCampaign(false);
      }
    };

    loadCampaign();
  }, [campaignId]);

  const refreshChildren = useCallback(async () => {
    if (!campaignId) return;
    try {
      const [mRes, tRes] = await Promise.all([
        fetch(`/api/milestones?campaignId=${encodeURIComponent(campaignId)}`),
        fetch(`/api/tasks?campaignId=${encodeURIComponent(campaignId)}&sortBy=created_at&sortOrder=desc`),
      ]);
      const [mData, tData] = await Promise.all([mRes.json(), tRes.json()]);
      if (mRes.ok && Array.isArray(mData?.milestones)) setChildMilestones(mData.milestones);
      if (tRes.ok && Array.isArray(tData?.tasks)) setChildTasks(tData.tasks);
    } catch {
      // non-critical
    }
  }, [campaignId]);

  useEffect(() => {
    if (!campaignId) return;
    let active = true;
    (async () => {
      try {
        const [mRes, tRes] = await Promise.all([
          fetch(`/api/milestones?campaignId=${encodeURIComponent(campaignId)}`),
          fetch(`/api/tasks?campaignId=${encodeURIComponent(campaignId)}&sortBy=created_at&sortOrder=desc`),
        ]);
        const [mData, tData] = await Promise.all([mRes.json(), tRes.json()]);
        if (!active) return;
        if (mRes.ok && Array.isArray(mData?.milestones)) setChildMilestones(mData.milestones);
        if (tRes.ok && Array.isArray(tData?.tasks)) setChildTasks(tData.tasks);
      } catch {
        // non-critical
      }
    })();
    return () => {
      active = false;
    };
  }, [campaignId]);

  useEffect(() => {
    const historyId =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("historyId") : "";
    if (!historyId) return;
    let mounted = true;
    const loadHistory = async () => {
      try {
        const res = await fetch(`/api/campaign-history?id=${encodeURIComponent(historyId)}`);
        const data = await res.json();
        if (!res.ok || data?.error) throw new Error(data?.error || "Failed to load history record.");
        const rec = data.record || {};
        if (!mounted) return;
        setCompany(rec.company || "Cloud Certitude");
        setCampaign(rec.goal || "Marketing Campaign");
        setWebsite(rec.website || "https://www.cloudcertitude.com/");
        setDescription(rec.description || description);
        setMarketingPlan(Array.isArray(rec.marketing_plan) ? rec.marketing_plan : []);
        setSelectedStepIds([]);
        setRecommendedActions([]);
        setSelectedActions([]);
        setOutputs({});
        setHistoryMarketingDetails(Array.isArray(rec.marketing_details) ? rec.marketing_details : []);
        setHistoryTargetAudience(Array.isArray(rec.target_audience) ? rec.target_audience : []);
        setHistoryAiMessage("");
      } catch (e) {
        if (!mounted) return;
        setError(e?.message || "Failed to load history record.");
      }
    };
    loadHistory();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);

  const persistPayload = useMemo(
    () => ({
      company,
      goal: campaign,
      website,
      location,
      attachment_name: attachmentName,
      description,

      chat_messages: chatMessages,
      marketing_plan: marketingPlan,
      selected_step_ids: selectedStepIds,
      recommended_actions: recommendedActions,
      selected_actions: selectedActions,
      outputs,
    }),
    [
      attachmentName,
      campaign,
      chatMessages,
      company,
      description,
      marketingPlan,
      outputs,
      recommendedActions,
      selectedActions,
      selectedStepIds,
      website,
      location,
    ]
  );

  useEffect(() => {
    if (!hydratedRef.current || loadingCampaign) return;
    const nextPayload = JSON.stringify(persistPayload);
    if (nextPayload === lastSavedPayloadRef.current) return;

    const timer = setTimeout(async () => {
      setSavingCampaign(true);
      try {
        const res = await fetch(`/api/campaigns/${campaignId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: nextPayload,
        });
        const data = await res.json();
        if (!res.ok || data?.error) throw new Error(data?.error || "Failed to save campaign changes.");
        lastSavedPayloadRef.current = nextPayload;
      } catch (err) {
        setError(err.message || "Failed to auto-save campaign.");
      } finally {
        setSavingCampaign(false);
      }
    }, 700);

    return () => clearTimeout(timer);
  }, [campaignId, loadingCampaign, persistPayload]);

  const handleAttachmentChange = (e) => {
    const file = e.target.files?.[0];
    setAttachmentName(file?.name || "");
  };

  const handleAskAi = async (text) => {
    if (askAbortRef.current) {
      askAbortRef.current.abort();
      askAbortRef.current = null;
      setAskLoading(false);
      return;
    }
    setIsLeftPanelExpanded(false);
    setError("");
    setSendSuccess("");
    const userMsg = { id: getId(), role: "user", content: text };
    setChatMessages((prev) => [...prev, userMsg]);
    setDescription(text);
    setAskLoading(true);
    const controller = new AbortController();
    askAbortRef.current = controller;

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          company,
          campaign,
          website,
          location,
          description: text,
          attachmentName,
          step: "suggestions",
          chatMessages: [...chatMessages, userMsg],
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Plan generation failed.");
      const nextPlan = Array.isArray(data?.marketingPlan) && data.marketingPlan.length ? data.marketingPlan : null;
      if (!nextPlan) throw new Error("AI did not return a marketing plan. Please try again.");
      setMarketingPlan(nextPlan);
      setSelectedStepIds(nextPlan.slice(0, 2).map((item) => item.id));
      setRecommendedActions(Array.isArray(data?.recommendedActions) ? data.recommendedActions : []);
      const nextTitle = generateCampaignTitle({
        plan: nextPlan,
        aiMessage: data?.aiMessage || "",
        campaign,
        company,
      });
      setCampaignRecord((prev) => ({ ...(prev || {}), name: nextTitle }));
      await fetch(`/api/campaigns/${campaignId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nextTitle }),
      });
      const previousName = String(campaignRecord?.name || "").trim();
      const wasPlaceholder = !previousName || /^generating title/i.test(previousName);
      const hasRealTitle = !!String(nextTitle || "").trim() && !/^generating title/i.test(String(nextTitle || ""));
      if (!campaignCreatedAuditLoggedRef.current && wasPlaceholder && hasRealTitle) {
        campaignCreatedAuditLoggedRef.current = true;
        const currentUserId = auditUserId || (await getCurrentUserId());
        fetch("/api/audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: currentUserId || "anonymous",
            event_type: "action",
            page_name: "Campaigns",
            action_name: "Created Campaign",
            details: `Created new campaign: ${nextTitle}`,
            session_id: getCurrentSessionId(),
          }),
        }).catch(() => {});
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: getId(),
          role: "assistant",
          content:
            data?.aiMessage ||
            "Marketing Plan is ready. Select steps, pick channels in Next Best Actions, then generate content.",
        },
      ]);
    } catch (err) {
      if (err?.name === "AbortError") return;
      setError(err.message || "Unable to ask AI right now.");
    } finally {
      if (askAbortRef.current === controller) {
        askAbortRef.current = null;
        setAskLoading(false);
      }
    }
  };
  const handleAskAI = () => handleAskAi(description);

  const handleToggleStep = (stepId) => {
    setSelectedStepIds((prev) =>
      prev.includes(stepId) ? prev.filter((id) => id !== stepId) : [...prev, stepId]
    );
  };

  const handleToggleAction = (action) => {
    setSelectedActions((prev) =>
      prev.includes(action) ? prev.filter((item) => item !== action) : [...prev, action]
    );
  };

  const handleGenerateContent = async (actionsToGenerate = selectedActions) => {
    if (generateContentAbortRef.current) {
      generateContentAbortRef.current.abort();
      generateContentAbortRef.current = null;
      setGenerateLoading(false);
      setRegeneratingAction("");
      return;
    }
    if (!actionsToGenerate.length) return;
    setGenerateLoading(true);
    setError("");
    setSendSuccess("");
    const controller = new AbortController();
    generateContentAbortRef.current = controller;

    const selectedPlanSteps = marketingPlan
      .filter((step) => selectedStepIds.includes(step.id))
      .map((step) => `${step.title}: ${step.description}`);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          company,
          campaign,
          website,
          location,
          description: latestUserMessage,
          selectedPlanSteps,
          selectedActions: actionsToGenerate,
          step: "content",
          chatMessages,
          attachmentName,
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Content generation failed.");
      setOutputs((prev) => ({ ...prev, ...toActionResponseMap(data) }));
    } catch (err) {
      if (err?.name === "AbortError") return;
      setError(err.message || "Unable to generate content right now.");
    } finally {
      if (generateContentAbortRef.current === controller) {
        generateContentAbortRef.current = null;
        setGenerateLoading(false);
        setRegeneratingAction("");
      }
    }
  };

  const renderedActions =
    dynamicActions.length > 0 ? dynamicActions : recommendedActions.length > 0 ? recommendedActions : DEFAULT_ACTIONS;

  const handleOpenSendModal = (channel) => {
    setSendTarget({ channel, content: outputs[channel] || "" });
    setSendModalOpen(true);
    setSendSuccess("");
  };

  const handleSubmitSend = async ({ campaignName, channel, recipients, content }) => {
    setSendLoading(true);
    setError("");
    setSendSuccess("");
    try {
      const res = await fetch("/api/campaign-logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaign_id: campaignId,
          campaign_name: campaignName || campaign,
          channel,
          recipients,
          content,
          status: "sent",
          sent_at: new Date().toISOString(),
          opens: 0,
          clicks: 0,
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to save send log.");
      setSendSuccess(`Dummy send logged for ${channel}.`);
      setSendModalOpen(false);
    } catch (err) {
      setError(err.message || "Failed to save send log.");
    } finally {
      setSendLoading(false);
    }
  };

  if (loadingCampaign) {
    return (
      <main className="p-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-sm">
          Loading campaign...
        </div>
      </main>
    );
  }

  const uuidRe = /^[0-9a-f-]{36}$/i;
  const creatorLookupHref =
    campaignRecord?.created_by && uuidRe.test(String(campaignRecord.created_by))
      ? `/users/${campaignRecord.created_by}`
      : null;

  const hasStrategyData =
    (Array.isArray(marketingPlan) && marketingPlan.length > 0) ||
    (Array.isArray(historyMarketingDetails) && historyMarketingDetails.length > 0) ||
    (Array.isArray(historyTargetAudience) && historyTargetAudience.length > 0) ||
    Boolean(historyAiMessage);
  const activeRecordTab = recordTabOverride ?? (hasStrategyData ? "strategy" : "details");

  return (
    <main className="min-h-full space-y-2.5 bg-[#f3f3f3] p-2.5 sm:p-3">
      {/* Salesforce Highlights Panel */}
      <section className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0176d3] text-white">
              <Megaphone size={15} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Campaign</span>
                <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3]">
                  {campaignRecord?.auto_number || campaignRecord?.campaign_no || "C-01"}
                </span>
                <span className="rounded-full border border-[#dddbda] bg-[#fafaf9] px-2 py-0.5 text-[10px] font-semibold text-[#181818]">
                  {campaignRecord?.status || "Open"}
                </span>
              </div>
              <h1
                className="mt-0.5 truncate text-sm font-bold text-[#032d60]"
                title={campaignRecord?.name || "Generating title..."}
              >
                {campaignRecord?.name || "Generating title..."}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[#706e6b]">{savingCampaign ? "Saving..." : "All changes saved"}</span>
            <Link
              href={`/milestones/${campaignId}`}
              className="rounded-full border border-[#747474] bg-white px-3 py-1 text-xs font-semibold text-[#0176d3] hover:bg-[#f3f3f3]"
            >
              View Milestones ({childMilestones.length})
            </Link>
            <Link
              href="/campaigns"
              className="rounded-full border border-[#747474] bg-white px-3 py-1 text-xs font-semibold text-[#0176d3] hover:bg-[#f3f3f3]"
            >
              Back to Campaigns
            </Link>
          </div>
        </div>
      </section>

      {/* Salesforce Left (Lightning Record Tabs) / Right (Miscellaneous + Lookup) */}
      <section className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
        <div ref={leftPanelRef} onClick={() => setIsLeftPanelExpanded(true)} className="lg:col-span-9">
          <LightningRecordTabs
            activeTab={activeRecordTab}
            onChange={(tabId) => {
              setRecordTabOverride(tabId);
              if (tabId === "details") setInputsOpen(true);
            }}
            rightSlot={
              <span className="hidden text-[11px] text-[#706e6b] sm:inline">
                {[company, campaign, location].filter(Boolean).join(" • ")}
              </span>
            }
            tabs={[
              {
                id: "strategy",
                label: "AI Strategy & Plan",
                icon: Sparkles,
                content: (
                  <div className="space-y-3">
                    {error ? <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">{error}</div> : null}
                    {sendSuccess ? <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700">{sendSuccess}</div> : null}

                    <MarketingAnalysisOutput
                      campaignId={campaignId}
                      company={company}
                      campaign={campaign}
                      website={website}
                      description={latestUserMessage}
                      campaignBriefDescription={description}
                      attachmentName={attachmentName}
                      marketingPlan={marketingPlan}
                      selectedStepIds={selectedStepIds}
                      onTogglePlanStep={handleToggleStep}
                      planLoading={askLoading}
                      onGeneratePlan={() => handleAskAi(description)}
                      initialMarketingDetails={historyMarketingDetails}
                      initialTargetAudience={historyTargetAudience}
                      initialAiMessage={historyAiMessage}
                      auditUserId={auditUserId}
                      onMilestonesCreated={refreshChildren}
                    />

                    {/* Hidden per requirement: Next Best Actions card */}
                    {false ? (
                      <NextBestActions
                        actions={renderedActions}
                        selectedActions={selectedActions}
                        onToggle={handleToggleAction}
                        onGenerate={() => handleGenerateContent()}
                        loading={generateLoading}
                      />
                    ) : null}

                    {/* Hidden per requirement: Generated Outputs card */}
                    {false ? (
                      <div className="space-y-3">
                        <h3 className="text-sm font-bold text-[#032d60]">Generated Outputs</h3>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          {selectedActions.map((action) => (
                            <OutputCard
                              key={action}
                              title={action}
                              content={outputs[action] || ""}
                              regenerating={regeneratingAction === action}
                              onRegenerate={async () => {
                                setRegeneratingAction(action);
                                await handleGenerateContent([action]);
                              }}
                              onSend={() => handleOpenSendModal(action)}
                            />
                          ))}
                        </div>

                        {selectedActions.length === 0 ? (
                          <div className="rounded-lg border border-dashed border-[#dddbda] bg-white p-4 text-xs text-[#706e6b]">
                            Select one or more actions to render output cards.
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ),
              },
              {
                id: "details",
                label: "Details & Brief",
                icon: FileText,
                content: (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                        <span className="inline-flex items-center">
                          Company
                          <HelpIcon text="Enter your company or brand name as it should appear in generated content." />
                        </span>
                        <input
                          value={company}
                          onChange={(e) => setCompany(e.target.value)}
                          className="mt-1 h-8 w-full rounded-md border border-[#dddbda] bg-white px-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                        />
                      </label>

                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                        <span className="inline-flex items-center">
                          Goal
                          <HelpIcon text="Describe the outcome you want, like hiring, lead generation, or product awareness." />
                        </span>
                        <input
                          value={campaign}
                          onChange={(e) => setCampaign(e.target.value)}
                          className="mt-1 h-8 w-full rounded-md border border-[#dddbda] bg-white px-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                        />
                      </label>

                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                        <span className="inline-flex items-center">
                          Website
                          <HelpIcon text="Add your website, job post, or landing page URL for better context." />
                        </span>
                        <input
                          value={website}
                          onChange={(e) => setWebsite(e.target.value)}
                          className="mt-1 h-8 w-full rounded-md border border-[#dddbda] bg-white px-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                        />
                      </label>

                      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                        <span className="inline-flex items-center">
                          Location
                          <HelpIcon text="Enter the target city, region, or country for this campaign." />
                        </span>
                        <input
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          placeholder="e.g. Mumbai, India"
                          className="mt-1 h-8 w-full rounded-md border border-[#dddbda] bg-white px-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
                      <div className="lg:col-span-9">
                        <div
                          onFocus={() => setIsFocused(true)}
                          onBlur={(e) => {
                            if (!e.currentTarget.contains(e.relatedTarget)) {
                              setIsFocused(false);
                            }
                          }}
                          className={`rounded-md border bg-white px-3 py-2 transition ${
                            isFocused ? "border-[#0176d3] ring-1 ring-[#0176d3]/20" : "border-[#dddbda]"
                          }`}
                        >
                          <div className="mb-1 flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Description</span>
                            <span className="text-[10px] text-[#706e6b]">Campaign goals, audience & constraints</span>
                          </div>
                          <textarea
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Describe your campaign goals, audience, and constraints..."
                            rows={4}
                            className="w-full resize-none border-none bg-transparent text-xs leading-relaxed text-[#181818] outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col justify-between gap-2 lg:col-span-3">
                        <div className="flex items-center justify-between gap-2 rounded-md border border-[#dddbda] bg-[#fafaf9] px-2.5 py-2">
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">File</p>
                            <p className="truncate text-[11px] text-[#706e6b]">
                              {attachmentName ? attachmentName : "Optional brief/JD"}
                            </p>
                          </div>
                          <label
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-[#dddbda] bg-white px-2 py-1 text-[11px] font-semibold text-[#0176d3] transition hover:bg-[#f3f3f3]"
                            title="Upload file"
                          >
                            <Paperclip size={12} />
                            Upload
                            <input type="file" onChange={handleAttachmentChange} className="hidden" />
                          </label>
                        </div>

                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.stopPropagation();
                          }}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setRecordTabOverride("strategy");
                            handleAskAI();
                          }}
                          disabled={askLoading}
                          className="inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1 rounded-md border-0 bg-[#0176d3] px-3 text-xs font-semibold text-white transition hover:bg-[#014486] disabled:opacity-70"
                        >
                          {askLoading ? "Stop" : "✦ Ask AI"}
                        </button>
                      </div>
                    </div>
                  </div>
                ),
              },
              {
                id: "milestones",
                label: "Milestones",
                icon: Flag,
                count: childMilestones.length,
                content: (
                  <ChildRecordsTable
                    title="Milestones"
                    count={childMilestones.length}
                    headerAction={
                      <button
                        type="button"
                        onClick={() => setCreateMilestoneOpen(true)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#0176d3] px-3 py-1 text-xs font-semibold text-white transition hover:bg-[#014486]"
                      >
                        <Plus size={13} />
                        New Milestone
                      </button>
                    }
                    columns={[
                      {
                        key: "title",
                        label: "Milestone Title",
                        render: (m) => (
                          <Link
                            href={`/milestones/${campaignId}/${m.id}`}
                            className="font-semibold text-[#0176d3] hover:underline"
                          >
                            {m.title}
                          </Link>
                        ),
                      },
                      {
                        key: "created_at",
                        label: "Created Date",
                        render: (m) => <span className="whitespace-nowrap text-xs text-[#444444]">{formatDateTimeIST(m.created_at)}</span>,
                      },
                      {
                        key: "status",
                        label: "Status",
                        render: (m) => (
                          <span className="rounded-full border border-[#dddbda] bg-[#fafaf9] px-2 py-0.5 text-[11px] font-semibold text-[#181818]">
                            {m.status || "Not Started"}
                          </span>
                        ),
                      },
                      {
                        key: "auto_number",
                        label: "Milestone No.",
                        render: (m) => (
                          <Link
                            href={`/milestones/${campaignId}/${m.id}`}
                            className="inline-block rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                          >
                            {m.auto_number || "MS-001"}
                          </Link>
                        ),
                      },
                      {
                        key: "progress",
                        label: "Progress",
                        render: (m) => <span className="text-xs font-semibold text-[#181818]">{m.progress || 0}%</span>,
                      },
                      {
                        key: "assignee_name",
                        label: "Assignee",
                        render: (m) => <span className="text-xs text-[#444444]">{m.assignee_name || "-"}</span>,
                      },
                    ]}
                    rows={childMilestones.map((m) => ({ ...m, key: m.id }))}
                    emptyText="No milestones for this campaign yet."
                  />
                ),
              },
              {
                id: "tasks",
                label: "Tasks",
                icon: ClipboardList,
                count: childTasks.length,
                content: (
                  <ChildRecordsTable
                    title="Tasks"
                    count={childTasks.length}
                    headerAction={
                      <button
                        type="button"
                        onClick={() => setCreateTaskOpen(true)}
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
                            href={`/tasks/${encodeURIComponent(t.id)}`}
                            className="font-semibold text-[#0176d3] hover:underline"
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
                          <span className="rounded-full border border-[#dddbda] bg-[#fafaf9] px-2 py-0.5 text-[11px] font-semibold text-[#181818]">
                            {t.status || "To Do"}
                          </span>
                        ),
                      },
                      {
                        key: "auto_number",
                        label: "Task No.",
                        render: (t) => (
                          <Link
                            href={`/tasks/${encodeURIComponent(t.id)}`}
                            className="inline-block rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                          >
                            {t.auto_number || "TSK-001"}
                          </Link>
                        ),
                      },
                      {
                        key: "priority",
                        label: "Priority",
                        render: (t) => <span className="text-xs text-[#444444]">{t.priority || "Medium"}</span>,
                      },
                      {
                        key: "due_date",
                        label: "Due Date",
                        render: (t) => <span className="text-xs text-[#444444]">{formatDateOnlyIST(t.due_date)}</span>,
                      },
                    ]}
                    rows={childTasks.map((t) => ({ ...t, key: t.id }))}
                    emptyText="No tasks for this campaign yet."
                  />
                ),
              },
            ]}
          />
        </div>

        {/* Right: Miscellaneous + Parent Record Lookup */}
        <aside className="space-y-3 lg:col-span-3">
          <MiscInfoCard
            title="Miscellaneous & Record Info"
            autoNumber={campaignRecord?.auto_number || campaignRecord?.campaign_no || "C-01"}
            autoNumberLabel="Campaign Number"
            createdAt={campaignRecord?.created_at}
            updatedAt={campaignRecord?.updated_at}
            createdBy={campaignRecord?.created_by_name}
            updatedBy={campaignRecord?.last_modified_by_name}
          >
            <ParentLookupCard
              label="Parent / Owner User"
              title={campaignRecord?.created_by_name && campaignRecord.created_by_name !== "-" ? campaignRecord.created_by_name : "Workspace"}
              sublabel={company ? `Company: ${company}` : undefined}
              href={creatorLookupHref || "/campaigns"}
            />
            <ParentLookupCard
              label="Object List"
              title="All Campaigns"
              href="/campaigns"
            />
            <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
              <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-2">
                <span className="block text-[10px] font-semibold uppercase text-[#706e6b]">Milestones</span>
                <span className="text-sm font-bold text-[#181818]">{childMilestones.length}</span>
              </div>
              <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-2">
                <span className="block text-[10px] font-semibold uppercase text-[#706e6b]">Tasks</span>
                <span className="text-sm font-bold text-[#181818]">{childTasks.length}</span>
              </div>
            </div>
          </MiscInfoCard>
        </aside>
      </section>

      <SendModal open={sendModalOpen} channel={sendTarget.channel} content={sendTarget.content} campaignName={campaign} sending={sendLoading} onClose={() => setSendModalOpen(false)} onSubmit={handleSubmitSend} />
      <CreateMilestoneModal
        open={createMilestoneOpen}
        onClose={() => setCreateMilestoneOpen(false)}
        campaignId={campaignId}
        campaignName={campaignRecord?.name || campaign}
        company={company}
        website={website}
        campaignDescription={description}
        onCreated={refreshChildren}
      />
      <CreateTaskModal
        open={createTaskOpen}
        onClose={() => setCreateTaskOpen(false)}
        campaignId={campaignId}
        campaignName={campaignRecord?.name || campaign}
        company={company}
        website={website}
        campaignDescription={description}
        milestones={childMilestones}
        defaultContext={description || campaign || ""}
        onCreated={refreshChildren}
      />
    </main>
  );
}
