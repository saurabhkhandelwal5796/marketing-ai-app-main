"use client";

import { Camera } from "lucide-react";
import { instagramImageFile } from "../../lib/instagramImage";
import { composeSocialCaption } from "../../lib/socialCaption";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Eye,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { ConfirmDialog } from "../salesforce/ObjectPrimitives";
import { formatDateTimeIST } from "../../lib/objectUtils";

function LinkedInIcon({ size = 12, className = "" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
    </svg>
  );
}

const TONES = [
  "Executive & Engaging",
  "Thought Leadership",
  "Storytelling & Relatable",
  "Data-Driven B2B",
  "Short & Punchy",
];

const QUICK_REFINE_CHIPS = [
  "Make the opening hook stronger",
  "Shorten to under 120 words",
  "Add 3 crisp bullet takeaways",
  "Rewrite CTA for more comments",
  "Make tone more executive & authoritative",
];

function getStatusBadgeClass(status) {
  if (status === "Published") return "border-emerald-200 bg-emerald-50 text-[#2e844a]";
  if (status === "Scheduled") return "border-purple-200 bg-purple-50 text-purple-700";
  if (status === "Pending Approval") return "border-amber-200 bg-amber-50 text-amber-800";
  if (status === "Rejected") return "border-red-300 bg-red-50 text-[#ba0517]";
  if (status === "Finalized") return "border-blue-200 bg-[#eef4ff] text-[#0176d3]";
  if (status === "Failed") return "border-red-200 bg-red-50 text-[#ba0517]";
  return "border-[#dddbda] bg-[#fafaf9] text-[#444444]";
}

