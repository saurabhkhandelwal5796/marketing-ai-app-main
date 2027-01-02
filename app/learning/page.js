"use client";

import UserWorkspace from "../../components/UserWorkspace";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  GraduationCap,
  RefreshCw,
  Sparkles,
  Video,
  X,
  Bookmark,
  Clock,
  Flame,
  Award,
  CheckCircle2,
  PlayCircle,
  TrendingUp,
  RotateCcw,
  User,
  Users,
  Pin,
  Copy,
  FileText,
  Trash2,
  Edit3,
  Send
} from "lucide-react";
import { getCurrentSessionId, getCurrentUserId } from "../../lib/getCurrentUserId";

// Calendar days difference utility
const getCalendarDaysDiff = (d1, d2) => {
  const date1 = new Date(d1.toDateString ? d1.toDateString() : d1);
  const date2 = new Date(d2.toDateString ? d2.toDateString() : d2);
  date1.setHours(0, 0, 0, 0);
  date2.setHours(0, 0, 0, 0);
  const diffTime = date2.getTime() - date1.getTime();
  return Math.round(diffTime / (1000 * 60 * 60 * 24));
};

function getYouTubeId(url) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes("youtu.be")) return parsed.pathname.replace("/", "").split("/")[0];
    if (parsed.hostname.includes("youtube.com")) {
      const vParam = parsed.searchParams.get("v");
      if (vParam) return vParam;
      const parts = parsed.pathname.split("/").filter(Boolean);
      if ((parts[0] === "shorts" || parts[0] === "embed") && parts[1]) return parts[1];
    }
  } catch {
    return "";
  }
  return "";
}

function getGreetingPrefix() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

function getDomain(url) {
  try {
    return new URL(url).hostname.replace("www.", "");
  } catch {
    return "";
  }
}

