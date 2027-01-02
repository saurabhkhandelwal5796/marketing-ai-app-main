"use client";

import UserWorkspace from "../../components/UserWorkspace";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  Copy,
  Edit3,
  FileDown,
  FileSpreadsheet,
  Lightbulb,
  Link2,
  MessageSquare,
  Mic,
  MicOff,
  Paperclip,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Share2,
  Sparkles,
  Star,
  Trash2,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from "lucide-react";
import Avatar from "../../components/Avatar";
import { ConfirmDialog } from "../../components/salesforce/ObjectPrimitives";
import FormattedMessage from "../../components/ai-assistant/FormattedMessage";
import {
  BriefAnalyzerView,
  COPILOT_EXPERTS,
  CopyStudioView,
  DEFAULT_STARTER_PROMPTS,
} from "../../components/ai-assistant/CopilotStudios";
import { getCurrentSessionId, getCurrentUserId } from "../../lib/getCurrentUserId";

const STORAGE_KEY = "learning_chat_threads";

function formatShortTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function AIAssistantPage() {
  return <UserWorkspace scope="learning" page={WorkspaceContent} />;
}

function WorkspaceContent({ workspace }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [campaigns, setCampaigns] = useState([]);

  // Threads state (persisted to learning_chat_threads for backwards compatibility)
  const [threads, setThreads] = useState([]);
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [searchChatQuery, setSearchChatQuery] = useState("");
  const [sidebarFilter, setSidebarFilter] = useState("all"); // all | favorites | pinned

  // Rename & delete UI states
  const [editingThreadId, setEditingThreadId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [pendingDeleteId, setPendingDeleteId] = useState(null);

  // Studio view mode: chat | studio | brief
  const [workspaceTab, setWorkspaceTab] = useState("chat");

  // Active Copilot context
  const [selectedExpertId, setSelectedExpertId] = useState(null);
  const [selectedCampaignId, setSelectedCampaignId] = useState("");
  const [attachedFile, setAttachedFile] = useState(null); // { name, content }
  const [showPromptDrawer, setShowPromptDrawer] = useState(false);

  // Chat composer & feedback states
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");
  const [toastMsg, setToastMsg] = useState("");
  const [copiedMsgKey, setCopiedMsgKey] = useState(null);
  const [speakingMsgKey, setSpeakingMsgKey] = useState(null);
  const [isListening, setIsListening] = useState(false);

  const chatFeedRef = useRef(null);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const recognitionRef = useRef(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(""), 2400);
  }, []);

  // Load user profile, active CRM campaigns, and saved chat threads on mount
  useEffect(() => {
    const fetchProfileAndCampaigns = async () => {
      try {
        const [profRes, campRes] = await Promise.all([
          fetch("/api/auth/profile"),
          fetch("/api/campaigns?limit=50"),
        ]);
        const [profData, campData] = await Promise.all([
          profRes.json().catch(() => ({})),
          campRes.json().catch(() => ({})),
        ]);
        if (profRes.ok && profData?.user) setCurrentUser(profData.user);
        if (campRes.ok && Array.isArray(campData?.campaigns)) setCampaigns(campData.campaigns);
      } catch {}
    };
    fetchProfileAndCampaigns();

    try {
      const storedThreads = workspace.getItem(STORAGE_KEY);
      if (storedThreads) {
        const parsed = JSON.parse(storedThreads);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setThreads(parsed);
          setActiveThreadId(parsed[0].id);
          return;
        }
      }
      const initialThread = {
        id: `thread-${Date.now()}`,
        title: "New B2B Strategy Chat",
        pinned: false,
        favorite: false,
        createdAt: new Date().toISOString(),
        messages: [],
      };
      setThreads([initialThread]);
      setActiveThreadId(initialThread.id);
      // Persist the new thread when the user edits it.
    } catch {}
  }, []);

  // Cleanup speech/timers on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      try {
        recognitionRef.current?.stop();
      } catch {}
    };
  }, []);

  const persistThreads = useCallback((updated) => {
    setThreads(updated);
    try {
      workspace.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {}
  }, []);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || null,
    [threads, activeThreadId]
  );

  const selectedExpert = useMemo(
    () => COPILOT_EXPERTS.find((e) => e.id === selectedExpertId) || null,
    [selectedExpertId]
  );

  const selectedCampaign = useMemo(
    () => campaigns.find((c) => c.id === selectedCampaignId) || null,
    [campaigns, selectedCampaignId]
  );

  // Auto-scroll only the inner messages feed container when messages or loading state update
  useEffect(() => {
    const feed = chatFeedRef.current;
    if (workspaceTab === "chat" && feed) {
      feed.scrollTo({ top: feed.scrollHeight, behavior: "smooth" });
    }
  }, [activeThread?.messages?.length, chatLoading, workspaceTab]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [chatInput]);

  // Thread CRUD actions
  const createNewThread = (opts = {}) => {
    const newThread = {
      id: `thread-${Date.now()}`,
      title: opts.title || "New B2B Strategy Chat",
      pinned: false,
      favorite: false,
      createdAt: new Date().toISOString(),
      messages: [],
    };
    const updated = [newThread, ...threads];
    persistThreads(updated);
    setActiveThreadId(newThread.id);
    setWorkspaceTab("chat");
    setChatError("");
    return newThread;
  };

  const confirmDeleteThread = () => {
    if (!pendingDeleteId) return;
    const updated = threads.filter((t) => t.id !== pendingDeleteId);
    persistThreads(updated);
    if (activeThreadId === pendingDeleteId) {
      setActiveThreadId(updated.length > 0 ? updated[0].id : null);
    }
    setPendingDeleteId(null);
    showToast("Conversation deleted");
  };

  const renameThread = (id, newTitle) => {
    const trimmed = String(newTitle || "").trim();
    if (!trimmed) return;
    const updated = threads.map((t) => (t.id === id ? { ...t, title: trimmed } : t));
    persistThreads(updated);
  };

  const togglePinThread = (id, e) => {
    e?.stopPropagation();
    const updated = threads.map((t) => (t.id === id ? { ...t, pinned: !t.pinned } : t));
    persistThreads(updated);
  };

  const toggleFavoriteThread = (id, e) => {
    e?.stopPropagation();
    const updated = threads.map((t) => (t.id === id ? { ...t, favorite: !t.favorite } : t));
    persistThreads(updated);
  };

  const copyMessage = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgKey(key);
      setTimeout(() => setCopiedMsgKey((curr) => (curr === key ? null : curr)), 1600);
      showToast("Copied to clipboard");
    } catch {}
  };

  const toggleSpeakMessage = (text, key) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      showToast("Speech playback is unavailable in this browser");
      return;
    }
    if (speakingMsgKey === key) {
      window.speechSynthesis.cancel();
      setSpeakingMsgKey(null);
      return;
    }
    window.speechSynthesis.cancel();
    const cleanText = String(text || "").replace(/[*#`>_]/g, "");
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.onend = () => setSpeakingMsgKey(null);
    utterance.onerror = () => setSpeakingMsgKey(null);
    setSpeakingMsgKey(key);
    window.speechSynthesis.speak(utterance);
  };

  const toggleVoiceInput = () => {
    if (typeof window === "undefined") return;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast("Voice dictation is not supported in this browser");
      return;
    }
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListening(false);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        setChatInput((prev) => (prev ? `${prev.trimEnd()} ${transcript}` : transcript));
      }
    };
    rec.onend = () => setIsListening(false);
    rec.onerror = () => {
      setIsListening(false);
      showToast("Could not capture voice input");
    };
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const handleAttachBriefFile = (file) => {
    if (!file) return;
    if (file.size > 150 * 1024) {
      setChatError("Attached brief must be under 150 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAttachedFile({
        name: file.name,
        content: String(reader.result || "").slice(0, 5000),
      });
      showToast(`Attached ${file.name}`);
    };
    reader.onerror = () => setChatError("Failed to read attached file.");
    reader.readAsText(file);
  };

  const exportChat = (thread) => {
    if (!thread || !thread.messages?.length) return;
    const text = thread.messages
      .map((m) => `[${m.timestamp || ""}] [${m.role.toUpperCase()}]\n${m.content}\n`)
      .join("\n");
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${thread.title.replace(/\s+/g, "_")}_transcript.txt`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Transcript exported");
  };

  const enhanceDraftPrompt = () => {
    const trimmed = chatInput.trim();
    if (!trimmed) {
      setChatInput("Act as a B2B SaaS growth marketer. Target audience: [ICP]. Goal: [Pipeline/Leads]. Request: ");
      textareaRef.current?.focus();
      return;
    }
    const personaName = selectedExpert ? selectedExpert.label : "senior B2B Marketing & Sales Strategist";
    const enhanced = `Act as a ${personaName}. ${trimmed}\n\nRequirements:\n- Include actionable steps and specific messaging hooks\n- Keep the tone executive, concise, and ready to execute`;
    setChatInput(enhanced);
    showToast("Prompt structured");
  };

  // Core AI Chat request (optionally creates a new thread or overrides expert from Studios)
  const handleSendChatMessage = async (overridePrompt = "", opts = {}) => {
    const rawText = (overridePrompt || chatInput).trim();
    if (!rawText || chatLoading) return;

    const expertToUse =
      (opts.expertId && COPILOT_EXPERTS.find((e) => e.id === opts.expertId)) || selectedExpert;
    if (opts.expertId) setSelectedExpertId(opts.expertId);

    // Ensure a target thread exists (or spawn a fresh one if called from Studio/empty)
    let workingThreads = [...threads];
    let targetThread = workingThreads.find((t) => t.id === activeThreadId);
    if (!targetThread || opts.forceNewThread) {
      const spawned = {
        id: `thread-${Date.now()}`,
        title: opts.titleHint || "New B2B Strategy Chat",
        pinned: false,
        favorite: false,
        createdAt: new Date().toISOString(),
        messages: [],
      };
      workingThreads = [spawned, ...workingThreads];
      targetThread = spawned;
      setActiveThreadId(spawned.id);
    }

    if (!overridePrompt) setChatInput("");
    setChatError("");
    setShowPromptDrawer(false);
    setWorkspaceTab("chat");

    // Compose enriched prompt when Campaign, Expert, or Brief file is attached
    const contextLines = [];
    if (expertToUse) contextLines.push(`[Persona: ${expertToUse.label} — ${expertToUse.framing}]`);
    if (selectedCampaign) {
      contextLines.push(
        `[CRM Campaign Context: ${selectedCampaign.name}${
          selectedCampaign.company ? `, Company: ${selectedCampaign.company}` : ""
        }${selectedCampaign.goal ? `, Goal: ${selectedCampaign.goal}` : ""}${
          selectedCampaign.status ? `, Status: ${selectedCampaign.status}` : ""
        }]`
      );
    }
    if (!overridePrompt && attachedFile?.content) {
      contextLines.push(`[Attached Brief (${attachedFile.name}):\n${attachedFile.content}\n]`);
    }

    const displayContent = rawText;
    const apiUserContent = contextLines.length ? `${contextLines.join("\n")}\n\n${rawText}` : rawText;

    const userMsg = {
      role: "user",
      content: displayContent,
      contextLabel: [
        expertToUse?.label,
        selectedCampaign ? selectedCampaign.name : null,
        !overridePrompt && attachedFile ? attachedFile.name : null,
      ]
        .filter(Boolean)
        .join(" · "),
      timestamp: new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }),
    };

    if (!overridePrompt && attachedFile) setAttachedFile(null);

    const updatedMessages = [...targetThread.messages, userMsg];
    const updatedThreads = workingThreads.map((t) => {
      if (t.id !== targetThread.id) return t;
      const nextTitle =
        opts.titleHint ||
        (t.title === "New B2B Strategy Chat"
          ? displayContent.slice(0, 32) + (displayContent.length > 32 ? "..." : "")
          : t.title);
      return { ...t, title: nextTitle, messages: updatedMessages };
    });
    persistThreads(updatedThreads);
    setChatLoading(true);

    // Non-blocking audit log write
    try {
      const currentUserId = await getCurrentUserId();
      fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: currentUserId || "anonymous",
          event_type: "action",
          page_name: "AI Assistant",
          action_name: "Sent AI Chat query",
          details: displayContent.slice(0, 100),
          session_id: getCurrentSessionId(),
        }),
      }).catch(() => {});
    } catch {}

    try {
      const apiMessages = updatedMessages.map((m, idx) => ({
        role: m.role,
        content: idx === updatedMessages.length - 1 ? apiUserContent : m.content,
      }));
      const res = await fetch("/api/learning/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: apiMessages }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Query failed");

      const assistantMsg = {
        role: "assistant",
        content: data.reply,
        timestamp: new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }),
      };

      const finalThreads = updatedThreads.map((t) =>
        t.id === targetThread.id ? { ...t, messages: [...updatedMessages, assistantMsg] } : t
      );
      persistThreads(finalThreads);
    } catch (e) {
      setChatError(e?.message || "Failed to generate AI response.");
    } finally {
      setChatLoading(false);
    }
  };

  // Regenerate the last assistant response cleanly
  const handleRegenerateResponse = async () => {
    if (chatLoading || !activeThreadId || !activeThread || activeThread.messages.length === 0) return;

    const hasUserMsg = activeThread.messages.some((m) => m.role === "user");
    if (!hasUserMsg) return;

    const updatedMessages = [...activeThread.messages];
    if (updatedMessages[updatedMessages.length - 1].role === "assistant") {
      updatedMessages.pop();
    }

    const updatedThreads = threads.map((t) =>
      t.id === activeThreadId ? { ...t, messages: updatedMessages } : t
    );
    persistThreads(updatedThreads);
    setChatError("");
    setChatLoading(true);

    try {
      const res = await fetch("/api/learning/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: updatedMessages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Regeneration failed");

      const assistantMsg = {
        role: "assistant",
        content: data.reply,
        timestamp: new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }),
      };

      const finalThreads = updatedThreads.map((t) =>
        t.id === activeThreadId ? { ...t, messages: [...updatedMessages, assistantMsg] } : t
      );
      persistThreads(finalThreads);
    } catch (e) {
      setChatError(e?.message || "Regeneration failed.");
    } finally {
      setChatLoading(false);
    }
  };

  const favoritesCount = useMemo(() => threads.filter((t) => t.favorite).length, [threads]);
  const pinnedCount = useMemo(() => threads.filter((t) => t.pinned).length, [threads]);

  const filteredThreads = useMemo(() => {
    let list = [...threads];
    if (sidebarFilter === "favorites") list = list.filter((t) => t.favorite);
    else if (sidebarFilter === "pinned") list = list.filter((t) => t.pinned);

    const q = searchChatQuery.toLowerCase().trim();
    if (q) {
      list = list.filter(
        (t) =>
          String(t.title || "").toLowerCase().includes(q) ||
          (t.messages || []).some((m) => String(m.content || "").toLowerCase().includes(q))
      );
    }

    return list.sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
  }, [threads, sidebarFilter, searchChatQuery]);

  const activeStarterPrompts = selectedExpert ? selectedExpert.prompts : DEFAULT_STARTER_PROMPTS;

  return (
    <main className="flex flex-col gap-2.5 bg-[#f3f3f3] p-2.5 font-sans text-[#181818] sm:p-3 lg:h-[calc(100vh-88px)] lg:overflow-hidden">
      {/* Salesforce Lightning Object Header */}
      <section className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#0176d3] text-white shadow-xs">
            <Sparkles size={16} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-bold tracking-tight text-[#032d60]">
                AI Assistant
              </h1>
              <span className="rounded-full bg-[#eef4ff] px-2 py-0.5 text-[10px] font-bold text-[#0176d3]">
                {threads.length} {threads.length === 1 ? "Chat" : "Chats"}
              </span>
              {selectedExpert ? (
                <span className="hidden items-center gap-1 rounded-full border border-[#0176d3]/30 bg-[#eef4ff] px-2 py-0.5 text-[10px] font-semibold text-[#0176d3] sm:inline-flex">
                  {selectedExpert.label}
                  <button
                    type="button"
                    onClick={() => setSelectedExpertId(null)}
                    className="cursor-pointer hover:text-[#032d60]"
                    title="Clear Expert"
                  >
                    <X size={10} />
                  </button>
                </span>
              ) : null}
            </div>
            <p className="truncate text-[11px] text-[#706e6b]">
              Einstein-style B2B Marketing Copilot · Strategy, Copy Studio &amp; Brief Analysis
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Studio Mode Switcher */}
          <div className="inline-flex rounded-full border border-[#dddbda] bg-[#f3f3f3] p-0.5">
            {[
              { id: "chat", label: "Copilot Chat", icon: MessageSquare },
              { id: "studio", label: "Copy Studio", icon: Wand2 },
              { id: "brief", label: "Brief Analyzer", icon: FileSpreadsheet },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = workspaceTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setWorkspaceTab(tab.id)}
                  className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${
                    isActive
                      ? "bg-[#0176d3] text-white shadow-2xs"
                      : "text-[#444444] hover:text-[#0176d3]"
                  }`}
                >
                  <Icon size={12} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => createNewThread()}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white transition hover:bg-[#014486]"
          >
            <Plus size={13} />
            New
          </button>
        </div>
      </section>

      {/* Main Split Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)]">
        {/* Left Sidebar: Conversations & Live Copilot Personas */}
        <aside className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs lg:col-span-3">
          {/* Search + Filter Tabs */}
          <div className="shrink-0 space-y-2 border-b border-[#dddbda] bg-[#fafaf9] p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#032d60]">
                Conversations
              </span>
              <span className="text-[10px] font-medium text-[#706e6b]">
                {filteredThreads.length} shown
              </span>
            </div>

            <div className="relative">
              <Search
                size={12}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#706e6b]"
              />
              <input
                type="text"
                value={searchChatQuery}
                onChange={(e) => setSearchChatQuery(e.target.value)}
                placeholder="Search conversations..."
                className="h-7 w-full rounded-md border border-[#c9c9c9] bg-white pl-7 pr-7 text-xs text-[#181818] placeholder-[#706e6b] outline-none focus:border-[#0176d3]"
              />
              {searchChatQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchChatQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-[#706e6b] hover:text-[#181818]"
                  aria-label="Clear search"
                >
                  <X size={12} />
                </button>
              ) : null}
            </div>

            <div className="flex gap-1 rounded-md bg-[#ecebea]/70 p-0.5 text-[11px] font-semibold">
              {[
                { id: "all", label: "All", count: threads.length },
                { id: "favorites", label: "Favorites", count: favoritesCount },
                { id: "pinned", label: "Pinned", count: pinnedCount },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSidebarFilter(tab.id)}
                  className={`flex-1 cursor-pointer rounded py-1 text-center transition ${
                    sidebarFilter === tab.id
                      ? "bg-white font-bold text-[#0176d3] shadow-2xs"
                      : "text-[#444444] hover:text-[#181818]"
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              ))}
            </div>
          </div>

          {/* Unified Scrollable Sidebar Body: Conversations + Live Copilot Personas */}
          <div className="min-h-0 flex-1 overflow-y-auto custom-sidebar-scroll">
            {/* Conversations List */}
            <div className="space-y-1 p-2">
            {filteredThreads.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-6 text-center">
                <MessageSquare size={20} className="mb-1 text-[#c9c9c9]" />
                <p className="text-[11px] text-[#706e6b]">No conversations match this filter</p>
              </div>
            ) : (
              filteredThreads.map((thread) => {
                const isActive = thread.id === activeThreadId && workspaceTab === "chat";
                const isEditing = thread.id === editingThreadId;
                const msgCount = thread.messages?.length || 0;

                return (
                  <div
                    key={thread.id}
                    onClick={() => {
                      if (!isEditing) {
                        setActiveThreadId(thread.id);
                        setWorkspaceTab("chat");
                        setChatError("");
                      }
                    }}
                    className={`group flex cursor-pointer items-center justify-between gap-1.5 rounded-md border-l-2 px-2 py-1.5 transition ${
                      isActive
                        ? "border-l-[#0176d3] bg-[#eef4ff] text-[#032d60]"
                        : "border-l-transparent text-[#181818] hover:bg-[#f3f3f3]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {thread.pinned ? (
                          <Pin size={11} className="shrink-0 fill-amber-500 text-amber-500" />
                        ) : thread.favorite ? (
                          <Star size={11} className="shrink-0 fill-amber-400 text-amber-400" />
                        ) : (
                          <MessageSquare size={11} className="shrink-0 text-[#706e6b]" />
                        )}

                        {isEditing ? (
                          <input
                            type="text"
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            onBlur={() => {
                              renameThread(thread.id, editingTitle);
                              setEditingThreadId(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                renameThread(thread.id, editingTitle);
                                setEditingThreadId(null);
                              } else if (e.key === "Escape") {
                                setEditingThreadId(null);
                              }
                            }}
                            autoFocus
                            onClick={(e) => e.stopPropagation()}
                            className="w-full rounded border border-[#0176d3] bg-white px-1.5 py-0.5 text-xs font-medium text-[#181818] outline-none"
                          />
                        ) : (
                          <span
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              setEditingThreadId(thread.id);
                              setEditingTitle(thread.title);
                            }}
                            className={`truncate text-xs ${isActive ? "font-bold text-[#0176d3]" : "font-medium"}`}
                          >
                            {thread.title}
                          </span>
                        )}
                      </div>

                      <div className="mt-0.5 flex items-center gap-2 pl-4 text-[10px] text-[#706e6b]">
                        <span>{formatShortTime(thread.createdAt)}</span>
                        <span>·</span>
                        <span>{msgCount} msgs</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={(e) => toggleFavoriteThread(thread.id, e)}
                        className="cursor-pointer rounded p-1 text-[#706e6b] hover:bg-white hover:text-amber-500"
                        title="Favorite"
                      >
                        <Star size={10} className={thread.favorite ? "fill-amber-400 text-amber-400" : ""} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => togglePinThread(thread.id, e)}
                        className="cursor-pointer rounded p-1 text-[#706e6b] hover:bg-white hover:text-amber-500"
                        title="Pin"
                      >
                        <Pin size={10} className={thread.pinned ? "fill-amber-500 text-amber-500" : ""} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingThreadId(thread.id);
                          setEditingTitle(thread.title);
                        }}
                        className="cursor-pointer rounded p-1 text-[#706e6b] hover:bg-white hover:text-[#0176d3]"
                        title="Rename"
                      >
                        <Edit3 size={10} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPendingDeleteId(thread.id);
                        }}
                        className="cursor-pointer rounded p-1 text-[#706e6b] hover:bg-white hover:text-[#ba0517]"
                        title="Delete"
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
            </div>

            {/* Live Copilot Personas */}
            <div className="border-t border-[#dddbda] bg-[#fafaf9] p-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#032d60]">
                Copilot Personas
              </span>
              {selectedExpertId ? (
                <button
                  type="button"
                  onClick={() => setSelectedExpertId(null)}
                  className="cursor-pointer text-[10px] font-semibold text-[#0176d3] hover:underline"
                >
                  Reset
                </button>
              ) : (
                <span className="text-[10px] text-[#706e6b]">Select to focus</span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-1">
              {COPILOT_EXPERTS.map((expert) => {
                const Icon = expert.icon;
                const isSelected = selectedExpertId === expert.id;
                return (
                  <button
                    key={expert.id}
                    type="button"
                    onClick={() => {
                      setSelectedExpertId(isSelected ? null : expert.id);
                      setWorkspaceTab("chat");
                      showToast(isSelected ? "Switched to General Copilot" : `${expert.label} activated`);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left transition ${
                      isSelected
                        ? "border-[#0176d3] bg-[#eef4ff] shadow-2xs"
                        : "border-[#dddbda] bg-white hover:border-[#0176d3]/50 hover:bg-[#f3f3f3]"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <div
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded border ${
                          isSelected
                            ? "border-[#0176d3] bg-[#0176d3] text-white"
                            : "border-[#dddbda] bg-[#fafaf9] text-[#0176d3]"
                        }`}
                      >
                        <Icon size={12} />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-semibold text-[#181818]">
                          {expert.label}
                        </p>
                        <p className="truncate text-[10px] text-[#706e6b]">{expert.desc}</p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                        isSelected
                          ? "bg-[#0176d3] text-white"
                          : "bg-[#ecebea] text-[#444444]"
                      }`}
                    >
                      {isSelected ? "Active" : expert.badge}
                    </span>
                  </button>
                );
              })}
            </div>
            </div>
          </div>
        </aside>

        {/* Right Console Pane */}
        <section className="relative flex min-h-0 flex-col overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs lg:col-span-9">
          {/* Non-blocking Floating Toast */}
          {toastMsg ? (
            <div className="pointer-events-none absolute right-3 top-12 z-30 flex items-center gap-1.5 rounded-full border border-[#0176d3]/30 bg-[#032d60] px-3 py-1 text-[11px] font-semibold text-white shadow-md">
              <Check size={12} className="text-[#4bca81]" />
              <span>{toastMsg}</span>
            </div>
          ) : null}

          {workspaceTab === "studio" ? (
            <CopyStudioView
              campaigns={campaigns}
              selectedCampaignId={selectedCampaignId}
              onSelectCampaignId={setSelectedCampaignId}
              loading={chatLoading}
              onRunPrompt={(prompt, opts) =>
                handleSendChatMessage(prompt, { ...opts, forceNewThread: true })
              }
            />
          ) : workspaceTab === "brief" ? (
            <BriefAnalyzerView
              loading={chatLoading}
              onRunPrompt={(prompt, opts) =>
                handleSendChatMessage(prompt, { ...opts, forceNewThread: true })
              }
            />
          ) : activeThread ? (
            <>
              {/* Active Thread Header & Campaign Grounding Bar */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#dddbda] bg-[#fafaf9] px-3.5 py-2">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <h2 className="truncate text-sm font-bold text-[#032d60]">{activeThread.title}</h2>
                  {selectedExpert ? (
                    <span className="hidden shrink-0 rounded-full bg-[#eef4ff] px-2 py-0.5 text-[10px] font-bold text-[#0176d3] sm:inline-block">
                      {selectedExpert.label}
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {/* Optional CRM Campaign Context Selector */}
                  <div className="relative flex items-center">
                    <Link2 size={12} className="pointer-events-none absolute left-2 text-[#0176d3]" />
                    <select
                      value={selectedCampaignId}
                      onChange={(e) => setSelectedCampaignId(e.target.value)}
                      aria-label="Campaign context"
                      className="h-7 max-w-[190px] rounded-md border border-[#c9c9c9] bg-white pl-6 pr-2 text-[11px] font-medium text-[#181818] outline-none focus:border-[#0176d3]"
                    >
                      <option value="">All Campaigns (No context)</option>
                      {campaigns.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.campaign_no ? `C-${String(c.campaign_no).padStart(3, "0")} · ` : ""}
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => toggleFavoriteThread(activeThread.id, e)}
                    className={`cursor-pointer rounded-md border p-1.5 transition ${
                      activeThread.favorite
                        ? "border-amber-300 bg-amber-50 text-amber-500"
                        : "border-[#dddbda] bg-white text-[#706e6b] hover:text-amber-500"
                    }`}
                    title="Favorite Conversation"
                  >
                    <Star size={12} className={activeThread.favorite ? "fill-amber-400" : ""} />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => togglePinThread(activeThread.id, e)}
                    className={`cursor-pointer rounded-md border p-1.5 transition ${
                      activeThread.pinned
                        ? "border-amber-300 bg-amber-50 text-amber-500"
                        : "border-[#dddbda] bg-white text-[#706e6b] hover:text-amber-500"
                    }`}
                    title="Pin Conversation"
                  >
                    <Pin size={12} className={activeThread.pinned ? "fill-amber-500" : ""} />
                  </button>
                  <button
                    type="button"
                    disabled={!activeThread.messages?.length}
                    onClick={() => exportChat(activeThread)}
                    className="cursor-pointer rounded-md border border-[#dddbda] bg-white p-1.5 text-[#706e6b] transition hover:text-[#0176d3] disabled:cursor-not-allowed disabled:opacity-45"
                    title="Export Transcript (.txt)"
                  >
                    <FileDown size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDeleteId(activeThread.id)}
                    className="cursor-pointer rounded-md border border-[#dddbda] bg-white p-1.5 text-[#706e6b] transition hover:text-[#ba0517]"
                    title="Delete Conversation"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>

              {/* Scrollable Messages Feed */}
              <div
                ref={chatFeedRef}
                className="min-h-[260px] flex-1 space-y-3 overflow-y-auto bg-[#fafaf9]/70 p-3.5 lg:min-h-0 custom-sidebar-scroll"
              >
                {activeThread.messages.length === 0 ? (
                  <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center py-4 text-center">
                    <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full border border-[#0176d3]/20 bg-[#eef4ff] text-[#0176d3]">
                      <Sparkles size={22} />
                    </div>
                    <h3 className="text-sm font-bold text-[#032d60]">
                      {selectedExpert
                        ? `${selectedExpert.label} Ready`
                        : "How can AI Copilot help with your campaign today?"}
                    </h3>
                    <p className="mt-1 max-w-md text-xs text-[#706e6b]">
                      {selectedExpert
                        ? selectedExpert.desc
                        : "Pick a quick prompt below, attach a brief, or link an active CRM campaign above."}
                    </p>

                    <div className="mt-4 grid w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {activeStarterPrompts.map((item) => (
                        <button
                          key={item.text}
                          type="button"
                          onClick={() => handleSendChatMessage(item.text)}
                          className="group flex cursor-pointer flex-col justify-between rounded-lg border border-[#dddbda] bg-white p-2.5 text-left transition hover:border-[#0176d3] hover:bg-[#eef4ff]/60"
                        >
                          <span className="mb-1 inline-block w-fit rounded bg-[#eef4ff] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#0176d3]">
                            {item.category}
                          </span>
                          <span className="text-xs font-medium leading-snug text-[#181818] group-hover:text-[#032d60]">
                            {item.text}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  activeThread.messages.map((msg, index) => {
                    const msgKey = `${activeThread.id}-${index}`;
                    const isUser = msg.role === "user";
                    const isCopied = copiedMsgKey === msgKey;
                    const isSpeaking = speakingMsgKey === msgKey;

                    return (
                      <div
                        key={msgKey}
                        className={`flex items-start gap-2.5 ${isUser ? "flex-row-reverse" : "flex-row"}`}
                      >
                        <div className="mt-0.5 shrink-0">
                          {isUser ? (
                            <Avatar
                              name={currentUser?.name || "You"}
                              imageUrl={currentUser?.avatar_url || currentUser?.image}
                              size="sm"
                            />
                          ) : (
                            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0176d3] text-white">
                              <Sparkles size={12} />
                            </div>
                          )}
                        </div>

                        <div
                          className={`group relative max-w-[84%] rounded-lg px-3.5 py-2.5 shadow-2xs ${
                            isUser
                              ? "bg-[#0176d3] text-white"
                              : "border border-[#dddbda] bg-white text-[#181818]"
                          }`}
                        >
                          <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`text-[10px] font-bold uppercase tracking-wider ${
                                  isUser ? "text-blue-100" : "text-[#032d60]"
                                }`}
                              >
                                {isUser ? currentUser?.name || "You" : "AI Copilot"}
                              </span>
                              {msg.contextLabel ? (
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[9px] font-medium ${
                                    isUser
                                      ? "bg-white/15 text-white"
                                      : "bg-[#eef4ff] text-[#0176d3]"
                                  }`}
                                >
                                  {msg.contextLabel}
                                </span>
                              ) : null}
                            </div>
                            <span className={`text-[10px] ${isUser ? "text-blue-100" : "text-[#706e6b]"}`}>
                              {msg.timestamp || ""}
                            </span>
                          </div>

                          <FormattedMessage content={msg.content} isUser={isUser} />

                          {!isUser ? (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#f3f3f3] pt-1.5">
                              <button
                                type="button"
                                onClick={() => copyMessage(msg.content, msgKey)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#dddbda] bg-[#fafaf9] px-2 py-0.5 text-[10px] font-semibold text-[#444444] transition hover:border-[#0176d3] hover:text-[#0176d3]"
                              >
                                {isCopied ? <Check size={10} className="text-[#2e844a]" /> : <Copy size={10} />}
                                {isCopied ? "Copied" : "Copy"}
                              </button>

                              <button
                                type="button"
                                onClick={() => toggleSpeakMessage(msg.content, msgKey)}
                                className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold transition ${
                                  isSpeaking
                                    ? "border-[#0176d3] bg-[#eef4ff] text-[#0176d3]"
                                    : "border-[#dddbda] bg-[#fafaf9] text-[#444444] hover:border-[#0176d3] hover:text-[#0176d3]"
                                }`}
                              >
                                {isSpeaking ? <VolumeX size={10} /> : <Volume2 size={10} />}
                                {isSpeaking ? "Stop" : "Listen"}
                              </button>

                              <Link
                                href="/create-post"
                                onClick={() => copyMessage(msg.content, msgKey)}
                                className="inline-flex items-center gap-1 rounded border border-[#dddbda] bg-[#fafaf9] px-2 py-0.5 text-[10px] font-semibold text-[#0176d3] transition hover:bg-[#eef4ff]"
                                title="Copies content & opens Create & Post"
                              >
                                <Share2 size={10} />
                                Use in Create &amp; Post
                              </Link>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })
                )}

                {chatLoading ? (
                  <div className="flex items-start gap-2.5">
                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0176d3] text-white">
                      <RefreshCw size={12} className="animate-spin" />
                    </div>
                    <div className="flex items-center gap-2 rounded-lg border border-[#dddbda] bg-white px-3.5 py-2.5 text-xs shadow-2xs">
                      <span className="font-semibold text-[#032d60]">Copilot is drafting a response...</span>
                    </div>
                  </div>
                ) : null}

                {chatError ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#ba0517]">
                    <div className="flex items-center gap-2">
                      <AlertCircle size={14} className="shrink-0" />
                      <span>{chatError}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleRegenerateResponse}
                        className="cursor-pointer rounded border border-red-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-[#ba0517] hover:bg-red-50"
                      >
                        Retry
                      </button>
                      <button
                        type="button"
                        onClick={() => setChatError("")}
                        className="cursor-pointer p-0.5 text-[#ba0517]"
                        aria-label="Dismiss error"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  </div>
                ) : null}

                <div aria-hidden="true" />
              </div>

              {/* Optional Toggleable Prompt Ideas Strip */}
              {showPromptDrawer && activeThread.messages.length > 0 ? (
                <div className="shrink-0 border-t border-[#dddbda] bg-[#fafaf9] px-3 py-2">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#032d60]">
                      Quick Follow-up Prompts
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPromptDrawer(false)}
                      className="cursor-pointer text-[#706e6b] hover:text-[#181818]"
                    >
                      <X size={12} />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "Make this shorter and punchier.",
                      "Turn this into a 5-part LinkedIn post.",
                      "Write 3 high-open-rate email subject lines for this.",
                      "Convert this into campaign milestones and tasks.",
                      ...activeStarterPrompts.slice(0, 2).map((p) => p.text),
                    ].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => {
                          setChatInput(prompt);
                          setShowPromptDrawer(false);
                          textareaRef.current?.focus();
                        }}
                        className="cursor-pointer rounded-full border border-[#dddbda] bg-white px-2.5 py-1 text-[11px] font-medium text-[#181818] transition hover:border-[#0176d3] hover:bg-[#eef4ff] hover:text-[#0176d3]"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Multi-line Copilot Composer Footer */}
              <div className="shrink-0 border-t border-[#dddbda] bg-white p-2.5">
                {/* Active Context Chips */}
                {(selectedExpert || selectedCampaign || attachedFile) ? (
                  <div className="mb-2 flex flex-wrap items-center gap-1.5">
                    {selectedExpert ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#eef4ff] px-2.5 py-0.5 text-[10px] font-semibold text-[#0176d3]">
                        Persona: {selectedExpert.label}
                        <button
                          type="button"
                          onClick={() => setSelectedExpertId(null)}
                          className="cursor-pointer hover:text-[#032d60]"
                        >
                          <X size={10} />
                        </button>
                      </span>
                    ) : null}
                    {selectedCampaign ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#dddbda] bg-[#fafaf9] px-2.5 py-0.5 text-[10px] font-semibold text-[#032d60]">
                        Campaign: {selectedCampaign.name}
                        <button
                          type="button"
                          onClick={() => setSelectedCampaignId("")}
                          className="cursor-pointer text-[#706e6b] hover:text-[#ba0517]"
                        >
                          <X size={10} />
                        </button>
                      </span>
                    ) : null}
                    {attachedFile ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#0176d3]/30 bg-[#eef4ff] px-2.5 py-0.5 text-[10px] font-semibold text-[#032d60]">
                        <Paperclip size={10} className="text-[#0176d3]" />
                        {attachedFile.name}
                        <button
                          type="button"
                          onClick={() => setAttachedFile(null)}
                          className="cursor-pointer text-[#706e6b] hover:text-[#ba0517]"
                        >
                          <X size={10} />
                        </button>
                      </span>
                    ) : null}
                  </div>
                ) : null}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendChatMessage();
                  }}
                  className="rounded-lg border border-[#c9c9c9] bg-[#fafaf9]/40 p-2 focus-within:border-[#0176d3] focus-within:bg-white"
                >
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSendChatMessage();
                      }
                    }}
                    placeholder="Ask AI Copilot anything... (Enter to send, Shift+Enter for new line)"
                    disabled={chatLoading}
                    className="max-h-32 w-full resize-none bg-transparent text-xs leading-relaxed text-[#181818] placeholder-[#706e6b] outline-none disabled:opacity-50"
                  />

                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#ecebea] pt-1.5">
                    <div className="flex flex-wrap items-center gap-1">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".txt,.md,.csv,.json"
                        className="hidden"
                        onChange={(e) => {
                          handleAttachBriefFile(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[#444444] transition hover:bg-[#f3f3f3] hover:text-[#0176d3]"
                        title="Attach brief or CSV context"
                      >
                        <Paperclip size={12} />
                        <span className="hidden sm:inline">Attach Brief</span>
                      </button>

                      <button
                        type="button"
                        onClick={toggleVoiceInput}
                        className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] font-medium transition ${
                          isListening
                            ? "bg-red-50 text-[#ba0517]"
                            : "text-[#444444] hover:bg-[#f3f3f3] hover:text-[#0176d3]"
                        }`}
                        title={isListening ? "Stop voice dictation" : "Dictate prompt by voice"}
                      >
                        {isListening ? <MicOff size={12} /> : <Mic size={12} />}
                        <span className="hidden sm:inline">{isListening ? "Listening..." : "Voice"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={enhanceDraftPrompt}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[#444444] transition hover:bg-[#f3f3f3] hover:text-[#0176d3]"
                        title="Structure draft into an expert prompt"
                      >
                        <Wand2 size={12} />
                        <span className="hidden sm:inline">Enhance</span>
                      </button>

                      {activeThread.messages.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setShowPromptDrawer((v) => !v)}
                          className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] font-medium transition ${
                            showPromptDrawer
                              ? "bg-[#eef4ff] text-[#0176d3]"
                              : "text-[#444444] hover:bg-[#f3f3f3] hover:text-[#0176d3]"
                          }`}
                        >
                          <Lightbulb size={12} />
                          <span className="hidden sm:inline">Prompts</span>
                        </button>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {activeThread.messages.length > 0 ? (
                        <button
                          type="button"
                          onClick={handleRegenerateResponse}
                          disabled={chatLoading}
                          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-[#747474] bg-white px-2.5 text-[11px] font-semibold text-[#444444] transition hover:bg-[#f3f3f3] hover:text-[#0176d3] disabled:opacity-50"
                          title="Regenerate Last Response"
                        >
                          <RotateCcw size={11} />
                          <span className="hidden sm:inline">Regenerate</span>
                        </button>
                      ) : null}

                      <button
                        type="submit"
                        disabled={chatLoading || !chatInput.trim()}
                        className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white transition hover:bg-[#014486] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Send size={12} />
                        <span>Send</span>
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <Sparkles size={28} className="mb-2 text-[#0176d3]" />
              <p className="text-sm font-bold text-[#032d60]">No Active Conversation</p>
              <p className="mt-1 text-xs text-[#706e6b]">
                Select a conversation on the left or start a fresh thread.
              </p>
              <button
                type="button"
                onClick={() => createNewThread()}
                className="mt-4 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[#0176d3] px-4 text-xs font-semibold text-white transition hover:bg-[#014486]"
              >
                <Plus size={13} />
                New Conversation
              </button>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDeleteId)}
        title="Delete Conversation"
        message="This will permanently delete this AI Assistant thread from your local history. Do you want to continue?"
        confirmLabel="Delete"
        tone="danger"
        onConfirm={confirmDeleteThread}
        onCancel={() => setPendingDeleteId(null)}
      />
    </main>
  );
}