function getDefaultLocalDateTime(minutesAhead = 30) {
  const d = new Date(Date.now() + minutesAhead * 60 * 1000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return { date: `${y}-${m}-${day}`, time: `${hh}:${mm}` };
}

function getTodayDateString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function TaskPostStudio({
  task,
  currentUserName = "Marketing Team",
  initialPostId = "",
  onCountChange,
  externalPosts = null,
  externalLoadingPosts = null,
  externalLinkedinConnected = null,
  externalLinkedinName = null,
  requestedPost = null,
  requestedScheduleNonce = 0,
  onActivePostChange,
  onPostsChanged,
  onNewPost,
}) {
  const taskId = String(task?.id || "");

  const [internalPosts, setInternalPosts] = useState([]);
  const [internalLoadingPosts, setInternalLoadingPosts] = useState(true);
  const [internalLinkedinConnected, setInternalLinkedinConnected] = useState(false);
  const [internalLinkedinName, setInternalLinkedinName] = useState("");

  const posts = externalPosts !== null ? externalPosts : internalPosts;
  const loadingPosts = externalLoadingPosts !== null ? externalLoadingPosts : internalLoadingPosts;
  const defaultPlatform = task?.task_type === "Instagram Post" ? "Instagram" : "LinkedIn";
  const [platform, setPlatform] = useState(defaultPlatform);
  const [instagram, setInstagram] = useState({});
  const [currentLinkedIn, setCurrentLinkedIn] = useState(null);
  const isInstagram = platform === "Instagram";
  const PlatformIcon = isInstagram ? Camera : LinkedInIcon;
  useEffect(() => {
    let active = true;
    const refresh = () => fetch("/api/integrations/status", { cache: "no-store" })
      .then(res => res.json()).then(data => {
        if (active && data.connections) {
          setInstagram(data.connections.instagram || {});
          setCurrentLinkedIn(data.connections.linkedin);
        }
      }).catch(() => {});
    refresh();
    window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, []);
  const isLinkedInConnected =
    currentLinkedIn?.connected ?? externalLinkedinConnected ?? internalLinkedinConnected;
  const linkedName = currentLinkedIn?.displayName || externalLinkedinName || internalLinkedinName;

  const connected = isInstagram ? instagram.connected : isLinkedInConnected;
  const accountName = isInstagram ? instagram.displayName : linkedName;

  // Active post form state
  const [activePostId, setActivePostId] = useState(null);
  const [postTitle, setPostTitle] = useState("");
  const [postContent, setPostContent] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [hashtagsText, setHashtagsText] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [tone, setTone] = useState("Executive & Engaging");
  const [postStatus, setPostStatus] = useState("Draft");
  const [scheduledAt, setScheduledAt] = useState(null);
  const [publishedAt, setPublishedAt] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [reviewedByName, setReviewedByName] = useState("");
  const [approvalAction, setApprovalAction] = useState("");
  const [chatHistory, setChatHistory] = useState([]);
  const [prevContentForUndo, setPrevContentForUndo] = useState("");

  // View mode: list of posts by default -> click any record or New to open record studio
  const [studioView, setStudioView] = useState(() => (initialPostId || requestedPost ? "record" : "list"));
  const [listSearch, setListSearch] = useState("");

  // UI controls
  const [previewMode, setPreviewMode] = useState(false);
  const [autoApplyAiEdits, setAutoApplyAiEdits] = useState(true);
  const [chatInput, setChatInput] = useState("");
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [taskSummary, setTaskSummary] = useState(null);

  // Loading states
  const [summarizing, setSummarizing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [refining, setRefining] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishingNow, setPublishingNow] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const imageInputRef = useRef(null);

  // Schedule modal states
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleDate, setScheduleDate] = useState(() => getDefaultLocalDateTime(30).date);
  const [scheduleTime, setScheduleTime] = useState(() => getDefaultLocalDateTime(30).time);
  const [pendingDeleteId, setPendingDeleteId] = useState(null);

  // Feedback
  const [banner, setBanner] = useState(null); // { type: "success" | "error", text }
  const [copiedFlag, setCopiedFlag] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState({
    title: "",
    content: "",
    imageUrl: "",
    hashtagsText: "",
  });

  const loadPostIntoEditor = useCallback(
    (post) => {
      setActivePostId(post?.id || null);
      onActivePostChange?.(post?.id || null);
      if (!post) {
        setPlatform(defaultPlatform);
        const defaultTitle = (task?.title ? task.title + " — " : "") + defaultPlatform + " Post";
        setPostTitle(defaultTitle);
        setPostContent("");
        setImageUrl("");
        setHashtagsText("");
        setSavedSnapshot({ title: defaultTitle, content: "", imageUrl: "", hashtagsText: "" });
        setAiPrompt("");
        setPostStatus("Draft");
        setScheduledAt(null);
        setPublishedAt(null);
        setRejectionReason("");
        setReviewedByName("");
        setApprovalAction("");
        setChatHistory([]);
        setPrevContentForUndo("");
        return;
      }
      setPlatform(post.platform || "LinkedIn");
      const nextTitle = post.title || task?.title || (post.platform || "LinkedIn") + " Post";
      const nextContent = post.content || "";
      const nextImage = post.imageUrl || "";
      const nextTags = Array.isArray(post.hashtags) ? post.hashtags.join(" ") : "";
      setPostTitle(nextTitle);
      setPostContent(nextContent);
      setImageUrl(nextImage);
      setHashtagsText(nextTags);
      setSavedSnapshot({
        title: nextTitle,
        content: nextContent,
        imageUrl: nextImage,
        hashtagsText: nextTags,
      });
      setAiPrompt(post.aiPrompt || "");
      setPostStatus(post.status || "Draft");
      setScheduledAt(post.scheduledAt || null);
      setPublishedAt(post.publishedAt || null);
      setRejectionReason(post.rejectionReason || "");
      setReviewedByName(post.reviewedByName || "");
      setApprovalAction(post.requestedAction || "");
      setChatHistory(Array.isArray(post.chatHistory) ? post.chatHistory : []);
      setPrevContentForUndo("");
    },
    [task?.title, onActivePostChange, defaultPlatform]
  );

  const fetchPosts = useCallback(
    async ({ selectPostId = null, preserveDraftIfEmpty = false } = {}) => {
      if (!taskId) return;
      if (externalPosts !== null && onPostsChanged) {
        const list = await onPostsChanged();
        if (Array.isArray(list) && selectPostId) {
          const found = list.find((p) => p.id === selectPostId);
          if (found) loadPostIntoEditor(found);
        }
        return;
      }
      setInternalLoadingPosts(true);
      try {
        const res = await fetch(`/api/task-posts?taskId=${encodeURIComponent(taskId)}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok || data?.error) throw new Error(data?.error || "Failed to load task posts.");
        const list = Array.isArray(data.posts) ? data.posts : [];
        setInternalPosts(list);
        setInternalLinkedinConnected(Boolean(data.linkedinConnected));
        setInternalLinkedinName(data.linkedinDisplayName || "");
        onCountChange?.(list.length);

        if (selectPostId) {
          const found = list.find((p) => p.id === selectPostId);
          if (found) loadPostIntoEditor(found);
        } else if (!preserveDraftIfEmpty && initialPostId) {
          const found = list.find((p) => p.id === initialPostId);
          if (found) {
            loadPostIntoEditor(found);
            setStudioView("record");
          }
        }
      } catch (e) {
        setBanner({ type: "error", text: e?.message || "Failed to load posts for this task." });
      } finally {
        setInternalLoadingPosts(false);
      }
    },
    [taskId, externalPosts, onPostsChanged, onCountChange, loadPostIntoEditor, initialPostId]
  );

  useEffect(() => {
    if (externalPosts === null) {
      fetchPosts();
    } else if (initialPostId && externalPosts.length > 0 && !activePostId && studioView === "record") {
      const found = externalPosts.find((p) => p.id === initialPostId);
      if (found) {
        loadPostIntoEditor(found);
        setStudioView("record");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId, initialPostId, externalPosts]);

  useEffect(() => {
    if (!requestedPost) return;
    loadPostIntoEditor(requestedPost);
    setStudioView("record");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedPost?.id]);

  useEffect(() => {
    if (!requestedScheduleNonce || !requestedPost) return;
    loadPostIntoEditor(requestedPost);
    setStudioView("record");
    if (requestedPost.scheduledAt) {
      const d = new Date(requestedPost.scheduledAt);
      if (!Number.isNaN(d.getTime())) {
        setScheduleDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
        setScheduleTime(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
        setScheduleModalOpen(true);
        return;
      }
    }
    const def = getDefaultLocalDateTime(30);
    setScheduleDate(def.date);
    setScheduleTime(def.time);
    setScheduleModalOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedScheduleNonce]);

  useEffect(() => {
    const onAutoPublished = () => {
      fetchPosts({ selectPostId: postStatus === "Scheduled" ? activePostId : null, preserveDraftIfEmpty: true });
    };
    window.addEventListener("task-post-published", onAutoPublished);
    return () => window.removeEventListener("task-post-published", onAutoPublished);
  }, [fetchPosts, activePostId, postStatus]);

  const parsedHashtags = useMemo(
    () =>
      hashtagsText
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (t.startsWith("#") ? t : `#${t}`)),
    [hashtagsText]
  );

  const handleReadTaskWithAI = async () => {
    setSummarizing(true);
    setSummaryOpen(true);
    setBanner(null);
    try {
      const res = await fetch("/api/task-posts/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "summarize_task", task, platform }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to analyze task.");
      setTaskSummary(data.summary || null);
    } catch (e) {
      setBanner({ type: "error", text: e?.message || "Could not analyze task with AI." });
    } finally {
      setSummarizing(false);
    }
  };

  const handleGeneratePostWithAI = async (promptOverride = "") => {
    if (isEditorLocked) {
      setBanner({
        type: "error",
        text: isFinalized
          ? "Finalized posts are locked. Click Save Draft first to edit."
          : "This post is locked and cannot be edited.",
      });
      return;
    }
    setGenerating(true);
    setBanner(null);
    const chosenPrompt = (promptOverride || aiPrompt).trim();
    if (promptOverride) setAiPrompt(promptOverride);

    const userPromptLabel =
      chosenPrompt || `Create a ${tone} ${platform} post based on this task.`;
    const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const historyWithUser = [
      ...chatHistory,
      { role: "user", content: userPromptLabel, timestamp: nowTime },
    ];
    setChatHistory(historyWithUser);

    try {
      const res = await fetch("/api/task-posts/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform,
          mode: "generate",
          task,
          prompt: chosenPrompt,
          tone,
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to generate post.");

      if (postContent.trim()) setPrevContentForUndo(postContent);
      setPostTitle(data.title || postTitle || task?.title || `${platform} Post`);
      setPostContent(data.content || "");
      if (Array.isArray(data.hashtags) && data.hashtags.length) {
        setHashtagsText(data.hashtags.join(" "));
      }
      if (postStatus === "Published") {
        setActivePostId(null);
        setPostStatus("Draft");
        setScheduledAt(null);
      } else if (postStatus === "Finalized" || postStatus === "Scheduled") {
        setPostStatus("Draft");
        setScheduledAt(null);
      }

      setChatHistory([
        ...historyWithUser,
        {
          role: "assistant",
          content: data.note || `Drafted your ${platform} post in the studio editor. Ask me here to tweak tone, hook, length, or CTA!`,
          revisedContent: data.content || "",
          revisedTitle: data.title || "",
          hashtags: Array.isArray(data.hashtags) ? data.hashtags : [],
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      setBanner({
        type: "success",
        text: data.note || `AI generated your ${platform} post draft. Edit manually or chat with AI to refine!`,
      });
    } catch (e) {
      setBanner({ type: "error", text: e?.message || "AI generation failed." });
    } finally {
      setGenerating(false);
    }
  };

  const handleRefineChat = async (messageOverride = "") => {
    if (isEditorLocked) {
      setBanner({
        type: "error",
        text: isFinalized
          ? "Finalized posts are locked. Click Save Draft first to edit."
          : "This post is locked and cannot be edited.",
      });
      return;
    }
    const msg = (messageOverride || chatInput).trim();
    if (!msg || refining || generating) return;

    setChatInput("");
    if (!postContent.trim()) {
      await handleGeneratePostWithAI(msg);
      return;
    }

    setRefining(true);
    setBanner(null);

    const userTurn = {
      role: "user",
      content: msg,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };
    const nextHistory = [...chatHistory, userTurn];
    setChatHistory(nextHistory);

    try {
      const res = await fetch("/api/task-posts/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform,
          mode: "refine_chat",
          task,
          currentContent: postContent,
          chatMessage: msg,
          chatHistory: nextHistory,
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to refine post.");

      const assistantTurn = {
        role: "assistant",
        content: data.reply || "Here is an updated draft.",
        revisedContent: data.revisedContent || "",
        revisedTitle: data.revisedTitle || "",
        hashtags: Array.isArray(data.hashtags) ? data.hashtags : [],
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setChatHistory([...nextHistory, assistantTurn]);

      if (autoApplyAiEdits && data.revisedContent) {
        setPrevContentForUndo(postContent);
        setPostContent(data.revisedContent);
        if (data.revisedTitle && !postTitle.trim()) setPostTitle(data.revisedTitle);
        if (Array.isArray(data.hashtags) && data.hashtags.length && !hashtagsText.trim()) {
          setHashtagsText(data.hashtags.join(" "));
        }
        if (postStatus === "Finalized" || postStatus === "Scheduled") {
          setPostStatus("Draft");
          setScheduledAt(null);
        }
      }
    } catch (e) {
      setBanner({ type: "error", text: e?.message || "Could not refine post via chat." });
    } finally {
      setRefining(false);
    }
  };

  const handleImageUpload = async (file) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type || "")) {
      setBanner({ type: "error", text: "Please select a PNG, JPG, WEBP, or GIF image." });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setBanner({ type: "error", text: "Image exceeds the 10 MB upload limit." });
      return;
    }

    setUploadingImage(true);
    setBanner(null);
    try {
      const formData = new FormData();
      if (isInstagram) formData.set("platform", "instagram");
      formData.append("file", isInstagram ? await instagramImageFile(file) : file);
      const res = await fetch("/api/create-post/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data?.url) throw new Error(data?.error || "Failed to upload image.");
      setImageUrl(data.url);
      if (postStatus === "Finalized" || postStatus === "Scheduled") {
        setPostStatus("Draft");
        setScheduledAt(null);
      }
      setBanner({ type: "success", text: `Image "${file.name}" uploaded and attached to this post.` });
    } catch (e) {
      setBanner({ type: "error", text: e?.message || "Failed to upload image." });
    } finally {
      setUploadingImage(false);
    }
  };

  const persistPostState = async ({ targetStatus, nextScheduledAt = null, successText }) => {
    const trimmedContent = postContent.trim();
    if (targetStatus === "Draft" && !trimmedContent && !postTitle.trim() && !imageUrl) {
      setBanner({ type: "error", text: "Write a post title, content, or attach an image before saving a draft." });
      return null;
    }
    if ((targetStatus === "Finalized" || targetStatus === "Scheduled") && !trimmedContent) {
      setBanner({ type: "error", text: "Write or generate post content before finalizing or scheduling." });
      return null;
    }

    setSaving(true);
    setBanner(null);
    try {
      const payload = {
        taskId,
        taskAutoNumber: task?.auto_number || "",
        taskTitle: task?.title || "",
        campaignId: task?.campaign_id || null,
        milestoneId: task?.milestone_id || null,
        platform,
        title: postTitle.trim() || task?.title || `${platform} Post`,
        content: postContent,
        imageUrl,
        hashtags: parsedHashtags,
        aiPrompt,
        chatHistory,
        status: targetStatus,
        scheduledAt: nextScheduledAt,
      };

      const isUpdate = Boolean(activePostId);
      const url = isUpdate ? `/api/task-posts/${encodeURIComponent(activePostId)}` : "/api/task-posts";
      const res = await fetch(url, {
        method: isUpdate ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to save post.");

      const saved = data.post;
      setActivePostId(saved.id);
      setPostStatus(saved.status);
      setScheduledAt(saved.scheduledAt || null);
      setRejectionReason(saved.rejectionReason || "");
      setReviewedByName(saved.reviewedByName || "");
      setApprovalAction(saved.requestedAction || "");
      setSavedSnapshot({
        title: saved.title || postTitle.trim() || task?.title || `${platform} Post`,
        content: saved.content ?? postContent,
        imageUrl: saved.imageUrl ?? imageUrl,
        hashtagsText: Array.isArray(saved.hashtags) ? saved.hashtags.join(" ") : hashtagsText,
      });
      await fetchPosts({ selectPostId: saved.id, preserveDraftIfEmpty: true });
      setBanner({ type: "success", text: data?.message || successText });
      return saved;
    } catch (e) {
      setBanner({ type: "error", text: e?.message || "Failed to save post." });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleOpenScheduleModal = (postOverride = null) => {
    const effectiveContent = String(postOverride ? postOverride.content || "" : postContent || "");
    const effectiveScheduledAt = postOverride ? postOverride.scheduledAt : scheduledAt;
    if (!effectiveContent.trim()) {
      setBanner({ type: "error", text: "Add post content and finalize the post before scheduling." });
      return;
    }
    if (effectiveScheduledAt) {
      const d = new Date(effectiveScheduledAt);
      if (!Number.isNaN(d.getTime())) {
        setScheduleDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
        setScheduleTime(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
        setScheduleModalOpen(true);
        return;
      }
    }
    const def = getDefaultLocalDateTime(30);
    setScheduleDate(def.date);
    setScheduleTime(def.time);
    setScheduleModalOpen(true);
  };

  const applySchedulePreset = (preset) => {
    const now = new Date();
    let target = new Date(now.getTime() + 30 * 60000);
    if (preset === "15m") target = new Date(now.getTime() + 15 * 60000);
    else if (preset === "1h") target = new Date(now.getTime() + 60 * 60000);
    else if (preset === "tomorrow_morning") {
      target = new Date(now);
      target.setDate(target.getDate() + 1);
      target.setHours(10, 0, 0, 0);
    } else if (preset === "next_mon") {
      target = new Date(now);
      const day = target.getDay();
      const diff = day === 1 ? 7 : (8 - day) % 7 || 7;
      target.setDate(target.getDate() + diff);
      target.setHours(9, 30, 0, 0);
    }
    setScheduleDate(`${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}-${String(target.getDate()).padStart(2, "0")}`);
    setScheduleTime(`${String(target.getHours()).padStart(2, "0")}:${String(target.getMinutes()).padStart(2, "0")}`);
  };

  const handleConfirmSchedule = async (e) => {
    e.preventDefault();
    if (!scheduleDate || !scheduleTime) {
      setBanner({ type: "error", text: "Please select both date and time." });
      return;
    }
    const localDt = new Date(`${scheduleDate}T${scheduleTime}:00`);
    if (Number.isNaN(localDt.getTime()) || localDt.getTime() <= Date.now()) {
      setBanner({ type: "error", text: "Scheduled date and time must be in the future." });
      return;
    }

    const saved = await persistPostState({
      targetStatus: "Scheduled",
      nextScheduledAt: localDt.toISOString(),
      successText: `Submitted scheduled ${platform} post (${formatDateTimeIST(localDt.toISOString())}) for manager approval.`,
    });
    if (saved) setScheduleModalOpen(false);
  };

  const handlePublishNow = async (postIdOverride = null) => {
    const targetId = postIdOverride || activePostId;
    if (!postContent.trim() && !postIdOverride) {
      setBanner({ type: "error", text: "Write or generate post content first." });
      return;
    }

    setPublishingNow(true);
    setBanner(null);
    try {
      let idToPublish = targetId;
      if (!idToPublish) {
        const created = await persistPostState({
          targetStatus: "Finalized",
          successText: "Finalized post, publishing now...",
        });
        if (!created) return;
        idToPublish = created.id;
      }

      const body = postIdOverride
        ? { action: "publish_now" }
        : {
            action: "publish_now",
            title: postTitle.trim() || task?.title || `${platform} Post`,
            content: postContent,
            imageUrl,
            hashtags: parsedHashtags,
            aiPrompt,
            chatHistory,
          };

      const res = await fetch(`/api/task-posts/${encodeURIComponent(idToPublish)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || data?.error) {
        if (data?.connectRequired && data?.connectUrl) {
          setBanner({
            type: "error",
            text: `Connect your ${platform} account first to publish. Use the Connect ${platform} button below.`,
          });
          return;
        }
        throw new Error(data?.error || `Failed to publish post on ${platform}.`);
      }

      await fetchPosts({ selectPostId: data.post?.id || idToPublish, preserveDraftIfEmpty: true });
      setBanner({
        type: "success",
        text: data?.message || (data?.pendingApproval ? "Post submitted for manager approval." : `Published to ${platform} successfully!`),
      });
      if (!data?.pendingApproval) {
        window.dispatchEvent(new CustomEvent("task-post-published"));
      }
    } catch (e) {
      setBanner({ type: "error", text: e?.message || "Failed to publish post." });
    } finally {
      setPublishingNow(false);
    }
  };

  const confirmDeletePost = async () => {
    if (!pendingDeleteId) return;
    try {
      const res = await fetch(`/api/task-posts/${encodeURIComponent(pendingDeleteId)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to delete post.");
      if (activePostId === pendingDeleteId) {
        loadPostIntoEditor(null);
        setStudioView("list");
      }
      setPendingDeleteId(null);
      await fetchPosts({ preserveDraftIfEmpty: true });
      setBanner({ type: "success", text: "Post removed from this task." });
    } catch (e) {
      setBanner({ type: "error", text: e?.message || "Delete failed." });
      setPendingDeleteId(null);
    }
  };

  const copyCombinedPost = async () => {
    const full = caption;
    if (!full) return;
    try {
      await navigator.clipboard.writeText(full);
      setCopiedFlag(true);
      setTimeout(() => setCopiedFlag(false), 1500);
    } catch {}
  };

  const filteredListPosts = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return posts;
    return posts.filter(
      (p) =>
        String(p.platform || "").toLowerCase().includes(q) ||
        String(p.title || "").toLowerCase().includes(q) ||
        String(p.content || "").toLowerCase().includes(q) ||
        String(p.status || "").toLowerCase().includes(q)
    );
  }, [posts, listSearch]);

  const openPostRecord = (post) => {
    loadPostIntoEditor(post || null);
    setPreviewMode(false);
    setBanner(null);
    setStudioView("record");
  };

  const stepIndex =
    postStatus === "Published" || postStatus === "Scheduled" || postStatus === "Pending Approval"
      ? 4
      : postStatus === "Finalized"
      ? 3
      : postContent.trim()
      ? 2
      : 1;

  const isActuallyPublished = postStatus === "Published";
  const isPendingApproval = postStatus === "Pending Approval";
  const isRejected = postStatus === "Rejected";
  const isFinalized = postStatus === "Finalized";
  const isHardLocked = postStatus === "Publishing" || isActuallyPublished || isPendingApproval || isRejected;
  const isEditorLocked = isHardLocked || isFinalized;
  const hasUnsavedChanges =
    !activePostId ||
    postTitle !== savedSnapshot.title ||
    postContent !== savedSnapshot.content ||
    imageUrl !== savedSnapshot.imageUrl ||
    hashtagsText !== savedSnapshot.hashtagsText;
  const isDraftAlreadySaved = Boolean(activePostId) && postStatus === "Draft" && !hasUnsavedChanges;
  const caption = composeSocialCaption({ content: postContent, hashtags: parsedHashtags });
  const captionLength = Array.from(caption).length;
  const canSchedule =
    !isHardLocked &&
    Boolean(postContent.trim()) &&
    (isFinalized || postStatus === "Scheduled" || postStatus === "Failed");

  return (
    <div className="min-w-0 space-y-3">
      {studioView === "list" ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#dddbda] bg-white px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0A66C2] text-white">
                <CalendarClock size={14} />
              </div>
              <div className="flex items-baseline gap-2">
                <h2 className="text-sm font-bold text-[#032d60]">Posts &amp; Schedules</h2>
                <span className="text-[11px] font-medium text-[#706e6b]">({posts.length})</span>
              </div>
              {["LinkedIn", "Instagram"].map(name => {
                const ready = name === "Instagram" ? instagram.connected : isLinkedInConnected;
                return <a key={name} href={"/platform-integration?provider=" + name.toLowerCase()}
                  className={"rounded-full border px-2 py-1 text-[11px] font-semibold " +
                    (ready ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-300 text-slate-600")}>
                  {ready ? name + " connected" : "Connect " + name}
                </a>;
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative w-44 sm:w-56">
                <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#706e6b]" />
                <input
                  type="text"
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  placeholder="Search posts..."
                  className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white pl-8 pr-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                />
              </div>

              <button
                type="button"
                onClick={() => openPostRecord(null)}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white hover:bg-[#014486]"
              >
                <Plus size={13} />
                New
              </button>
            </div>
          </div>

          {banner ? (
            <div
              className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
                banner.type === "error"
                  ? "border-red-200 bg-red-50 text-[#ba0517]"
                  : "border-emerald-200 bg-emerald-50 text-[#2e844a]"
              }`}
            >
              <div className="flex items-center gap-2">
                {banner.type === "error" ? <AlertCircle size={14} /> : <CheckCircle2 size={14} />}
                <span>{banner.text}</span>
              </div>
              <button type="button" onClick={() => setBanner(null)} className="cursor-pointer opacity-70 hover:opacity-100">
                <X size={13} />
              </button>
            </div>
          ) : null}

          <div className="overflow-hidden rounded-lg border border-[#dddbda] bg-white">
            {loadingPosts && posts.length === 0 ? (
              <div className="flex items-center justify-center py-8 text-xs text-[#706e6b]">
                <Loader2 size={14} className="mr-2 animate-spin text-[#0176d3]" />
                Loading posts for this task...
              </div>
            ) : filteredListPosts.length === 0 ? (
              <div className="m-3 rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] p-8 text-center">
                <p className="text-xs font-semibold text-[#181818]">
                  {posts.length === 0 ? "No social posts created for this task yet." : "No posts match your search."}
                </p>
                <p className="mt-1 text-[11px] text-[#706e6b]">
                  Click <strong>New</strong> to draft a post manually or with AI, upload an image, and schedule or submit it for approval.
                </p>
                <button
                  type="button"
                  onClick={() => openPostRecord(null)}
                  className="mt-3 inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#0176d3] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#014486]"
                >
                  <Plus size={12} />
                  New
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="salesforce-table">
                  <thead>
                    <tr>
                      <th>Post Title</th>
                      <th>Content &amp; Visual</th>
                      <th>Status</th>
                      <th>Scheduled / Published Time</th>
                      <th>Last Updated</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredListPosts.map((p) => {
                      const canAction =
                        p.status === "Finalized" || p.status === "Scheduled" || p.status === "Failed";
                      const scheduleOrPublished =
                        p.status === "Published" && p.publishedAt
                          ? formatDateTimeIST(p.publishedAt)
                          : p.status === "Scheduled" && p.scheduledAt
                          ? formatDateTimeIST(p.scheduledAt)
                          : "—";

                      return (
                        <tr key={p.id}>
                          <td className="max-w-[200px]">
                            <button
                              type="button"
                              onClick={() => openPostRecord(p)}
                              className="line-clamp-2 cursor-pointer text-left text-xs font-semibold text-[#0176d3] hover:underline"
                            >
                              <span className="block text-[10px] font-bold uppercase text-slate-500">{p.platform} {p.accountName}</span>
                              {p.title || "Untitled Post"}
                            </button>
                          </td>
                          <td className="max-w-[280px]">
                            <div className="flex min-w-0 items-start gap-2.5">
                              {p.imageUrl ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={p.imageUrl}
                                  alt={p.title || "Post visual"}
                                  className="h-10 w-14 shrink-0 rounded border border-[#dddbda] object-cover"
                                />
                              ) : null}
                              <div className="min-w-0 flex-1">
                                <p className="line-clamp-2 text-xs text-[#444444]">
                                  {p.content || "Empty draft"}
                                </p>
                                {p.errorMessage ? (
                                  <p className="mt-0.5 truncate text-[10px] font-medium text-[#ba0517]">
                                    {p.errorMessage}
                                  </p>
                                ) : null}
                              </div>
                            </div>
                          </td>
                          <td className="whitespace-nowrap">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${getStatusBadgeClass(p.status)}`}
                            >
                              {p.status}
                            </span>
                          </td>
                          <td className="whitespace-nowrap text-xs text-[#444444]">{scheduleOrPublished}</td>
                          <td className="whitespace-nowrap text-xs text-[#706e6b]">
                            {formatDateTimeIST(p.updatedAt)}
                          </td>
                          <td className="whitespace-nowrap text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openPostRecord(p)}
                                className="cursor-pointer rounded border border-[#dddbda] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0176d3] hover:bg-[#eef4ff]"
                              >
                                Open
                              </button>
                              {canAction ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      openPostRecord(p);
                                      handleOpenScheduleModal(p);
                                    }}
                                    className="cursor-pointer rounded border border-purple-200 bg-purple-50 px-2.5 py-1 text-[11px] font-semibold text-purple-700 hover:bg-purple-100"
                                  >
                                    {p.status === "Scheduled" ? "Reschedule" : "Schedule"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={publishingNow}
                                    onClick={() => handlePublishNow(p.id)}
                                    className="cursor-pointer rounded border border-[#0A66C2] bg-[#0A66C2] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#004182] disabled:opacity-50"
                                  >
                                    Submit for approval
                                  </button>
                                </>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(p.id)}
                                className="cursor-pointer rounded border border-[#dddbda] bg-white p-1.5 text-[#706e6b] hover:text-[#ba0517]"
                                title="Delete post"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          {/* Workflow Progress & Platform Status Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#dddbda] bg-[#fafaf9] px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setStudioView("list");
                  setBanner(null);
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#747474] bg-white px-3 py-0.5 text-[11px] font-semibold text-[#0176d3] hover:bg-[#f3f3f3]"
              >
                <ArrowLeft size={11} />
                Back to Posts List
              </button>

              <label className="flex items-center gap-2 text-xs font-semibold text-[#032d60]">
                Platform
                <select value={platform} disabled={Boolean(activePostId) || saving || uploadingImage || generating || refining || publishingNow}
                  onChange={event => {
                    const next = event.target.value;
                    setBanner(null);
                    if (next === "Instagram" && imageUrl && !imageUrl.includes("/social-images/")) {
                      setBanner({ type: "error", text: "Remove the image before switching, then upload it again for Instagram." });
                      return;
                    }
                    setPostTitle(title => title.replace(new RegExp(platform + " Post$"), next + " Post"));
                    setTaskSummary(null);
                    setPlatform(next);
                  }}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1">
                  <option>LinkedIn</option>
                  <option>Instagram</option>
                </select>
              </label>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {[
                  { num: 1, label: "Understand Task" },
                  { num: 2, label: "Draft (AI / Manual)" },
                  { num: 3, label: "Finalize Post" },
                  { num: 4, label: "Schedule / Publish" },
                ].map((s, idx) => {
                  const done = stepIndex > s.num || (s.num === 4 && (postStatus === "Published" || postStatus === "Scheduled"));
                  const current = stepIndex === s.num && !done;
                  return (
                    <div key={s.num} className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-semibold ${
                          done
                            ? "border-emerald-200 bg-emerald-50 text-[#2e844a]"
                            : current
                            ? "border-[#0176d3] bg-[#eef4ff] text-[#0176d3]"
                            : "border-[#dddbda] bg-white text-[#706e6b]"
                        }`}
                      >
                        {done ? <CheckCircle2 size={11} /> : <span>{s.num}.</span>}
                        <span>{s.label}</span>
                      </span>
                      {idx < 3 ? <span className="text-[#c9c9c9]">→</span> : null}
                    </div>
                  );
                })}
              </div>
            </div>

        <div className="flex flex-wrap items-center gap-2">
          {connected ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#2e844a]">
              <PlatformIcon size={11} />
              Connected{accountName ? `: ${accountName}` : ""}
            </span>
          ) : (
            <a
              href={"/platform-integration?provider=" + platform.toLowerCase()} target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
            >
              <PlatformIcon size={11} />
              Connect {platform}
            </a>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {banner ? (
        <div
          className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
            banner.type === "error"
              ? "border-red-200 bg-red-50 text-[#ba0517]"
              : "border-emerald-200 bg-emerald-50 text-[#2e844a]"
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === "error" ? <AlertCircle size={14} /> : <CheckCircle2 size={14} />}
            <span>{banner.text}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X size={13} />
          </button>
        </div>
      ) : null}

      {/* Task Reader / AI Summary Helper */}
      <div className="rounded-lg border border-[#dddbda] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f3f3f3] bg-[#fafaf9] px-3 py-2">
          <div className="flex items-center gap-2">
            <BookOpen size={13} className="text-[#0176d3]" />
            <span className="text-xs font-bold text-[#032d60]">Task Context &amp; AI Reader</span>
            <span className="text-[11px] text-[#706e6b]">
              Read the task yourself or let AI extract key post angles
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSummaryOpen((v) => !v)}
              className="cursor-pointer rounded-full border border-[#dddbda] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#444444] hover:bg-[#f3f3f3]"
            >
              {summaryOpen ? "Hide Brief" : "View Task Brief"}
            </button>
            <button
              type="button"
              onClick={handleReadTaskWithAI}
              disabled={summarizing}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#eef4ff] px-3 py-0.5 text-[11px] font-semibold text-[#0176d3] transition hover:bg-[#0176d3] hover:text-white disabled:opacity-50"
            >
              {summarizing ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
              {summarizing ? "Reading Task..." : "Read Task with AI"}
            </button>
          </div>
        </div>

        {summaryOpen ? (
          <div className="space-y-2.5 p-3 text-xs">
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Task Description</p>
                <p className="mt-1 whitespace-pre-wrap text-xs text-[#181818]">
                  {task?.description || "No task description added yet."}
                </p>
                {task?.campaign_name ? (
                  <p className="mt-1.5 text-[11px] text-[#706e6b]">
                    Campaign: <span className="font-semibold text-[#032d60]">{task.campaign_name}</span>
                  </p>
                ) : null}
              </div>

              <div className="rounded-md border border-[#0176d3]/20 bg-[#eef4ff]/40 p-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#0176d3]">AI Task Analysis</p>
                {summarizing ? (
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-[#706e6b]">
                    <Loader2 size={12} className="animate-spin text-[#0176d3]" />
                    Reading task deliverables &amp; target angles...
                  </p>
                ) : taskSummary ? (
                  <div className="mt-1 space-y-1.5 text-xs text-[#181818]">
                    <p><span className="font-semibold text-[#032d60]">Objective:</span> {taskSummary.objective}</p>
                    <p><span className="font-semibold text-[#032d60]">Audience:</span> {taskSummary.targetAudience}</p>
                    <p><span className="font-semibold text-[#032d60]">Key Message:</span> {taskSummary.keyMessage}</p>
                  </div>
                ) : (
                  <p className="mt-1.5 text-[11px] text-[#706e6b]">
                    Click &ldquo;Read Task with AI&rdquo; to extract objective, audience, and suggested post angles.
                  </p>
                )}
              </div>
            </div>

            {Array.isArray(taskSummary?.suggestedAngles) && taskSummary.suggestedAngles.length > 0 ? (
              <div>
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                  Suggested Angles (Click to generate post)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {taskSummary.suggestedAngles.map((angle) => (
                    <button
                      key={angle}
                      type="button"
                      disabled={generating || isEditorLocked}
                      onClick={() => handleGeneratePostWithAI(`Write a ${platform} post using this angle: ${angle}`)}
                      className="cursor-pointer rounded-full border border-[#0176d3]/30 bg-white px-2.5 py-1 text-[11px] font-medium text-[#0176d3] transition hover:bg-[#0176d3] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      + {angle}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Main 2-Column Workspace: Composer (Left) + AI Chat Refiner (Right) */}
      <div className="grid min-w-0 grid-cols-1 items-stretch gap-3 lg:grid-cols-12">
        {/* Left: AI Prompt + Post Composer + Workflow Actions */}
        <div className="min-w-0 space-y-3 rounded-lg border border-[#dddbda] bg-white p-3 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f3f3f3] pb-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#032d60]">
                {platform} Post Studio
              </span>
              {loadingPosts ? <Loader2 size={12} className="animate-spin text-[#0176d3]" /> : null}
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${getStatusBadgeClass(postStatus)}`}>
                {postStatus}
              </span>
              {postStatus === "Draft" && activePostId ? (
                <span
                  className={`text-[11px] font-semibold ${
                    hasUnsavedChanges ? "text-amber-700" : "text-[#2e844a]"
                  }`}
                >
                  {hasUnsavedChanges ? "• Unsaved changes" : "✓ Saved"}
                </span>
              ) : null}
              {(postStatus === "Scheduled" || postStatus === "Pending Approval") && scheduledAt ? (
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                    postStatus === "Pending Approval" ? "text-amber-800" : "text-purple-700"
                  }`}
                >
                  <Clock size={11} />
                  {formatDateTimeIST(scheduledAt)}
                </span>
              ) : null}
              {postStatus === "Published" && publishedAt ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2e844a]">
                  <CheckCircle2 size={11} />
                  {formatDateTimeIST(publishedAt)}
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-full border border-[#dddbda] bg-[#f3f3f3] p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewMode(false)}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    !previewMode ? "bg-white text-[#0176d3] shadow-2xs" : "text-[#444444]"
                  }`}
                >
                  <Edit3 size={11} />
                  Write / Edit
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode(true)}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    previewMode ? "bg-white text-[#0176d3] shadow-2xs" : "text-[#444444]"
                  }`}
                >
                  <Eye size={11} />
                  {platform} Preview
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  loadPostIntoEditor(null);
                  setPreviewMode(false);
                  setBanner(null);
                  onNewPost?.();
                }}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-[#0176d3] px-3 text-[11px] font-semibold text-white transition hover:bg-[#014486]"
              >
                <Plus size={12} />
                New
              </button>
            </div>
          </div>

          {/* Post Title & Content / Preview */}
          {isInstagram && <div className={"text-xs " + (captionLength > 2200 ? "text-red-700" : "text-slate-600")}>
            Instagram feed · {captionLength.toLocaleString("en-US")} / 2,200 characters including hashtags · {imageUrl ? "Photo attached" : "Photo required for approval"}
          </div>}
          {previewMode ? (
            <div className="rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs">
              <div className="flex items-center gap-2.5 border-b border-[#f3f3f3] pb-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0A66C2] font-bold text-white">
                  {String(currentUserName || "M")[0].toUpperCase()}
                </div>
                <div>
                  <p className="text-xs font-bold text-[#181818]">{accountName || currentUserName}</p>
                  <p className="text-[11px] text-[#706e6b]">
                    {postStatus === "Published"
                      ? `Published on ${platform}${publishedAt ? ` · ${formatDateTimeIST(publishedAt)}` : ""}`
                      : postStatus === "Pending Approval"
                      ? "Pending Manager Approval"
                      : postStatus === "Rejected"
                      ? "Rejected by Manager (Cannot Publish)"
                      : postStatus === "Scheduled" && scheduledAt
                      ? `Scheduled · ${formatDateTimeIST(scheduledAt)}`
                      : `${platform} Feed Preview`}
                  </p>
                </div>
              </div>
              {!isInstagram && <div className="mt-3 whitespace-pre-wrap text-xs leading-relaxed text-[#181818]">
                {caption || "Your post preview will appear here…"}
              </div>}
              {imageUrl ? (
                <div className="mt-3 overflow-hidden rounded-md border border-[#dddbda] bg-[#fafaf9]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageUrl}
                    alt={postTitle || `${platform} Post Visual`}
                    className="max-h-72 w-full object-contain"
                  />
                </div>
              ) : null}
              {isInstagram && <p className="mt-3 whitespace-pre-wrap text-xs">{caption || "Your caption will appear here…"}</p>}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="space-y-1">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                  Post Title (Internal Reference)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    disabled={isEditorLocked}
                    value={postTitle}
                    onChange={(e) => setPostTitle(e.target.value)}
                    placeholder={`e.g., Diwali B2B ${platform} Post #1`}
                    className="h-8 min-w-[180px] flex-1 rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs font-medium text-[#181818] outline-none focus:border-[#0176d3] disabled:bg-[#f3f3f3]"
                  />
                  {!isEditorLocked ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <select
                        value={tone}
                        onChange={(e) => setTone(e.target.value)}
                        aria-label="AI Post Tone"
                        className="h-8 rounded-md border border-[#c9c9c9] bg-white px-2 text-[11px] font-medium text-[#181818] outline-none focus:border-[#0176d3]"
                      >
                        {TONES.map((t) => (
                          <option key={t} value={t}>
                            Tone: {t}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={generating || refining}
                        onClick={() => handleGeneratePostWithAI(chatInput.trim())}
                        className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#0176d3] px-3 text-xs font-semibold text-white transition hover:bg-[#014486] disabled:opacity-55"
                      >
                        {generating ? <Loader2 size={12} className="animate-spin" /> : <Wand2 size={12} />}
                        {generating ? "Generating..." : postContent.trim() ? "Regenerate" : "Generate Post"}
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                    Post Content (AI or Manual Edit)
                  </label>
                  <div className="flex items-center gap-2">
                    {prevContentForUndo && !isEditorLocked ? (
                      <button
                        type="button"
                        onClick={() => {
                          setPostContent(prevContentForUndo);
                          setPrevContentForUndo("");
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#0176d3] hover:underline"
                      >
                        <RotateCcw size={10} />
                        Undo AI Change
                      </button>
                    ) : null}
                    <span className={`text-[10px] font-medium ${postContent.length > 3000 ? "text-[#ba0517]" : "text-[#706e6b]"}`}>
                      {postContent.length} / 3,000 chars
                    </span>
                  </div>
                </div>
                <textarea
                  rows={10}
                  disabled={isEditorLocked}
                  value={postContent}
                  onChange={(e) => {
                    setPostContent(e.target.value);
                    if (postStatus === "Finalized" || postStatus === "Scheduled") {
                      setPostStatus("Draft");
                      setScheduledAt(null);
                    }
                  }}
                  placeholder={`Write your ${platform} post manually here, or use Chat with AI on the right to draft and refine it from this task...`}
                  className="mt-1 w-full rounded-md border border-[#c9c9c9] bg-white p-2.5 text-xs leading-relaxed text-[#181818] outline-none focus:border-[#0176d3] disabled:bg-[#f3f3f3]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                  Hashtags (Space or comma separated)
                </label>
                <input
                  type="text"
                  disabled={isEditorLocked}
                  value={hashtagsText}
                  onChange={(e) => setHashtagsText(e.target.value)}
                  placeholder="#B2BMarketing #SaaS"
                  className="mt-1 h-8 w-full rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs text-[#0176d3] outline-none focus:border-[#0176d3] disabled:bg-[#f3f3f3]"
                />
              </div>

              {/* Social Image Upload & Preview */}
              <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <ImageIcon size={13} className="text-[#0176d3]" />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#032d60]">
                      {platform} Post Image
                    </span>
                    <span className="text-[10px] text-[#706e6b]">{isInstagram ? "Required · Public JPEG, including drafts" : "Optional · PNG, JPG, WEBP, GIF"}</span>
                  </div>

                  {!isEditorLocked ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/jpg,image/webp,image/gif"
                        className="hidden"
                        onChange={(e) => {
                          handleImageUpload(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                      <button
                        type="button"
                        disabled={uploadingImage}
                        onClick={() => imageInputRef.current?.click()}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-[#747474] bg-white px-3 text-[11px] font-semibold text-[#0176d3] transition hover:bg-[#eef4ff] disabled:opacity-50"
                      >
                        {uploadingImage ? <Loader2 size={11} className="animate-spin" /> : <ImageIcon size={11} />}
                        {uploadingImage ? "Uploading..." : imageUrl ? "Replace Image" : "Upload Image"}
                      </button>
                      {imageUrl ? (
                        <button
                          type="button"
                          onClick={() => {
                            setImageUrl("");
                            if (postStatus === "Finalized" || postStatus === "Scheduled") {
                              setPostStatus("Draft");
                              setScheduledAt(null);
                            }
                          }}
                          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-red-200 bg-white px-2.5 text-[11px] font-semibold text-[#ba0517] hover:bg-red-50"
                        >
                          <X size={11} />
                          Remove
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {imageUrl ? (
                  isActuallyPublished ? (
                    <div className="mt-2 overflow-hidden rounded-md border border-[#dddbda] bg-white">
                      <div className="flex items-center justify-between border-b border-[#ecebea] bg-[#eefaf1] px-3 py-1.5">
                        <span className="text-[11px] font-bold text-[#196b2c]">
                          Posted Image on {platform}{publishedAt ? ` · ${formatDateTimeIST(publishedAt)}` : ""}
                        </span>
                        <a
                          href={imageUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-semibold text-[#0176d3] hover:underline"
                        >
                          Open Full Image ↗
                        </a>
                      </div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imageUrl}
                        alt={postTitle || `Posted ${platform} visual`}
                        className="max-h-64 w-full bg-[#fafaf9] object-contain p-2"
                      />
                    </div>
                  ) : (
                    <div className="mt-2 flex items-center gap-3 rounded border border-[#dddbda] bg-white p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imageUrl}
                        alt="Uploaded post visual"
                        className="h-16 w-24 shrink-0 rounded border border-[#dddbda] object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] font-semibold text-[#181818]">
                            Image ready for {platform}
                          </p>
                          <a
                            href={imageUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="shrink-0 text-[11px] font-semibold text-[#0176d3] hover:underline"
                          >
                            View ↗
                          </a>
                        </div>
                        <p className="truncate text-[10px] text-[#706e6b]">{imageUrl}</p>
                      </div>
                    </div>
                  )
                ) : isActuallyPublished ? (
                  <p className="mt-1.5 text-[11px] italic text-[#706e6b]">
                    Published as a text-only post (no image attached).
                  </p>
                ) : null}
              </div>

              {isFinalized ? (
                <div className="flex items-start gap-2 rounded-md border border-blue-200 bg-[#eef4ff] px-3 py-2 text-xs text-[#032d60]">
                  <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-[#0176d3]" />
                  <div>
                    <p className="font-bold">Finalized — Locked &amp; Ready to Schedule or Publish</p>
                    <p className="text-[11px] text-[#444444]">
                      Editing is locked so your post stays unchanged. Click <strong>Edit Draft</strong> below if you want to make changes first.
                    </p>
                  </div>
                </div>
              ) : null}

              {isPendingApproval ? (
                <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <Clock size={14} className="mt-0.5 shrink-0 text-amber-700" />
                  <div>
                    <p className="font-bold">Waiting for Manager Approval</p>
                    <p className="text-[11px] text-amber-800">
                      {approvalAction === "schedule" && scheduledAt
                        ? `Requested to schedule for ${formatDateTimeIST(scheduledAt)}. A manager must approve in Post for Approval before it goes live.`
                        : `Submitted for immediate publishing. A manager must approve in Post for Approval before it is posted to ${platform}.`}
                    </p>
                  </div>
                </div>
              ) : null}

              {isRejected ? (
                <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#ba0517]">
                  <AlertCircle size={14} className="mt-0.5 shrink-0" />
                  <div>
                    <p className="font-bold">
                      Rejected{reviewedByName ? ` by ${reviewedByName}` : ""} — Locked Forever
                    </p>
                    <p className="text-[11px]">
                      {rejectionReason
                        ? `Reason: ${rejectionReason}`
                        : "This post was rejected by a manager and can never be published on social media."}
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* Lifecycle Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#f3f3f3] pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={copyCombinedPost}
                disabled={!postContent.trim()}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#747474] bg-white px-3 text-xs font-semibold text-[#444444] hover:bg-[#f3f3f3] disabled:opacity-45"
              >
                {copiedFlag ? <Check size={12} className="text-[#2e844a]" /> : <Copy size={12} />}
                {copiedFlag ? "Copied" : "Copy"}
              </button>

              {isFinalized ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    persistPostState({
                      targetStatus: "Draft",
                      successText: "Moved back to Draft. Editing is now unlocked.",
                    })
                  }
                  title="Move finalized post back to Draft to unlock editing"
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[#0176d3] bg-white px-3 text-xs font-semibold text-[#0176d3] hover:bg-[#eef4ff] disabled:opacity-50"
                >
                  {saving ? <Loader2 size={12} className="animate-spin" /> : <Edit3 size={12} />}
                  Edit Draft
                </button>
              ) : !isHardLocked ? (
                <button
                  type="button"
                  disabled={saving || isDraftAlreadySaved || (!postContent.trim() && !imageUrl)}
                  onClick={() =>
                    persistPostState({
                      targetStatus: "Draft",
                      successText: "Saved post as Draft for this task.",
                    })
                  }
                  className={`inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition ${
                    isDraftAlreadySaved
                      ? "cursor-default border-emerald-200 bg-emerald-50 text-[#2e844a]"
                      : "cursor-pointer border-[#0176d3] bg-white text-[#0176d3] hover:bg-[#eef4ff] disabled:cursor-not-allowed disabled:border-[#dddbda] disabled:text-[#706e6b] disabled:opacity-60"
                  }`}
                >
                  {saving ? <Loader2 size={12} className="animate-spin" /> : isDraftAlreadySaved ? <Check size={12} /> : null}
                  {isDraftAlreadySaved ? "Draft Saved" : "Save Draft"}
                </button>
              ) : null}

              {!isFinalized && !isHardLocked ? (
                <button
                  type="button"
                  disabled={saving || !postContent.trim()}
                  onClick={() =>
                    persistPostState({
                      targetStatus: "Finalized",
                      successText: `Post finalized and locked! Ready to schedule on ${platform} or publish now.`,
                    })
                  }
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white hover:bg-[#014486] disabled:opacity-50"
                >
                  {saving ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                  Finalize Post
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {canSchedule ? (
                <>
                  <button
                    type="button"
                    disabled={saving || publishingNow || uploadingImage}
                    onClick={() => handleOpenScheduleModal()}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-purple-700 px-3.5 text-xs font-semibold text-white transition hover:bg-purple-800 disabled:opacity-50"
                  >
                    <CalendarClock size={12} />
                    {postStatus === "Scheduled" ? `Reschedule ${platform}` : `Schedule on ${platform}`}
                  </button>
                  <button
                    type="button"
                    disabled={saving || publishingNow || uploadingImage}
                    onClick={() => handlePublishNow()}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[#0A66C2] px-3.5 text-xs font-semibold text-white transition hover:bg-[#004182] disabled:opacity-50"
                  >
                    {publishingNow ? <Loader2 size={12} className="animate-spin" /> : <PlatformIcon size={12} />}
                    {publishingNow ? "Submitting..." : "Submit for approval"}
                  </button>
                </>
              ) : !isHardLocked ? (
                <span className="text-[11px] font-medium text-[#706e6b]">
                  Finalize post to submit for manager approval
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* Right: Unified Chat with AI (Draft + Refine Post) */}
        <div className="flex min-h-[420px] min-w-0 flex-col overflow-hidden rounded-lg border border-[#dddbda] bg-white lg:col-span-5 lg:h-full">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#dddbda] bg-[#fafaf9] px-3 py-2">
            <div className="flex items-center gap-1.5">
              <MessageSquare size={13} className="text-[#0176d3]" />
              <span className="text-xs font-bold uppercase tracking-wider text-[#032d60]">
                Chat with AI
              </span>
            </div>
            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#444444]">
              <input
                type="checkbox"
                checked={autoApplyAiEdits}
                onChange={(e) => setAutoApplyAiEdits(e.target.checked)}
                className="accent-[#0176d3]"
              />
              Auto-apply edits
            </label>
          </div>

          <div className="min-h-[220px] flex-1 space-y-2.5 overflow-y-auto bg-[#fafaf9]/70 p-3 lg:min-h-0 custom-sidebar-scroll">
            {chatHistory.length === 0 ? (
              <div className="space-y-2.5 py-1">
                <p className="text-xs text-[#706e6b]">
                  {postContent.trim()
                    ? "Chat with AI to adjust hook, length, bullets, tone, or CTA on your draft:"
                    : `Click Generate Post above or pick/type a prompt to draft a ${platform} post from this task:`}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(!postContent.trim()
                    ? [
                        `Draft a thought-leadership ${platform} post from this task`,
                        `Write an executive ${platform} post with 3 key takeaways`,
                        "Create a storytelling post highlighting client ROI",
                      ]
                    : QUICK_REFINE_CHIPS
                  ).map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      disabled={refining || generating || isEditorLocked}
                      onClick={() => handleRefineChat(chip)}
                      className="cursor-pointer rounded-full border border-[#dddbda] bg-white px-2.5 py-1 text-left text-[11px] font-medium text-[#181818] transition hover:border-[#0176d3] hover:bg-[#eef4ff] hover:text-[#0176d3] disabled:opacity-45"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chatHistory.map((turn, idx) => (
                <div
                  key={idx}
                  className={`rounded-lg px-3 py-2 text-xs ${
                    turn.role === "user"
                      ? "ml-6 bg-[#0176d3] text-white"
                      : "mr-4 border border-[#dddbda] bg-white text-[#181818]"
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between text-[9px] font-bold uppercase tracking-wider opacity-75">
                    <span>{turn.role === "user" ? "You" : "AI Editor"}</span>
                    <span>{turn.timestamp || ""}</span>
                  </div>
                  <p className="whitespace-pre-wrap leading-relaxed">{turn.content}</p>
                  {turn.role === "assistant" && turn.revisedContent && !isEditorLocked ? (
                    <div className="mt-2 border-t border-[#f3f3f3] pt-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPrevContentForUndo(postContent);
                          setPostContent(turn.revisedContent);
                          if (postStatus === "Finalized" || postStatus === "Scheduled") {
                            setPostStatus("Draft");
                            setScheduledAt(null);
                          }
                          setBanner({ type: "success", text: "Applied AI revision to post editor." });
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#0176d3] bg-[#eef4ff] px-2.5 py-0.5 text-[10px] font-semibold text-[#0176d3] hover:bg-[#0176d3] hover:text-white"
                      >
                        <Check size={10} />
                        Apply This Revision to Editor
                      </button>
                    </div>
                  ) : null}
                </div>
              ))
            )}
            {(refining || generating) ? (
              <div className="mr-4 flex items-center gap-2 rounded-lg border border-[#dddbda] bg-white px-3 py-2 text-xs text-[#706e6b]">
                <RefreshCw size={12} className="animate-spin text-[#0176d3]" />
                {generating ? `Generating ${platform} post...` : `Refining your ${platform} post...`}
              </div>
            ) : null}
          </div>

          {chatHistory.length > 0 && !isEditorLocked ? (
            <div className="flex shrink-0 flex-wrap gap-1 border-t border-[#f3f3f3] bg-[#fafaf9] px-2.5 py-1.5">
              {QUICK_REFINE_CHIPS.slice(0, 3).map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={refining || generating}
                  onClick={() => handleRefineChat(chip)}
                  className="cursor-pointer rounded-full border border-[#dddbda] bg-white px-2 py-0.5 text-[10px] font-medium text-[#444444] transition hover:border-[#0176d3] hover:bg-[#eef4ff] hover:text-[#0176d3] disabled:opacity-45"
                >
                  {chip}
                </button>
              ))}
            </div>
          ) : null}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleRefineChat();
            }}
            className="flex shrink-0 items-center gap-1.5 border-t border-[#dddbda] bg-white p-2.5"
          >
            <input
              type="text"
              disabled={refining || generating || isEditorLocked}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={
                isRejected
                  ? "Rejected posts are locked (click + New above to draft another post)"
                  : isPendingApproval
                  ? "Posts awaiting manager approval are locked"
                  : isFinalized
                  ? "Finalized posts are locked (click Edit Draft below to edit)"
                  : isActuallyPublished
                  ? "Published posts are locked (click + New above to draft another post)"
                  : postContent.trim()
                  ? "Ask AI to modify post (e.g., 'Add a question CTA')..."
                  : `Describe the ${platform} post you want from this task...`
              }
              className="h-8 flex-1 rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3] disabled:bg-[#f3f3f3]"
            />
            <button
              type="submit"
              disabled={refining || generating || !chatInput.trim() || isEditorLocked}
              className="inline-flex h-8 cursor-pointer items-center justify-center rounded-full bg-[#0176d3] px-3 text-white hover:bg-[#014486] disabled:opacity-45"
            >
              <Send size={12} />
            </button>
          </form>
        </div>
      </div>
        </>
      )}

      {/* Schedule Date & Time Modal */}
      {scheduleModalOpen ? (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !saving) setScheduleModalOpen(false);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#fafaf9] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <CalendarClock size={16} className="text-purple-700" />
                <h3 className="text-sm font-bold text-[#032d60]">Schedule {platform} Post</h3>
              </div>
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="cursor-pointer text-[#706e6b] hover:text-[#181818]"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleConfirmSchedule} className="space-y-3 p-4 text-xs">
              {!connected ? (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-2.5 text-amber-900">
                  <p className="font-semibold">{platform} account is not connected yet.</p>
                  <p className="mt-0.5 text-[11px]">
                    Connect your {platform} account so the scheduled post publishes automatically when the time arrives.
                  </p>
                  <a
                    href={"/platform-integration?provider=" + platform.toLowerCase()} target="_blank" rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#0A66C2] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#004182]"
                  >
                    <PlatformIcon size={11} />
                    Connect {platform} Now
                  </a>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-[#2e844a]">
                  <CheckCircle2 size={13} />
                  {platform} Connected{accountName ? ` (${accountName})` : ""} — Ready for Auto-Publish
                </div>
              )}

              <div>
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                  Quick Schedule Presets
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: "15m", label: "In 15 mins" },
                    { id: "1h", label: "In 1 hour" },
                    { id: "tomorrow_morning", label: "Tomorrow 10:00 AM" },
                    { id: "next_mon", label: "Next Mon 9:30 AM" },
                  ].map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applySchedulePreset(preset.id)}
                      className="cursor-pointer rounded-full border border-[#dddbda] bg-[#fafaf9] px-2.5 py-1 text-[11px] font-medium text-[#181818] hover:border-[#0176d3] hover:bg-[#eef4ff] hover:text-[#0176d3]"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">
                    Publish Date
                  </label>
                  <input
                    type="date"
                    required
                    min={getTodayDateString()}
                    value={scheduleDate}
                    onChange={(e) => setScheduleDate(e.target.value)}
                    className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">
                    Publish Time
                  </label>
                  <input
                    type="time"
                    required
                    value={scheduleTime}
                    onChange={(e) => setScheduleTime(e.target.value)}
                    className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                  />
                </div>
              </div>

              <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-2.5 text-[11px] text-[#444444]">
                Will publish automatically at{" "}
                <span className="font-bold text-[#032d60]">
                  {scheduleDate && scheduleTime
                    ? formatDateTimeIST(new Date(`${scheduleDate}T${scheduleTime}:00`).toISOString())
                    : "selected date & time"}
                </span>
                . Visible on Task Record, Calendar, and Create &amp; Post queue.
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[#f3f3f3] pt-3">
                <button
                  type="button"
                  onClick={() => setScheduleModalOpen(false)}
                  className="cursor-pointer rounded-full border border-[#747474] bg-white px-3.5 py-1 text-xs font-semibold text-[#444444] hover:bg-[#f3f3f3]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-purple-700 px-4 py-1 text-xs font-semibold text-white hover:bg-purple-800 disabled:opacity-50"
                >
                  <CalendarClock size={12} />
                  {saving ? "Scheduling..." : "Confirm Schedule"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingDeleteId)}
        title="Delete Task Post"
        message="Are you sure you want to delete this saved post draft/schedule from the task?"
        confirmLabel="Delete"
        tone="danger"
        onConfirm={confirmDeletePost}
        onCancel={() => setPendingDeleteId(null)}
      />
    </div>
  );
}