function svgThumbnail(item, variant) {
  const title = String(item?.title || "").slice(0, 48);
  const domain = getDomain(item?.url || "") || "resource";
  const accent = variant === "blog" || variant === "article" ? "#4f46e5" : "#2563eb";
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='640' height='360'>
    <rect width='100%' height='100%' fill='#f8fafc'/>
    <rect x='16' y='16' width='608' height='328' rx='12' fill='white' stroke='#e2e8f0' stroke-width='2'/>
    <text x='40' y='70' fill='${accent}' font-size='20' font-family='Arial' font-weight='800'>${domain}</text>
    <text x='40' y='120' fill='#111827' font-size='26' font-family='Arial' font-weight='700'>${title.replace(/&/g, "&amp;")}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function getCardImage(item, variant) {
  if (variant === "video" || item.type === "video") {
    const videoId = getYouTubeId(item.url);
    return videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : "";
  }
  return svgThumbnail(item, variant);
}

// Lookup Level Info from XP
const getLevelInfo = (xp) => {
  if (xp < 1000) {
    return { level: 1, title: "B2B Novice", nextThreshold: 1000, progress: Math.min(100, Math.round((xp / 1000) * 100)) };
  }
  if (xp < 2500) {
    return { level: 2, title: "B2B Specialist", nextThreshold: 2500, progress: Math.min(100, Math.round(((xp - 1000) / 1500) * 100)) };
  }
  if (xp < 5000) {
    return { level: 3, title: "B2B Strategist", nextThreshold: 5000, progress: Math.min(100, Math.round(((xp - 2500) / 2500) * 100)) };
  }
  return { level: 4, title: "Growth Marketing Expert", nextThreshold: 10000, progress: Math.min(100, Math.round(((xp - 5000) / 5000) * 100)) };
};

// Calculate block character progress bar dynamically
const calculateBlockBar = (progressPct) => {
  const totalBlocks = 10;
  const filledBlocks = Math.round((progressPct / 100) * totalBlocks);
  const emptyBlocks = totalBlocks - filledBlocks;
  return "█".repeat(filledBlocks) + "░".repeat(emptyBlocks) + ` ${progressPct}%`;
};

export default function LearningPage() {
  return <UserWorkspace scope="learning" page={WorkspaceContent} />;
}

function WorkspaceContent({ workspace }) {
  const [currentUser, setCurrentUser] = useState(null);
  
  // Real Database Records States (derived from audit logs)
  const [userLogs, setUserLogs] = useState([]);
  const [allUsersCount, setAllUsersCount] = useState(0);
  const [usersList, setUsersList] = useState([]);
  const [teamLogsSummary, setTeamLogsSummary] = useState([]);
  const [logsLoading, setLogsLoading] = useState(true);

  // Recommendations loaded dynamically via APIs
  const [recommendedVideos, setRecommendedVideos] = useState([]);
  const [videosLoading, setVideosLoading] = useState(true);
  const [recommendedArticles, setRecommendedArticles] = useState([]);
  const [articlesLoading, setArticlesLoading] = useState(true);

  // Active playing video modals
  const [activeVideo, setActiveVideo] = useState(null);
  const [showMiniPlayer, setShowMiniPlayer] = useState(false);
  const [miniPlayerVideo, setMiniPlayerVideo] = useState(null);

  // Navigation tabs (portal | dashboard | team)
  const [activeTab, setActiveTab] = useState("portal");

  // Portal lists, filters, bookmarks, history
  const [selectedVideoTab, setSelectedVideoTab] = useState("All");
  const [bookmarks, setBookmarks] = useState([]);
  const [historyList, setHistoryList] = useState([]);
  const [claimedCert, setClaimedCert] = useState(null);
  const [toastMsg, setToastMsg] = useState("");

  // AI Assistant state
  const [threads, setThreads] = useState([]);
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [searchChatQuery, setSearchChatQuery] = useState("");
  const [editingThreadId, setEditingThreadId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");

  const videoRailRef = useRef(null);
  const assistantChatBottomRef = useRef(null);
  const activeThread = threads.find((t) => t.id === activeThreadId) || null;

  // Fetch all real database records
  const fetchRealData = useCallback(async () => {
    try {
      // 1. Fetch current profile
      const profileRes = await fetch("/api/auth/profile");
      const profileData = await profileRes.json();
      if (profileRes.ok && profileData?.user) {
        setCurrentUser(profileData.user);
      }

      // 2. Fetch active user's audit logs
      const auditRes = await fetch("/api/audit?limit=200");
      const auditData = await auditRes.json();
      if (auditRes.ok && Array.isArray(auditData.records)) {
        setUserLogs(auditData.records);
      }

      // 3. Fetch users list
      const usersRes = await fetch("/api/users?pageSize=50");
      const usersData = await usersRes.json();
      if (usersRes.ok && Array.isArray(usersData.users)) {
        setUsersList(usersData.users);
        setAllUsersCount(usersData.count || usersData.users.length);
      }

      // 4. Fetch team activity summaries (if admin)
      const summaryRes = await fetch("/api/audit?summary=true&days=30");
      const summaryData = await summaryRes.json();
      if (summaryRes.ok && Array.isArray(summaryData.userSummaries)) {
        setTeamLogsSummary(summaryData.userSummaries);
      }
    } catch (e) {
      console.error("Failed to load real database records:", e);
    } finally {
      setLogsLoading(false);
    }
  }, []);

  // Fetch Dynamic Recommended Articles (Verified URLs)
  const fetchArticles = useCallback(async () => {
    setArticlesLoading(true);
    try {
      const res = await fetch("/api/learning/resources");
      const data = await res.json();
      if (res.ok && Array.isArray(data.articles)) {
        setRecommendedArticles(data.articles);
      } else {
        setRecommendedArticles([]);
      }
    } catch {
      setRecommendedArticles([]);
    } finally {
      setArticlesLoading(false);
    }
  }, []);

  // Fetch Dynamic Recommended Videos (YouTube Search Scraper results)
  const fetchVideos = useCallback(async () => {
    setVideosLoading(true);
    try {
      const cat = selectedVideoTab === "All" ? "B2B Marketing" : selectedVideoTab;
      const res = await fetch(`/api/learning/youtube?category=${encodeURIComponent(cat)}`);
      const data = await res.json();
      if (res.ok && Array.isArray(data.videos)) {
        setRecommendedVideos(data.videos);
      } else {
        setRecommendedVideos([]);
      }
    } catch {
      setRecommendedVideos([]);
    } finally {
      setVideosLoading(false);
    }
  }, [selectedVideoTab]);

  // Initial mount load
  useEffect(() => {
    fetchRealData();
    fetchArticles();
  }, [fetchRealData, fetchArticles]);

  // Refetch videos when category tab switches
  useEffect(() => {
    fetchVideos();
  }, [fetchVideos]);

  // Load local state bookmarks, history list, chats on mount
  useEffect(() => {
    try {
      const storedBookmarks = workspace.getItem("learning_bookmarks");
      if (storedBookmarks) setBookmarks(JSON.parse(storedBookmarks));

      const storedHistory = workspace.getItem("learning_history");
      if (storedHistory) setHistoryList(JSON.parse(storedHistory));

      const storedThreads = workspace.getItem("learning_chat_threads");
      if (storedThreads) {
        const parsedThreads = JSON.parse(storedThreads);
        if (Array.isArray(parsedThreads)) {
          setThreads(parsedThreads);
          if (parsedThreads.length > 0) setActiveThreadId(parsedThreads[0].id);
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!toastMsg) return undefined;
    const t = window.setTimeout(() => setToastMsg(""), 3500);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    assistantChatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeThread?.messages?.length, chatLoading]);

  // Real-time time spent tracking interval (POSTs 10-second ticks to the database audit log)
  const postTimeSpentTick = useCallback(async () => {
    try {
      const currentUserId = await getCurrentUserId();
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: currentUserId || "anonymous",
          event_type: "page_visit",
          page_name: "Learning",
          time_spent_ms: 10000,
          session_id: getCurrentSessionId()
        })
      });
      if (res.ok) {
        // Refresh local userLogs list to sync state in real-time
        const auditRes = await fetch("/api/audit?limit=200");
        const auditData = await auditRes.json();
        if (auditRes.ok && Array.isArray(auditData.records)) {
          setUserLogs(auditData.records);
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      postTimeSpentTick();
    }, 10000);
    return () => clearInterval(timer);
  }, [postTimeSpentTick]);



  // Real Database-Derived Calculations
  const getTodayLogs = () => {
    const startOfToday = new Date();
    startOfToday.setHours(0,0,0,0);
    return userLogs.filter(r => new Date(r.created_at) >= startOfToday);
  };

  const todayLogs = getTodayLogs();

  // 1. Today's Minutes Learned
  const todayVisitLogs = todayLogs.filter(r => r.event_type === "page_visit" && r.page_name === "Learning" && r.time_spent_ms);
  const todayTimeSpentMs = todayVisitLogs.reduce((acc, r) => acc + (r.time_spent_ms || 0), 0);
  const todayMinutes = Math.round(todayTimeSpentMs / 60000);

  // 2. Today's Completed Videos
  const todayVideosLogs = todayLogs.filter(r => r.event_type === "action" && r.action_name === "Started Learning Video");
  const todayVideosCount = new Set(todayVideosLogs.map(r => r.details || "")).size;

  // 3. Today's Completed Articles
  const todayArticlesLogs = todayLogs.filter(r => r.event_type === "action" && r.action_name === "Opened Article");
  const todayArticlesCount = new Set(todayArticlesLogs.map(r => r.details || "")).size;

  // Daily target bounds
  const timeProgress = Math.min(100, Math.round((todayMinutes / 30) * 100));
  const articlesProgress = Math.min(100, Math.round((todayArticlesCount / 3) * 100));
  const videosProgress = Math.min(100, Math.round((todayVideosCount / 1) * 100));
  const averageCompletion = Math.round((timeProgress + articlesProgress + videosProgress) / 3);

  // Daily Goal Completion Trigger
  useEffect(() => {
    if (timeProgress >= 100 && articlesProgress >= 100 && videosProgress >= 100) {
      const todayStr = new Date().toDateString();
      try {
        const claimedDate = workspace.getItem("learning_daily_goal_claimed_date");
        if (claimedDate !== todayStr) {
          workspace.setItem("learning_daily_goal_claimed_date", todayStr);
          
          // Log daily goal completion to database
          (async () => {
            const currentUserId = await getCurrentUserId();
            await fetch("/api/audit", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                user_id: currentUserId || "anonymous",
                event_type: "action",
                page_name: "Learning",
                action_name: "Completed Learning Goal",
                details: "Achieved daily target: 30m time, 3 articles read, 1 video watched",
                session_id: getCurrentSessionId()
              })
            });
            fetchRealData();
          })();
          setToastMsg("🎉 Daily Goal Achieved! +200 XP awarded!");
        }
      } catch {}
    }
  }, [timeProgress, articlesProgress, videosProgress, fetchRealData]);

  // 4. Cumulative Database Stats
  const getCumulativeStats = () => {
    // Total Videos Watched
    const videoLogs = userLogs.filter(r => r.event_type === "action" && r.action_name === "Started Learning Video");
    const totalVideos = new Set(videoLogs.map(r => r.details || "")).size;

    // Total Articles Opened
    const articleLogs = userLogs.filter(r => r.event_type === "action" && r.action_name === "Opened Article");
    const totalArticles = new Set(articleLogs.map(r => r.details || "")).size;

    // Total Minutes Learned
    const visitLogs = userLogs.filter(r => r.event_type === "page_visit" && r.page_name === "Learning" && r.time_spent_ms);
    const totalTimeMs = visitLogs.reduce((acc, r) => acc + (r.time_spent_ms || 0), 0);
    const totalMinutes = Math.round(totalTimeMs / 60000);

    // Last Activity Date
    const learningLogs = userLogs.filter(r => r.page_name === "Learning");
    const lastActivityDate = learningLogs.length > 0
      ? new Date(learningLogs[0].created_at).toLocaleDateString()
      : "No activity recorded";

    // Streak Days consecutive visit check
    const calculateStreak = () => {
      const learningVisits = userLogs.filter(r => r.page_name === "Learning" && r.event_type === "page_visit");
      if (learningVisits.length === 0) return 0;
      
      const dates = [...new Set(learningVisits.map(r => new Date(r.created_at).toDateString()))]
        .map(d => new Date(d))
        .sort((a, b) => b - a);

      let streak = 0;
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const diffToLatest = getCalendarDaysDiff(dates[0], today);
      if (diffToLatest > 1) return 0; // Streak broken

      streak = 1;
      for (let i = 0; i < dates.length - 1; i++) {
        const diff = getCalendarDaysDiff(dates[i + 1], dates[i]);
        if (diff === 1) {
          streak++;
        } else if (diff > 1) {
          break;
        }
      }
      return streak;
    };

    const streakDays = calculateStreak();

    // XP calculation strictly from database logs
    const calculateXp = () => {
      let xp = 0;
      
      // 10 XP per minute
      xp += totalMinutes * 10;
      // 100 XP per unique video played
      xp += totalVideos * 100;
      // 50 XP per unique article opened
      xp += totalArticles * 50;
      // 20 XP per chat query
      const chatLogs = userLogs.filter(r => r.action_name === "Sent AI Chat query");
      xp += chatLogs.length * 20;

      // 200 XP daily goal completion bonus count
      const goalLogs = userLogs.filter(r => r.action_name === "Completed Learning Goal");
      xp += goalLogs.length * 200;

      return xp;
    };

    const xp = calculateXp();

    return { totalVideos, totalArticles, totalMinutes, lastActivityDate, streakDays, xp };
  };

  const dbStats = getCumulativeStats();

  // 5. Dynamic Badge Locker (checks database log milestones)
  const getBadgesState = () => {
    const chatLogs = userLogs.filter(r => r.action_name === "Sent AI Chat query");
    const allOpenedItems = [...new Set([
      ...userLogs.filter(r => r.event_type === "action" && r.action_name === "Started Learning Video").map(r => r.details || ""),
      ...userLogs.filter(r => r.event_type === "action" && r.action_name === "Opened Article").map(r => r.details || "")
    ])];

    const marketingExpert = dbStats.totalArticles >= 5;
    const salesChampion = dbStats.totalVideos >= 5;
    const aiMaster = chatLogs.length >= 5;
    
    const linkedinCount = allOpenedItems.filter(title => (title || "").toLowerCase().includes("linkedin")).length;
    const linkedinPro = linkedinCount >= 3;

    const starterChips = [
      "Generate a cold email for real estate.",
      "Explain B2B lead generation.",
      "Create 10 LinkedIn outreach messages.",
      "Generate a B2B cold call script.",
      "Generate 5 SaaS campaign ideas.",
      "Generate 10 blog content ideas."
    ];
    const customChatsCount = chatLogs.filter(r => !starterChips.includes(r.details || "")).length;
    const promptEngineer = customChatsCount >= 3;

    return [
      { key: "marketing", title: "Marketing Expert", description: "Read 5 marketing resources", unlocked: marketingExpert, icon: "🎯" },
      { key: "sales", title: "Sales Champion", description: "Watch 5 B2B tutorials", unlocked: salesChampion, icon: "🏆" },
      { key: "ai", title: "AI Master", description: "Query Assistant 5 times", unlocked: aiMaster, icon: "⚡" },
      { key: "linkedin", title: "LinkedIn Pro", description: "Study 3 LinkedIn resources", unlocked: linkedinPro, icon: "💼" },
      { key: "prompt", title: "Prompt Engineer", description: "Submit 3 custom prompts", unlocked: promptEngineer, icon: "✍️" }
    ];
  };

  const badgesList = getBadgesState();
  const unlockedBadgesCount = badgesList.filter(b => b.unlocked).length;

  // 6. Dynamic Syllabus Credentials (checks database log milestones)
  const getCertificationsState = () => {
    const marketingCert = dbStats.totalArticles >= 3 && dbStats.totalVideos >= 2;
    const salesCert = dbStats.totalVideos >= 4 && dbStats.totalArticles >= 2;
    
    const promptEngineerUnlocked = badgesList.find(b => b.key === "prompt")?.unlocked || false;
    const aiCert = dbStats.totalVideos >= 1 && promptEngineerUnlocked;

    return [
      {
        id: "cert-marketing",
        title: "B2B Growth Marketing Specialist",
        description: "Credentials in B2B content positioning, lead loops, and growth hacking campaigns.",
        progress: Math.min(100, Math.round(((dbStats.totalArticles / 3) * 0.5 + (dbStats.totalVideos / 2) * 0.5) * 100)),
        unlocked: marketingCert,
        criteria: "Read 3 articles & Watch 2 videos"
      },
      {
        id: "cert-sales",
        title: "Inbound Sales Associate",
        description: "Credentials in sales discovery frameworks, pipeline, and objection handling.",
        progress: Math.min(100, Math.round(((dbStats.totalVideos / 4) * 0.6 + (dbStats.totalArticles / 2) * 0.4) * 100)),
        unlocked: salesCert,
        criteria: "Watch 4 videos & Read 2 articles"
      },
      {
        id: "cert-ai",
        title: "AI Prospecting Professional",
        description: "Credentials in prompt engineering, automated lead scraping, and script generation workflows.",
        progress: aiCert ? 100 : Math.min(99, Math.round(((dbStats.totalVideos / 1) * 0.4 + (promptEngineerUnlocked ? 1 : 0) * 0.6) * 100)),
        unlocked: aiCert,
        criteria: "Watch 1 video & Unlock Prompt Engineer badge"
      }
    ];
  };

  const certificationsList = getCertificationsState();
  const levelInfo = getLevelInfo(dbStats.xp);

  // 7. Team Leaderboard list mapped strictly from database Users & Summaries
  const getRealTeamMembers = () => {
    if (allUsersCount <= 1) return [];

    return usersList.map(u => {
      const summary = teamLogsSummary.find(s => s.user.id === u.id) || { timeSpentMsToday: 0, actionsToday: 0 };
      const minutes = Math.round(summary.timeSpentMsToday / 60000);
      const calculatedXp = (minutes * 10) + (summary.actionsToday * 50);

      return {
        name: u.name || "User",
        xp: u.id === currentUser?.id ? dbStats.xp : calculatedXp,
        streak: u.id === currentUser?.id ? dbStats.streakDays : (calculatedXp > 0 ? 1 : 0),
        avatar: (u.name || "U").slice(0, 2).toUpperCase(),
        badges: u.id === currentUser?.id ? badgesList.filter(b => b.unlocked).map(b => b.key) : [],
        isUser: u.id === currentUser?.id
      };
    }).sort((a, b) => b.xp - a.xp);
  };

  const teamMembers = getRealTeamMembers();

  // 8. Weekly report breakdown dynamically from user's logs (last 7 days)
  const getWeeklyReportData = () => {
    const days = [];
    const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toDateString();
      
      const dayLogs = userLogs.filter(r => new Date(r.created_at).toDateString() === dateStr);
      const dayVisitLogs = dayLogs.filter(r => r.event_type === "page_visit" && r.page_name === "Learning" && r.time_spent_ms);
      const dayTimeMs = dayVisitLogs.reduce((acc, r) => acc + (r.time_spent_ms || 0), 0);
      
      days.push({
        label: weekdays[d.getDay()],
        dateLabel: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
        minutes: Math.round(dayTimeMs / 60000),
      });
    }
    return days;
  };

  const weeklyData = getWeeklyReportData();

  // 9. Monthly report breakdown dynamically from user's logs (last 28 days)
  const getMonthlyReportData = () => {
    const weeks = [
      { label: "Week 1 (1-7 days ago)", minutes: 0 },
      { label: "Week 2 (8-14 days ago)", minutes: 0 },
      { label: "Week 3 (15-21 days ago)", minutes: 0 },
      { label: "Week 4 (22-28 days ago)", minutes: 0 }
    ];

    userLogs.forEach(log => {
      if (log.event_type !== "page_visit" || log.page_name !== "Learning" || !log.time_spent_ms) return;
      const logDate = new Date(log.created_at);
      const today = new Date();
      const diffDays = getCalendarDaysDiff(logDate, today);
      const mins = log.time_spent_ms / 60000;
      
      if (diffDays >= 0 && diffDays < 7) {
        weeks[0].minutes += mins;
      } else if (diffDays >= 7 && diffDays < 14) {
        weeks[1].minutes += mins;
      } else if (diffDays >= 14 && diffDays < 21) {
        weeks[2].minutes += mins;
      } else if (diffDays >= 21 && diffDays < 28) {
        weeks[3].minutes += mins;
      }
    });

    weeks.forEach(w => w.minutes = Math.round(w.minutes));
    return weeks;
  };

  const monthlyData = getMonthlyReportData();

  // 10. Trending content calculated dynamically from team summaries
  const getRealTrendingContent = () => {
    if (allUsersCount <= 1) return [];

    const counts = {};
    userLogs.forEach(r => {
      if (r.event_type === "action" && (r.action_name === "Opened Article" || r.action_name === "Started Learning Video")) {
        const title = (r.details || "").replace("Read: ", "").replace("Watched: ", "");
        counts[title] = (counts[title] || 0) + 1;
      }
    });
    
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([title, count]) => {
        const isVideo = userLogs.some(r => (r.details || "").includes(title) && r.action_name === "Started Learning Video");
        return {
          title,
          category: isVideo ? "Video" : "Article",
          views: `${count} views in org`,
          progress: 100,
          id: `trend-${title}`
        };
      });
  };

  const trendingList = getRealTrendingContent();

  // AI Assistant usage metrics
  const getAiChatUsageStats = () => {
    const chatLogs = userLogs.filter(r => r.action_name === "Sent AI Chat query");
    const totalQuestions = chatLogs.length;
    const lastChatDate = chatLogs.length > 0
      ? new Date(chatLogs[0].created_at).toLocaleDateString()
      : "No activity recorded";
    return { totalChats: threads.length, totalQuestions, lastChatDate };
  };

  const chatUsageStats = getAiChatUsageStats();

  // Interactive action handlers
  const handleArticleClick = (item) => {
    // Log action to database
    (async () => {
      const currentUserId = await getCurrentUserId();
      await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: currentUserId || "anonymous",
          event_type: "action",
          page_name: "Learning",
          action_name: "Opened Article",
          details: `Read: ${String(item?.title || "Untitled Article")}`,
          session_id: getCurrentSessionId(),
        }),
      });
      fetchRealData();
    })();

    // Append to local history list
    const entry = { ...item, type: "article", viewedAt: new Date().toISOString() };
    const updatedHistory = [entry, ...historyList.filter(h => h.url !== item.url)].slice(0, 5);
    setHistoryList(updatedHistory);
    try {
      workspace.setItem("learning_history", JSON.stringify(updatedHistory));
    } catch {}

    window.open(item.url, "_blank");
  };

  const handlePlayVideo = (video) => {
    // Log action to database
    (async () => {
      const currentUserId = await getCurrentUserId();
      await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: currentUserId || "anonymous",
          event_type: "action",
          page_name: "Learning",
          action_name: "Started Learning Video",
          details: `Watched: ${String(video?.title || "Untitled Video")}`,
          session_id: getCurrentSessionId(),
        }),
      });
      fetchRealData();
    })();

    // Append to local history list
    const entry = { ...video, type: "video", viewedAt: new Date().toISOString() };
    const updatedHistory = [entry, ...historyList.filter(h => h.url !== video.url)].slice(0, 5);
    setHistoryList(updatedHistory);
    try {
      workspace.setItem("learning_history", JSON.stringify(updatedHistory));
    } catch {}

    setActiveVideo(video);
    setShowMiniPlayer(false);
  };

  const toggleBookmark = (e, item, type) => {
    e.stopPropagation();
    let updated;
    const isBookmarked = bookmarks.some(b => b.url === item.url);
    if (isBookmarked) {
      updated = bookmarks.filter(b => b.url !== item.url);
    } else {
      updated = [{ ...item, type }, ...bookmarks];
    }
    setBookmarks(updated);
    try {
      workspace.setItem("learning_bookmarks", JSON.stringify(updated));
    } catch {}
  };

  const scrollVideoRail = (direction) => {
    if (!videoRailRef.current) return;
    const amount = direction === "left" ? -400 : 400;
    videoRailRef.current.scrollBy({ left: amount, behavior: "smooth" });
  };

  const resetAllTrackingStats = async () => {
    const conf = window.confirm("Are you sure you want to reset all your learning activity logs and database records?");
    if (!conf) return;
    try {
      // Clear local storage metrics
      workspace.removeItem("learning_bookmarks");
      workspace.removeItem("learning_history");
      workspace.removeItem("learning_daily_goal_claimed_date");
      setBookmarks([]);
      setHistoryList([]);
      
      // Wipe audit logs for current user (via backend endpoint or simulated call)
      await fetch("/api/audit/cleanup", { method: "POST" });
      fetchRealData();
    } catch {}
  };

  // AI Assistant Methods
  const createNewThread = () => {
    const newThread = {
      id: `thread-${Date.now()}`,
      title: "New Conversation",
      pinned: false,
      createdAt: new Date().toISOString(),
      messages: []
    };
    const updated = [newThread, ...threads];
    setThreads(updated);
    setActiveThreadId(newThread.id);
    try {
      workspace.setItem("learning_chat_threads", JSON.stringify(updated));
    } catch {}
  };

  const deleteThread = (id, e) => {
    e.stopPropagation();
    const conf = window.confirm("Are you sure you want to delete this conversation?");
    if (!conf) return;
    const updated = threads.filter(t => t.id !== id);
    setThreads(updated);
    try {
      workspace.setItem("learning_chat_threads", JSON.stringify(updated));
    } catch {}
    if (activeThreadId === id) {
      if (updated.length > 0) {
        setActiveThreadId(updated[0].id);
      } else {
        setActiveThreadId(null);
      }
    }
  };

  const renameThread = (id, newTitle) => {
    const updated = threads.map(t => {
      if (t.id === id) {
        return { ...t, title: newTitle.trim() || "Untitled" };
      }
      return t;
    });
    setThreads(updated);
    try {
      workspace.setItem("learning_chat_threads", JSON.stringify(updated));
    } catch {}
  };

  const togglePinThread = (id, e) => {
    e.stopPropagation();
    const updated = threads.map(t => {
      if (t.id === id) {
        return { ...t, pinned: !t.pinned };
      }
      return t;
    });
    setThreads(updated);
    try {
      workspace.setItem("learning_chat_threads", JSON.stringify(updated));
    } catch {}
  };

  const copyToClipboard = (text) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setToastMsg("Response copied to clipboard!");
  };

  const exportChat = (thread) => {
    if (!thread || thread.messages.length === 0) return;
    const text = thread.messages
      .map(m => `[${m.role.toUpperCase()}]\n${m.content}\n`)
      .join("\n");
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${thread.title.replace(/\s+/g, "_")}_transcript.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSendChatMessage = async (overridePrompt = "") => {
    const text = (overridePrompt || chatInput).trim();
    const currentThread = threads.find((t) => t.id === activeThreadId);
    if (!text || chatLoading || !currentThread) return;

    setChatInput("");

    const userMsg = { role: "user", content: text };
    const updatedMessages = [...currentThread.messages, userMsg];
    
    const updatedThreads = threads.map(t => {
      if (t.id === activeThreadId) {
        const title = t.title === "New Conversation" ? (text.slice(0, 30) + (text.length > 30 ? "..." : "")) : t.title;
        return { ...t, title, messages: updatedMessages };
      }
      return t;
    });
    setThreads(updatedThreads);
    try {
      workspace.setItem("learning_chat_threads", JSON.stringify(updatedThreads));
    } catch {}

    setChatLoading(true);

    // Log chat query to database audit logs
    (async () => {
      const currentUserId = await getCurrentUserId();
      await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: currentUserId || "anonymous",
          event_type: "action",
          page_name: "Learning",
          action_name: "Sent AI Chat query",
          details: text.slice(0, 100),
          session_id: getCurrentSessionId()
        })
      });
      fetchRealData();
    })();

    try {
      const res = await fetch("/api/learning/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: updatedMessages })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Query failed");
      
      const assistantMsg = { role: "assistant", content: data.reply };
      
      const finalThreads = updatedThreads.map(t => {
        if (t.id === activeThreadId) {
          return { ...t, messages: [...updatedMessages, assistantMsg] };
        }
        return t;
      });
      setThreads(finalThreads);
      try {
        workspace.setItem("learning_chat_threads", JSON.stringify(finalThreads));
      } catch {}
    } catch (e) {
      setToastMsg(`Error: ${e?.message || "Failed to send message."}`);
    } finally {
      setChatLoading(false);
    }
  };

  const getSortedThreads = () => {
    return [...threads].sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
  };

  const sortedThreadsList = getSortedThreads();

  const filteredThreadsList = sortedThreadsList.filter(t => {
    const q = searchChatQuery.toLowerCase().trim();
    if (!q) return true;
    return t.title.toLowerCase().includes(q) || t.messages.some(m => m.content.toLowerCase().includes(q));
  });

  return (
    <main className="min-h-full space-y-2.5 overflow-y-auto bg-[#f3f3f3] p-2.5 sm:p-3 font-sans text-[#181818]">
      {toastMsg ? (
        <div className="fixed right-4 top-16 z-[120] flex items-center gap-3 rounded-lg border border-[#0176d3]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#032d60] shadow-lg">
          <span>{toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg("")}
            className="rounded px-1.5 py-0.5 text-[11px] text-[#706e6b] hover:bg-[#f3f3f3]"
          >
            Close
          </button>
        </div>
      ) : null}
      
      {/* Top Header Navigation tabs */}
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0176d3] text-white">
            <GraduationCap size={15} />
          </div>
          <h1 className="text-sm font-bold tracking-tight text-[#032d60]">Learning Center</h1>
        </div>

        <div className="flex flex-wrap gap-1 rounded-md border border-[#dddbda] bg-[#f3f3f3] p-0.5">
          {[
            { id: "portal", label: "Learning Portal" },
            { id: "dashboard", label: "My Progress" },
            { id: "team", label: "Team Leaderboard" },
            { id: "chat", label: "AI Assistant" }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                if (tab.id === "chat" && threads.length === 0) createNewThread();
              }}
              className={`cursor-pointer rounded border-0 px-3 py-1.5 text-xs font-semibold transition-all ${
                activeTab === tab.id
                  ? "bg-white text-[#0176d3] shadow-2xs"
                  : "bg-transparent text-[#706e6b] hover:text-[#181818]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {logsLoading ? (
        <section className="flex flex-col items-center justify-center rounded-lg border border-[#dddbda] bg-white py-10 text-[#706e6b] shadow-2xs">
          <RefreshCw className="mb-2 animate-spin text-[#0176d3]" size={22} />
          <p className="text-xs font-semibold">Loading real database analytics...</p>
        </section>
      ) : (
        <>
          {/* TAB 1: Learning Hub */}
          {activeTab === "portal" && (
            <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-12">
              
              {/* Left Main Stream */}
              <div className="space-y-3 lg:col-span-8">
                
                {/* Welcome Section Banner */}
                <section className="flex flex-col items-start justify-between gap-4 rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs md:flex-row md:items-center">
                  <div className="space-y-1.5">
                    <h2 className="text-base font-bold text-[#032d60]">
                      {getGreetingPrefix()}, {currentUser?.first_name || currentUser?.name || "Learner"}!
                    </h2>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#706e6b]">
                      <span className="font-semibold text-[#181818]">Today&apos;s Progress:</span>
                      <span className="rounded bg-[#eef4ff] px-2 py-0.5 font-semibold text-[#0176d3]">{todayMinutes}m Learned</span>
                      <span className="rounded bg-[#f3f3f3] px-2 py-0.5 font-semibold text-[#181818]">{todayVideosCount} Videos</span>
                      <span className="rounded bg-[#f3f3f3] px-2 py-0.5 font-semibold text-[#181818]">{todayArticlesCount} Articles</span>
                    </div>
                  </div>

                  <div className="w-full shrink-0 rounded-md border border-[#dddbda] bg-[#fafaf9] p-3 text-center md:w-56">
                    <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">Daily Goal Progress</span>
                    <span className="mb-1.5 block rounded border border-[#dddbda] bg-white py-0.5 font-mono text-xs font-bold text-[#0176d3]">
                      {calculateBlockBar(averageCompletion)}
                    </span>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5e5e5]">
                      <div
                        style={{ width: `${averageCompletion}%` }}
                        className="h-full rounded-full bg-[#0176d3]"
                      />
                    </div>
                  </div>
                </section>

                {/* Continue Learning Grid */}
                <section className="space-y-2.5 rounded-lg border border-[#dddbda] bg-white p-3.5 shadow-2xs">
                  <div className="flex items-center gap-2 border-b border-[#dddbda] pb-2">
                    <Clock className="text-[#0176d3]" size={16} />
                    <h3 className="text-sm font-bold text-[#032d60]">Continue Learning</h3>
                  </div>

                  {historyList.length === 0 ? (
                    <div className="rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] p-4 text-center">
                      <p className="text-xs italic text-[#706e6b]">No learning history found. Explore recommendations below to get started!</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      {historyList.slice(0, 3).map((item) => (
                        <div
                          key={item.url}
                          className="flex flex-col justify-between rounded-md border border-[#dddbda] bg-[#fafaf9] p-3 transition hover:border-[#0176d3]/50"
                        >
                          <div>
                            <div className="relative mb-2.5 h-24 w-full overflow-hidden rounded border border-[#dddbda] bg-[#f3f3f3]">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={getCardImage(item, item.type)} alt="" className="h-full w-full object-cover" />
                              <div className="absolute inset-0 flex items-center justify-center bg-black/15">
                                <PlayCircle size={24} className="text-white drop-shadow" />
                              </div>
                            </div>

                            <span className="mb-1.5 inline-block rounded bg-[#eef4ff] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0176d3]">
                              {item.category || item.type}
                            </span>
                            <h4 className="line-clamp-2 text-xs font-bold leading-snug text-[#181818]">{item.title}</h4>
                            <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[#706e6b]">
                              {item.takeaway || item.description || "Continue exploring this resource."}
                            </p>
                          </div>

                          <div className="mt-3 space-y-2 border-t border-[#dddbda] pt-2.5">
                            <div className="flex items-center justify-between text-[11px] text-[#706e6b]">
                              <span>Duration: {item.duration || item.readTime || "5m"}</span>
                              <span className="font-semibold text-[#181818]">Resume</span>
                            </div>
                            <button
                              onClick={() => {
                                if (item.type === "video") {
                                  handlePlayVideo(item);
                                } else {
                                  handleArticleClick(item);
                                }
                              }}
                              className="inline-flex w-full cursor-pointer items-center justify-center rounded-md border-0 bg-[#0176d3] py-1.5 text-center text-xs font-semibold text-white transition hover:bg-[#014486]"
                            >
                              Resume
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Recommended Videos (Real YouTube Search Feed) */}
                <section className="space-y-2.5 rounded-lg border border-[#dddbda] bg-white p-3.5 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dddbda] pb-2">
                    <div className="flex items-center gap-2">
                      <Video className="text-[#0176d3]" size={16} />
                      <h3 className="text-sm font-bold text-[#032d60]">Recommended For You</h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => scrollVideoRail("left")} className="cursor-pointer rounded border border-[#dddbda] bg-white p-1 text-[#706e6b] hover:bg-[#f3f3f3]">
                        <ChevronLeft size={14} />
                      </button>
                      <button onClick={() => scrollVideoRail("right")} className="cursor-pointer rounded border border-[#dddbda] bg-white p-1 text-[#706e6b] hover:bg-[#f3f3f3]">
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="flex w-max max-w-full gap-1 overflow-x-auto rounded-md border border-[#dddbda] bg-[#f3f3f3] p-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {["All", "Marketing", "Sales", "LinkedIn", "Cold Calling", "Lead Generation", "AI Tools"].map(tab => (
                      <button
                        key={tab}
                        onClick={() => setSelectedVideoTab(tab)}
                        className={`cursor-pointer rounded border-0 px-2.5 py-1 text-[11px] font-semibold transition ${
                          selectedVideoTab === tab
                            ? "bg-white text-[#0176d3] shadow-2xs"
                            : "bg-transparent text-[#706e6b] hover:text-[#181818]"
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>

                  {videosLoading ? (
                    <div className="py-8 text-center text-[#706e6b]">
                      <RefreshCw className="mx-auto mb-2 animate-spin text-[#0176d3]" size={18} />
                      <p className="text-xs">Fetching real YouTube recommendations...</p>
                    </div>
                  ) : recommendedVideos.length === 0 ? (
                    <div className="rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] p-4 text-center">
                      <p className="text-xs italic text-[#706e6b]">No recommended videos available.</p>
                    </div>
                  ) : (
                    <div ref={videoRailRef} className="flex gap-3 overflow-x-auto pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {recommendedVideos.map((video) => {
                        const isBookmarked = bookmarks.some(b => b.url === video.url);
                        return (
                          <div
                            key={video.id}
                            onClick={() => handlePlayVideo(video)}
                            className="flex min-w-[240px] max-w-[240px] cursor-pointer flex-col justify-between rounded-md border border-[#dddbda] bg-[#fafaf9] p-3 transition hover:border-[#0176d3]/60"
                          >
                            <div className="relative mb-2.5 h-28 w-full shrink-0 overflow-hidden rounded border border-[#dddbda] bg-[#f3f3f3]">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={video.thumbnail || getCardImage(video, "video")} alt="" className="h-full w-full object-cover" />
                              <div className="absolute inset-0 flex items-center justify-center bg-black/15">
                                <PlayCircle size={24} className="text-white" />
                              </div>
                              <button
                                onClick={(e) => toggleBookmark(e, video, "video")}
                                className="absolute right-1.5 top-1.5 cursor-pointer rounded border border-[#dddbda] bg-white/95 p-1 text-[#706e6b] transition hover:text-amber-500"
                                title="Bookmark"
                              >
                                <Bookmark size={12} className={isBookmarked ? "fill-amber-500 text-amber-500" : ""} />
                              </button>
                            </div>

                            <div>
                              <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#0176d3]">
                                {video.category}
                              </span>
                              <h4 className="mt-1.5 line-clamp-2 text-xs font-bold leading-snug text-[#181818]">
                                {video.title}
                              </h4>
                            </div>

                            <div className="mt-3 flex items-center justify-between border-t border-[#dddbda] pt-2 text-[11px] text-[#706e6b]">
                              <span>{video.views}</span>
                              <span className="font-semibold text-[#0176d3]">Start Video</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Recommended Articles Section */}
                <section className="space-y-2.5 rounded-lg border border-[#dddbda] bg-white p-3.5 shadow-2xs">
                  <div className="flex items-center gap-2 border-b border-[#dddbda] pb-2">
                    <BookOpen className="text-[#0176d3]" size={16} />
                    <h3 className="text-sm font-bold text-[#032d60]">Recommended Articles</h3>
                  </div>

                  {articlesLoading ? (
                    <div className="py-8 text-center text-[#706e6b]">
                      <RefreshCw className="mx-auto mb-2 animate-spin text-[#0176d3]" size={18} />
                      <p className="text-xs">Verifying and loading B2B article pools...</p>
                    </div>
                  ) : recommendedArticles.length === 0 ? (
                    <div className="rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] p-4 text-center">
                      <p className="text-xs italic text-[#706e6b]">No verified learning resources available.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                      {recommendedArticles.slice(0, 10).map((art) => {
                        const isBookmarked = bookmarks.some(b => b.url === art.url);
                        return (
                          <div
                            key={art.id}
                            onClick={() => handleArticleClick(art)}
                            className="relative flex cursor-pointer flex-col justify-between rounded-md border border-[#dddbda] bg-[#fafaf9] p-3 transition hover:border-[#0176d3]/60"
                          >
                            <button
                              onClick={(e) => toggleBookmark(e, art, "article")}
                              className="absolute right-2.5 top-2.5 cursor-pointer rounded border border-[#dddbda] bg-white p-1 text-[#706e6b] transition hover:text-amber-500"
                            >
                              <Bookmark size={12} className={isBookmarked ? "fill-amber-500 text-amber-500" : ""} />
                            </button>

                            <div>
                              <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#0176d3]">
                                {art.category}
                              </span>
                              <h4 className="mt-1.5 pr-6 text-xs font-bold leading-snug text-[#181818]">{art.title}</h4>
                              <p className="mt-1 line-clamp-2 text-[11px] text-[#706e6b]">{art.takeaway}</p>
                            </div>

                            <div className="mt-2.5 flex items-center justify-between border-t border-[#dddbda] pt-2 text-[11px] text-[#706e6b]">
                              <span>{art.readTime}</span>
                              <span className="inline-flex items-center gap-1 font-semibold text-[#0176d3]">
                                Open Article <ExternalLink size={11} />
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Trending This Week Section */}
                <section className="space-y-2.5 rounded-lg border border-[#dddbda] bg-white p-3.5 shadow-2xs">
                  <div className="flex items-center gap-2 border-b border-[#dddbda] pb-2">
                    <TrendingUp className="text-[#0176d3]" size={16} />
                    <h3 className="text-sm font-bold text-[#032d60]">Trending This Week</h3>
                  </div>

                  {allUsersCount <= 1 ? (
                    <div className="rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] p-4 text-center">
                      <p className="text-xs italic text-[#706e6b]">Not enough data to calculate trending content. Waiting for team activity.</p>
                    </div>
                  ) : trendingList.length === 0 ? (
                    <div className="rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] p-4 text-center">
                      <p className="text-xs italic text-[#706e6b]">No recommendations available.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                      {trendingList.map((item) => (
                        <div
                          key={item.id}
                          className="flex flex-col justify-between rounded-md border border-[#dddbda] bg-[#fafaf9] p-3"
                        >
                          <div>
                            <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#0176d3]">
                              [{item.category}]
                            </span>
                            <h4 className="mt-1.5 text-xs font-bold leading-snug text-[#181818]">{item.title}</h4>
                          </div>

                          <div className="mt-2.5 flex items-center justify-between border-t border-[#dddbda] pt-2 text-[11px] font-semibold text-[#706e6b]">
                            <span>{item.views}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

              </div>

              {/* Right Sidebar */}
              <div className="space-y-3 lg:col-span-4">
                
                {/* AI Learning Assistant Card */}
                <section className="relative overflow-hidden rounded-lg border border-[#0176d3] bg-[#032d60] p-4 text-white shadow-2xs">
                  <div className="mb-2 flex items-center gap-2">
                    <Sparkles size={15} className="text-amber-300" />
                    <h4 className="text-xs font-bold uppercase tracking-wider">AI Learning Assistant</h4>
                  </div>
                  
                  <p className="text-sm font-semibold leading-snug">
                    &ldquo;Ask me anything about Sales, Marketing or AI&rdquo;
                  </p>
                  
                  <div className="mt-3">
                    <button
                      onClick={() => {
                        setActiveTab("chat");
                        if (threads.length === 0) createNewThread();
                      }}
                      className="inline-flex w-full cursor-pointer items-center justify-center rounded-md border-0 bg-[#0176d3] py-1.5 text-center text-xs font-bold text-white transition hover:bg-[#0176d3]/90"
                    >
                      Launch Assistant Chat
                    </button>
                  </div>
                </section>

                {/* Daily Goals Panel */}
                <section className="rounded-lg border border-[#dddbda] bg-white p-3.5 shadow-2xs">
                  <div className="mb-3 flex items-center gap-2 border-b border-[#dddbda] pb-2">
                    <Flame className="fill-[#F59E0B] text-[#F59E0B]" size={15} />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">Daily Goal Tracker</h3>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <div className="mb-1 flex items-center justify-between text-xs font-semibold text-[#706e6b]">
                        <span>Time Spent (30 min target)</span>
                        <span className="text-[#181818]">{todayMinutes}m / 30m</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5e5e5]">
                        <div style={{ width: `${timeProgress}%` }} className="h-full rounded-full bg-[#F59E0B]" />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-xs font-semibold text-[#706e6b]">
                        <span>Articles (3 target)</span>
                        <span className="text-[#181818]">{todayArticlesCount} / 3 read</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5e5e5]">
                        <div style={{ width: `${articlesProgress}%` }} className="h-full rounded-full bg-[#032d60]" />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-xs font-semibold text-[#706e6b]">
                        <span>Videos (1 target)</span>
                        <span className="text-[#181818]">{todayVideosCount} / 1 video</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5e5e5]">
                        <div style={{ width: `${videosProgress}%` }} className="h-full rounded-full bg-[#0176d3]" />
                      </div>
                    </div>
                  </div>
                </section>

                {/* Recent Activity Log list */}
                <section className="rounded-lg border border-[#dddbda] bg-white p-3.5 shadow-2xs">
                  <div className="mb-2.5 flex items-center gap-2 border-b border-[#dddbda] pb-2">
                    <Clock className="text-[#0176d3]" size={15} />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">Recent Activity</h3>
                  </div>

                  {userLogs.length === 0 ? (
                    <p className="py-2 text-center text-xs italic text-[#706e6b]">No activity recorded.</p>
                  ) : (
                    <div className="space-y-2">
                      {userLogs.slice(0, 4).map((activity, idx) => (
                        <div key={idx} className="flex items-start gap-2 border-l-2 border-[#0176d3]/40 py-0.5 pl-2.5 text-xs text-[#706e6b]">
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-1 font-medium text-[#181818]">
                              {activity.action_name || activity.event_type} {activity.details ? ` - ${activity.details}` : ""}
                            </p>
                            <span className="text-[10px] font-semibold text-[#706e6b]">
                              {new Date(activity.created_at).toLocaleString()}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Saved Bookmarks */}
                <section className="rounded-lg border border-[#dddbda] bg-white p-3.5 shadow-2xs">
                  <div className="mb-2.5 flex items-center gap-2 border-b border-[#dddbda] pb-2">
                    <Bookmark className="text-[#0176d3]" size={15} />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">Saved Bookmarks</h3>
                  </div>

                  {bookmarks.length === 0 ? (
                    <p className="py-2 text-center text-xs italic text-[#706e6b]">No bookmarks saved yet</p>
                  ) : (
                    <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                      {bookmarks.map((bm) => (
                        <div
                          key={bm.url}
                          onClick={() => bm.type === "video" ? handlePlayVideo(bm) : handleArticleClick(bm)}
                          className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-[#dddbda] bg-[#fafaf9] p-2 transition hover:bg-[#f3f3f3]"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#0176d3]">
                              {bm.type}
                            </span>
                            <h4 className="mt-1 truncate text-xs font-semibold text-[#181818]">{bm.title}</h4>
                          </div>
                          <button
                            onClick={(e) => toggleBookmark(e, bm, bm.type)}
                            className="shrink-0 cursor-pointer border-0 bg-transparent p-0.5 text-[#706e6b] hover:text-[#c23934]"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

              </div>
            </div>
          )}

          {/* TAB 2: My Progress */}
          {activeTab === "dashboard" && (
            <div className="space-y-3">
              
              {/* Level Progress */}
              <section className="rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-md bg-amber-100 text-xl">
                      ⚡
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-[#032d60]">
                        Level {levelInfo.level}: {levelInfo.title}
                      </h3>
                      <p className="text-xs text-[#706e6b]">Claim certifications and unlock badges by earning XP.</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xl font-bold text-[#0176d3]">{dbStats.xp} XP</span>
                    <span className="block text-[11px] text-[#706e6b]">Next Level: {levelInfo.nextThreshold} XP</span>
                  </div>
                </div>
                
                <div className="mt-3">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#e5e5e5]">
                    <div
                      style={{ width: `${levelInfo.progress}%` }}
                      className="h-full rounded-full bg-[#0176d3]"
                    />
                  </div>
                </div>
              </section>

              {/* Stats Grid */}
              <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
                {[
                  { label: "Learning Streak", value: `${dbStats.streakDays} Days`, icon: "🔥" },
                  { label: "Total Minutes", value: `${dbStats.totalMinutes} Mins`, icon: "⏰" },
                  { label: "Videos Played", value: dbStats.totalVideos, icon: "📺" },
                  { label: "Articles Opened", value: dbStats.totalArticles, icon: "📄" },
                  { label: "Goal Progress", value: `${averageCompletion}%`, icon: "🏆" }
                ].map((stat, idx) => (
                  <div key={idx} className="rounded-lg border border-[#dddbda] bg-white p-3 text-center shadow-2xs">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">{stat.label}</span>
                    <div className="mt-1.5 flex items-center justify-center gap-1.5">
                      <span className="text-base">{stat.icon}</span>
                      <span className="text-lg font-bold text-[#032d60]">{stat.value}</span>
                    </div>
                  </div>
                ))}
              </section>

              {/* Badges locker */}
              <section className="rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs">
                <div className="mb-3 border-b border-[#dddbda] pb-2">
                  <h3 className="text-sm font-bold text-[#032d60]">
                    Gamification Badges ({unlockedBadgesCount}/5 Unlocked)
                  </h3>
                  <p className="text-xs text-[#706e6b]">Earn XP and unlock specific B2B marketing badges.</p>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {badgesList.map((badge) => (
                    <div
                      key={badge.key}
                      className={`flex flex-col items-center justify-center gap-1.5 rounded-md border p-3 text-center transition ${
                        badge.unlocked
                          ? "border-amber-300 bg-amber-50/30"
                          : "border-[#dddbda] bg-[#fafaf9] opacity-50 grayscale"
                      }`}
                    >
                      <span className="text-2xl">{badge.icon}</span>
                      <div>
                        <h4 className="text-xs font-bold leading-snug text-[#181818]">{badge.title}</h4>
                        <p className="mt-0.5 max-w-[130px] text-[10px] leading-snug text-[#706e6b]">{badge.description}</p>
                      </div>
                      {badge.unlocked ? (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-800">
                          Unlocked
                        </span>
                      ) : (
                        <span className="rounded bg-[#e5e5e5] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#706e6b]">
                          Locked
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {/* Certifications Locker */}
              <section className="rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs">
                <div className="mb-3 border-b border-[#dddbda] pb-2">
                  <h3 className="text-sm font-bold text-[#032d60]">Curriculum Certifications</h3>
                  <p className="text-xs text-[#706e6b]">Syllabus completions that unlock downloadable certifications.</p>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {certificationsList.map((cert) => (
                    <div
                      key={cert.id}
                      className={`flex flex-col justify-between gap-3 rounded-md border p-3.5 ${
                        cert.unlocked
                          ? "border-[#0176d3]/40 bg-[#eef4ff]/40"
                          : "border-[#dddbda] bg-[#fafaf9]"
                      }`}
                    >
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                          {cert.unlocked ? "✅ Completed" : "⏳ In Progress"}
                        </span>
                        <h4 className="mt-1 text-xs font-bold leading-snug text-[#181818]">{cert.title}</h4>
                        <p className="mt-1 text-[11px] leading-snug text-[#706e6b]">{cert.description}</p>
                      </div>

                      <div className="space-y-2">
                        <div>
                          <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[#706e6b]">
                            <span>Target: {cert.criteria}</span>
                            <span>{cert.progress}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5e5e5]">
                            <div
                              style={{ width: `${cert.progress}%` }}
                              className={`h-full rounded-full ${
                                cert.unlocked ? "bg-[#0176d3]" : "bg-[#706e6b]"
                              }`}
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!cert.unlocked}
                          onClick={() => setClaimedCert(cert)}
                          className="inline-flex w-full cursor-pointer items-center justify-center rounded-md border-0 bg-[#0176d3] py-1.5 text-center text-xs font-bold text-white transition hover:bg-[#014486] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {cert.unlocked ? "Claim Certificate" : "Locked"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Chat Session stats */}
              <section className="rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs">
                <div className="mb-3 border-b border-[#dddbda] pb-2">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#032d60]">
                    <Sparkles className="text-[#0176d3]" size={15} />
                    AI Assistant Usage Analytics
                  </h3>
                  <p className="text-xs text-[#706e6b]">Real-time statistics calculated from chat logs.</p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-3">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">Total Conversations</span>
                    <span className="mt-1 block text-lg font-bold text-[#032d60]">{chatUsageStats.totalChats}</span>
                  </div>
                  <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-3">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">Questions Asked</span>
                    <span className="mt-1 block text-lg font-bold text-[#0176d3]">{chatUsageStats.totalQuestions}</span>
                  </div>
                  <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-3">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">Last Query Date</span>
                    <span className="mt-1 block text-xs font-semibold text-[#181818]">{chatUsageStats.lastChatDate}</span>
                  </div>
                </div>
              </section>

              {/* Reports charts */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                
                {/* Weekly Report */}
                <section className="flex flex-col justify-between rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs md:col-span-7">
                  <div>
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#032d60]">
                      <Clock className="text-[#0176d3]" size={15} />
                      Weekly Progress Report
                    </h3>
                    <p className="text-xs text-[#706e6b]">Minutes logged per day over the last 7 calendar days.</p>
                  </div>

                  <div className="mt-5 flex h-44 items-end justify-between border-b border-[#dddbda] px-2 pb-2">
                    {weeklyData.map((day, idx) => {
                      const heightPercent = Math.min(100, Math.round((day.minutes / 60) * 100));
                      return (
                        <div key={idx} className="group relative flex flex-1 flex-col items-center">
                          <div className="pointer-events-none absolute bottom-full z-10 mb-2 w-24 rounded border border-[#dddbda] bg-[#032d60] p-1.5 text-center text-[10px] text-white opacity-0 shadow-md transition duration-150 group-hover:opacity-100">
                            <p className="font-bold">{day.dateLabel}</p>
                            <p className="text-blue-200">{day.minutes} mins</p>
                          </div>

                          <div className="flex h-32 w-6 items-end overflow-hidden rounded-t bg-[#f3f3f3] sm:w-8">
                            <div
                              style={{ height: `${heightPercent}%` }}
                              className="w-full rounded-t bg-[#0176d3] transition-all duration-500"
                            />
                          </div>
                          <span className="mt-1.5 text-[11px] font-semibold text-[#706e6b]">{day.label}</span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-3 flex items-center justify-between text-[11px] font-semibold uppercase text-[#706e6b]">
                    <span>Base Target: 60 mins</span>
                    <span>Active Streak: {dbStats.streakDays} days</span>
                  </div>
                </section>

                {/* Monthly Report */}
                <section className="flex flex-col justify-between rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs md:col-span-5">
                  <div>
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#032d60]">
                      <TrendingUp className="text-[#0176d3]" size={15} />
                      Monthly Performance
                    </h3>
                    <p className="text-xs text-[#706e6b]">Summed learning minutes mapped across 4-week blocks.</p>
                  </div>

                  <div className="my-4 flex flex-1 flex-col justify-center space-y-3">
                    {monthlyData.map((week, idx) => {
                      const pct = Math.min(100, Math.round((week.minutes / 300) * 100));
                      return (
                        <div key={idx}>
                          <div className="mb-1 flex items-center justify-between text-xs font-semibold text-[#181818]">
                            <span>{week.label}</span>
                            <span className="text-[#0176d3]">{week.minutes} min</span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[#e5e5e5]">
                            <div
                              style={{ width: `${pct}%` }}
                              className="h-full rounded-full bg-[#0176d3]"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between border-t border-[#dddbda] pt-3">
                    <span className="text-[11px] font-semibold uppercase text-[#706e6b]">Goal: 1200 mins</span>
                    <button
                      onClick={resetAllTrackingStats}
                      className="cursor-pointer border-0 bg-transparent text-[11px] font-bold uppercase text-[#c23934] hover:underline"
                    >
                      Reset Progress
                    </button>
                  </div>
                </section>

              </div>
            </div>
          )}

          {/* TAB 3: Team Leaderboard & Manager View */}
          {activeTab === "team" && (
            <div>
              {allUsersCount <= 1 ? (
                <div className="rounded-lg border border-[#dddbda] bg-white p-6 text-center shadow-2xs">
                  <Users className="mx-auto mb-2 text-[#706e6b]" size={32} />
                  <h3 className="text-sm font-bold text-[#032d60]">
                    Team analytics will become available once additional users join the platform.
                  </h3>
                  <p className="mt-1 text-xs text-[#706e6b]">Waiting for team activity.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-12">
                  
                  {/* Leaderboard */}
                  <section className="rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs lg:col-span-7">
                    <div className="mb-3 border-b border-[#dddbda] pb-2">
                      <h3 className="text-sm font-bold text-[#032d60]">Team Leaderboard</h3>
                      <p className="text-xs text-[#706e6b]">Real-time ranks based on cumulative XP Points.</p>
                    </div>

                    <div className="space-y-2">
                      {teamMembers.map((member, idx) => {
                        const rankColor = idx === 0 ? "text-amber-500" : idx === 1 ? "text-[#706e6b]" : idx === 2 ? "text-amber-700" : "text-[#706e6b]";
                        return (
                          <div
                            key={member.name}
                            className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2 transition ${
                              member.isUser
                                ? "border-[#0176d3]/50 bg-[#eef4ff]/60"
                                : "border-[#dddbda] bg-[#fafaf9] hover:bg-[#f3f3f3]"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className={`w-5 shrink-0 text-center text-xs font-black ${rankColor}`}>
                                {idx + 1}
                              </span>
                              <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                member.isUser ? "bg-[#0176d3] text-white" : "bg-[#e5e5e5] text-[#181818]"
                              }`}>
                                {member.avatar}
                              </div>
                              <div className="min-w-0">
                                <h4 className="truncate text-xs font-bold text-[#181818]">
                                  {member.name}
                                </h4>
                                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#706e6b]">
                                  🔥 {member.streak}d streak
                                </span>
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <span className="inline-flex rounded border border-[#dddbda] bg-white px-2 py-0.5 text-xs font-bold text-[#032d60]">
                                {member.xp} XP
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* Manager Insights Console */}
                  <section className="space-y-3 rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs lg:col-span-5">
                    <div className="border-b border-[#dddbda] pb-2">
                      <h3 className="text-sm font-bold text-[#032d60]">Manager View</h3>
                      <p className="text-xs text-[#706e6b]">Overall analytics tracking for the marketing department.</p>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-2.5 text-center">
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">Active Users</span>
                        <p className="mt-1 text-xl font-bold text-[#032d60]">{teamMembers.filter(m => m.xp > 0).length}</p>
                      </div>
                      <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-2.5 text-center">
                        <span className="block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">Top Learner</span>
                        <p className="mt-1 truncate text-sm font-bold text-amber-600">{teamMembers[0]?.name || "—"}</p>
                      </div>
                    </div>

                    <div className="border-t border-[#dddbda] pt-2.5">
                      <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">Team Statistics</span>
                      <div className="space-y-1.5">
                        {teamMembers.map((member, idx) => (
                          <div key={member.name} className="flex items-center justify-between gap-2 rounded border border-[#dddbda] bg-[#fafaf9] px-3 py-1.5">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="text-xs font-bold text-[#2e844a]">{idx + 1}</span>
                              <h4 className="truncate text-xs font-semibold text-[#181818]">{member.name}</h4>
                            </div>
                            <span className="shrink-0 text-xs font-bold text-[#2e844a]">{member.xp} XP</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>

                </div>
              )}
            </div>
          )}

          {/* TAB 4: AI Assistant */}
          {activeTab === "chat" && (
            <div className="flex h-[68vh] min-h-[480px] flex-col overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs md:flex-row">
              
              {/* Sidebar Chat list */}
              <div className="flex w-full shrink-0 flex-col justify-between border-b border-[#dddbda] bg-[#fafaf9] p-3 md:w-60 md:border-b-0 md:border-r">
                <div className="flex min-h-0 flex-1 flex-col space-y-2.5">
                  <button
                    onClick={createNewThread}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border-0 bg-[#0176d3] py-1.5 text-xs font-bold text-white transition hover:bg-[#014486]"
                  >
                    + New Chat
                  </button>

                  <div className="relative">
                    <input
                      type="text"
                      value={searchChatQuery}
                      onChange={(e) => setSearchChatQuery(e.target.value)}
                      placeholder="Search chats..."
                      className="h-8 w-full rounded-md border border-[#dddbda] bg-white px-2.5 text-xs text-[#181818] placeholder-[#706e6b] outline-none focus:border-[#0176d3]"
                    />
                  </div>

                  <div className="flex-1 space-y-1 overflow-y-auto pr-1">
                    {filteredThreadsList.length === 0 ? (
                      <p className="text-[11px] text-slate-400 italic text-center py-4">No conversations found</p>
                    ) : (
                      filteredThreadsList.map((thread) => {
                        const isActive = thread.id === activeThreadId;
                        const isEditing = thread.id === editingThreadId;
                        return (
                          <div
                            key={thread.id}
                            onClick={() => {
                              if (!isEditing) setActiveThreadId(thread.id);
                            }}
                            className={`p-2.5 rounded-lg flex items-center justify-between gap-2 cursor-pointer transition ${
                              isActive
                                ? "bg-slate-100 border border-slate-200 text-[#2563EB] font-bold"
                                : "border border-transparent text-slate-600 hover:bg-slate-100/50 hover:text-slate-900"
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              {thread.pinned ? (
                                <Pin size={11} className="text-amber-500 fill-amber-500 shrink-0" />
                              ) : (
                                <BookOpen size={11} className="text-slate-400 shrink-0" />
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
                                    }
                                  }}
                                  autoFocus
                                  className="bg-white border border-slate-300 text-xs text-slate-800 px-1.5 py-0.5 rounded outline-none w-full"
                                />
                              ) : (
                                <span
                                  onDoubleClick={() => {
                                    setEditingThreadId(thread.id);
                                    setEditingTitle(thread.title);
                                  }}
                                  className="text-xs truncate select-none"
                                >
                                  {thread.title}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={(e) => togglePinThread(thread.id, e)}
                                className="text-slate-400 hover:text-amber-500 p-0.5 bg-transparent border-0 cursor-pointer"
                              >
                                <Pin size={10} className={thread.pinned ? "fill-amber-500 text-amber-500" : ""} />
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingThreadId(thread.id);
                                  setEditingTitle(thread.title);
                                }}
                                className="cursor-pointer border-0 bg-transparent p-0.5 text-slate-400 hover:text-[#0176d3]"
                              >
                                <Edit3 size={10} />
                              </button>
                              <button
                                onClick={(e) => deleteThread(thread.id, e)}
                                className="text-slate-400 hover:text-red-500 p-0.5 bg-transparent border-0 cursor-pointer"
                              >
                                <Trash2 size={10} />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Active Message area */}
              {activeThread ? (
                <div className="flex-1 bg-white flex flex-col justify-between overflow-hidden relative">
                  
                  {/* Chat Header */}
                  <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 bg-slate-50/30">
                    <div className="min-w-0">
                      <h3 className="text-[14px] font-bold text-slate-900 truncate">{activeThread.title}</h3>
                      <p className="text-[10px] text-slate-400 uppercase tracking-widest font-semibold mt-0.5">Active Assistant Session</p>
                    </div>
                    
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={(e) => togglePinThread(activeThread.id, e)}
                        className={`cursor-pointer rounded-lg border border-[#dddbda] bg-white p-1.5 transition hover:text-amber-500 ${
                          activeThread.pinned ? "text-amber-500" : "text-slate-400"
                        }`}
                      >
                        <Pin size={12} className={activeThread.pinned ? "fill-amber-500" : ""} />
                      </button>
                      <button
                        onClick={() => exportChat(activeThread)}
                        className="cursor-pointer rounded-lg border border-[#dddbda] bg-white p-1.5 text-slate-400 transition hover:text-[#0176d3]"
                        title="Export transcript"
                      >
                        <FileText size={12} />
                      </button>
                      <button
                        onClick={() => {
                          setEditingThreadId(activeThread.id);
                          setEditingTitle(activeThread.title);
                        }}
                        className="cursor-pointer rounded-lg border border-[#dddbda] bg-white p-1.5 text-slate-400 transition hover:text-[#0176d3]"
                      >
                        <Edit3 size={12} />
                      </button>
                      <button
                        onClick={(e) => deleteThread(activeThread.id, e)}
                        className="cursor-pointer rounded-lg border border-[#dddbda] bg-white p-1.5 text-slate-400 transition hover:text-red-500"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>

                  {/* Chat Messages scroll area */}
                  <div className="flex-1 space-y-2.5 overflow-y-auto bg-[#fafaf9]/50 p-3">
                    {activeThread.messages.length === 0 ? (
                      <div className="mx-auto flex h-full max-w-lg flex-col items-center justify-center py-6 text-center">
                        <Sparkles size={28} className="mb-1.5 text-[#0176d3]" />
                        <h4 className="text-sm font-bold text-[#032d60]">How can I help you today?</h4>
                        <p className="mt-0.5 text-xs text-[#706e6b]">Ask questions, generate email templates, LinkedIn messages, or campaign ideas.</p>
                        
                        <div className="mt-4 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                          {[
                            "Generate a cold email for real estate.",
                            "Explain B2B lead generation.",
                            "Create 10 LinkedIn outreach messages.",
                            "Generate a B2B cold call script.",
                            "Generate 5 SaaS campaign ideas.",
                            "Generate 10 blog content ideas."
                          ].map((promptText) => (
                            <button
                              key={promptText}
                              onClick={() => handleSendChatMessage(promptText)}
                              className="cursor-pointer rounded-md border border-[#dddbda] bg-white p-2.5 text-left text-[11px] font-semibold leading-snug text-[#181818] transition hover:border-[#0176d3] hover:bg-[#eef4ff]"
                            >
                              &ldquo;{promptText}&rdquo;
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      activeThread.messages.map((msg, index) => (
                        <div
                          key={index}
                          className={`group relative flex max-w-[85%] flex-col rounded-2xl px-4 py-2.5 text-xs leading-relaxed shadow-xs ${
                            msg.role === "user"
                              ? "ml-auto self-end rounded-tr-none bg-[#0176d3] text-white"
                              : "mr-auto rounded-tl-none border border-[#dddbda] bg-slate-100 text-slate-800"
                          }`}
                        >
                          <span className="text-[9px] font-bold uppercase tracking-widest opacity-60 mb-0.5">
                            {msg.role === "user" ? "You" : "AI Assistant"}
                          </span>
                          <p className="whitespace-pre-line font-medium">{msg.content}</p>
                          
                          {msg.role === "assistant" && (
                            <button
                              onClick={() => copyToClipboard(msg.content)}
                              className="absolute right-2 top-2 cursor-pointer rounded border border-[#dddbda] bg-white p-1 text-slate-500 opacity-0 transition hover:text-[#0176d3] group-hover:opacity-100"
                              title="Copy response"
                            >
                              <Copy size={11} />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                    {chatLoading && (
                      <div className="bg-slate-100 text-slate-800 mr-auto rounded-2xl rounded-tl-none px-4 py-3 text-xs max-w-[85%] border border-slate-200 flex items-center gap-2">
                        <RefreshCw className="animate-spin text-[#2563EB] shrink-0" size={13} />
                        <span className="font-semibold text-slate-500">Assistant is writing...</span>
                      </div>
                    )}
                    <div ref={assistantChatBottomRef} />
                  </div>

                  {/* Chat Input panel */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendChatMessage();
                    }}
                    className="border-t border-slate-200 p-4 bg-white flex gap-2"
                  >
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Ask the AI Assistant..."
                      disabled={chatLoading}
                      className="flex-1 rounded-xl border border-[#dddbda] bg-slate-50 px-4 py-2.5 text-xs text-slate-800 outline-none focus:border-[#0176d3] disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      disabled={chatLoading || !chatInput.trim()}
                      className="flex cursor-pointer items-center justify-center rounded-xl border-0 bg-[#0176d3] px-4 text-white transition hover:bg-[#014486] active:scale-95 disabled:opacity-50"
                    >
                      <Send size={13} />
                    </button>
                  </form>

                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center text-slate-400">
                  <p className="text-xs font-semibold">Select or create a conversation to start chat</p>
                </div>
              )}

            </div>
          )}
        </>
      )}

      {/* Printable Certificate Modal */}
      {claimedCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 no-print animate-fadeIn">
          <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-2xl p-6 shadow-2xl relative text-slate-900">
            
            {/* Modal Actions */}
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h4 className="text-[14px] font-bold text-slate-900">Curriculum Certificate</h4>
                <p className="text-[11px] text-slate-500">Claimed after completing curriculum goals.</p>
              </div>
              
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1d4ed8] text-white px-3.5 py-1.5 text-xs font-bold transition border-0 cursor-pointer shadow"
                >
                  Print Certificate
                </button>
                <button
                  onClick={() => setClaimedCert(null)}
                  className="rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500 p-1.5 bg-transparent cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Certificate Print Area */}
            <div
              id="print-certificate-area"
              className="bg-white text-slate-950 p-8 sm:p-12 rounded-xl border-[12px] border-double border-amber-600 text-center relative overflow-hidden shadow-inner flex flex-col justify-between aspect-[1.414/1] min-h-[420px]"
            >
              <div>
                <span className="text-amber-600 font-extrabold text-xs tracking-widest uppercase block mb-1">
                  OFFICIAL CURRICULUM CERTIFICATE
                </span>
                <div className="h-0.5 w-24 bg-amber-600 mx-auto mb-6" />
                
                <h2 className="text-2xl sm:text-3xl font-black text-slate-900 uppercase tracking-tight font-serif">
                  Certificate of Completion
                </h2>
                <p className="text-xs text-slate-500 italic mt-3">This B2B qualification is proudly presented to</p>
                
                <h3 className="text-xl sm:text-3xl font-serif font-black text-slate-900 border-b-2 border-slate-300 max-w-md mx-auto py-2 my-2 tracking-tight">
                  {currentUser?.name || "John Doe (You)"}
                </h3>
                
                <p className="text-xs text-slate-600 max-w-lg mx-auto leading-relaxed mt-4">
                  for successfully finishing all curricular learning criteria and demonstrating mastery in B2B tactics, frameworks, and pipeline execution inside:
                </p>
                <p className="text-sm sm:text-lg font-extrabold text-indigo-950 mt-2 font-serif uppercase tracking-normal">
                  {claimedCert.title}
                </p>
              </div>

              <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-6 max-w-2xl mx-auto w-full">
                <div className="text-center sm:text-left">
                  <span className="block font-serif font-semibold text-sm italic text-indigo-950">AI Lead Coach</span>
                  <div className="h-px w-28 bg-slate-300 my-1 mx-auto sm:mx-0" />
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-bold">Authorized Signature</span>
                </div>

                <div className="h-16 w-16 bg-gradient-to-br from-amber-400 via-yellow-500 to-amber-600 rounded-full flex items-center justify-center border-4 border-white shadow-lg relative shrink-0">
                  <Award size={32} className="text-white fill-white/10" />
                </div>

                <div className="text-center sm:text-right">
                  <span className="block font-serif font-semibold text-sm text-indigo-950">
                    {new Date().toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}
                  </span>
                  <div className="h-px w-28 bg-slate-300 my-1 mx-auto sm:mx-0" />
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-bold">Date of Qualification</span>
                </div>
              </div>

              <div className="absolute top-3 left-3 h-10 w-10 border-t-2 border-l-2 border-amber-600/30" />
              <div className="absolute top-3 right-3 h-10 w-10 border-t-2 border-r-2 border-amber-600/30" />
              <div className="absolute bottom-3 left-3 h-10 w-10 border-b-2 border-l-2 border-amber-600/30" />
              <div className="absolute bottom-3 right-3 h-10 w-10 border-b-2 border-r-2 border-amber-600/30" />
            </div>

            {/* Print Layout styling */}
            <style jsx global>{`
              @media print {
                body * {
                  visibility: hidden;
                }
                #print-certificate-area, #print-certificate-area * {
                  visibility: visible;
                }
                #print-certificate-area {
                  position: absolute;
                  left: 0;
                  top: 0;
                  width: 100%;
                  height: 100%;
                  background: white !important;
                  color: black !important;
                  border: 12px double #b45309 !important;
                  padding: 50px !important;
                  box-shadow: none !important;
                  display: flex !important;
                  flex-direction: column !important;
                  justify-content: space-between !important;
                }
                .no-print {
                  display: none !important;
                }
              }
            `}</style>

          </div>
        </div>
      )}

      {/* Video Player Modal */}
      {activeVideo ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-4">
          <div className="w-full max-w-5xl rounded-2xl bg-white p-4 shadow-xl text-slate-950">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-sm font-bold text-slate-900 truncate pr-4">{activeVideo.title}</p>
              <div className="flex items-center gap-2 shrink-0">
                {activeVideo.url ? (
                  <a
                    href={activeVideo.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#dddbda] bg-white px-3 py-1.5 text-xs font-semibold text-[#0176d3] hover:bg-[#eef4ff]"
                  >
                    YouTube <ExternalLink size={12} />
                  </a>
                ) : null}
                <button
                  onClick={() => {
                    setMiniPlayerVideo(activeVideo);
                    setShowMiniPlayer(true);
                    setActiveVideo(null);
                  }}
                  className="cursor-pointer rounded-lg border border-[#dddbda] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-[#f3f3f3]"
                >
                  Picture in Picture
                </button>
                <button onClick={() => setActiveVideo(null)} className="rounded-lg border border-slate-300 p-1.5 hover:bg-slate-100 bg-transparent cursor-pointer">
                  <X size={14} />
                </button>
              </div>
            </div>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-black aspect-video">
              <iframe
                title={activeVideo.title}
                src={`https://www.youtube.com/embed/${getYouTubeId(activeVideo.url)}?autoplay=1`}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* Mini Player */}
      {showMiniPlayer && miniPlayerVideo ? (
        <div className="fixed bottom-5 right-5 z-40 w-[320px] sm:w-[360px] overflow-hidden rounded-xl border border-slate-700 bg-black shadow-2xl">
          <div className="flex items-center justify-between bg-slate-900 px-3 py-2 text-xs font-semibold text-white">
            <span className="truncate max-w-[200px]">{miniPlayerVideo.title}</span>
            <button onClick={() => setShowMiniPlayer(false)} className="rounded border border-white/30 px-1.5 py-0.5 text-[10px] hover:bg-slate-800 transition bg-transparent cursor-pointer">
              Close
            </button>
          </div>
          <div className="aspect-video w-full">
            <iframe
              title="Mini YouTube Player"
              src={`https://www.youtube.com/embed/${getYouTubeId(miniPlayerVideo.url)}?autoplay=1`}
              className="w-full h-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        </div>
      ) : null}

    </main>
  );
}
