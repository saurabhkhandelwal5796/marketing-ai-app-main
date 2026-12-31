"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  Flag,
  HelpCircle,
  LayoutGrid,
  Link2,
  Mail,
  Megaphone,
  Plus,
  ScrollText,
  Search,
  ShieldCheck,
  Sparkles,
  UserCircle2,
  Users,
  UsersRound,
} from "lucide-react";
import { formatDateTimeIST } from "../lib/objectUtils";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: BarChart3, primary: true },
  { href: "/platform-integration", label: "Platform Integration", icon: Link2, primary: false },
  { href: "/campaigns", label: "Campaign", icon: Megaphone, primary: true },
  { href: "/milestones", label: "Milestones", icon: Flag, primary: true },
  { href: "/my-tasks", label: "Task", icon: ClipboardList, primary: true },
  { href: "/create-post", label: "Create & Post", icon: Sparkles, primary: true },
  { href: "/post-schedule", label: "Social Media Post", icon: CalendarCheck, primary: true },
  { href: "/post-approvals", label: "Post for Approval", icon: ShieldCheck, managerOnly: true, primary: true },
  { href: "/target-audience", label: "Target Audience", icon: Users, primary: false },
  { href: "/email-templates", label: "Email Templates", icon: Mail, primary: true },
  { href: "/calendar", label: "Calendar", icon: CalendarDays, primary: true },
  { href: "/audit-trail", label: "Audit Trail", icon: ScrollText, primary: true },
  { href: "/learning", label: "Learning", icon: BookOpen, primary: false },
  { href: "/ai-assistant", label: "AI Assistant", icon: Sparkles, primary: false },
  { href: "/users", label: "Users", icon: UsersRound, adminOnly: true, primary: false },
  { href: "/my-profile", label: "My Profile", icon: UserCircle2, primary: false },
];

export default function Sidebar({
  isAdmin = false,
  isManager = false,
  currentUser,
  onOpenProfileModal,
  onEditProfileNavigate,
  onLogout,
}) {
  const pathname = usePathname();
  const router = useRouter();

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [isLauncherOpen, setIsLauncherOpen] = useState(false);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [notifLoading, setNotifLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [recordResults, setRecordResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const recordIndexCacheRef = useRef({ fetchedAt: 0, items: [] });

  const userMenuRef = useRef(null);
  const moreMenuRef = useRef(null);
  const launcherRef = useRef(null);
  const quickAddRef = useRef(null);
  const notifRef = useRef(null);
  const searchRef = useRef(null);

  useEffect(() => {
    const onClickOutside = (event) => {
      if (!userMenuRef.current?.contains(event.target)) setIsUserMenuOpen(false);
      if (!moreMenuRef.current?.contains(event.target)) setIsMoreOpen(false);
      if (!launcherRef.current?.contains(event.target)) setIsLauncherOpen(false);
      if (!quickAddRef.current?.contains(event.target)) setIsQuickAddOpen(false);
      if (!notifRef.current?.contains(event.target)) setIsNotifOpen(false);
      if (!searchRef.current?.contains(event.target)) setIsSearchOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  useEffect(() => {
    if (!currentUser?.id) return undefined;
    let cancelled = false;

    const loadNotifications = () => {
      fetch("/api/notifications?limit=25", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (cancelled || !data) return;
          setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
          setUnreadNotifCount(Number(data.unreadCount || 0));
        })
        .catch(() => {});
    };

    loadNotifications();
    const timer = window.setInterval(loadNotifications, 25_000);
    window.addEventListener("focus", loadNotifications);
    window.addEventListener("notifications-refresh", loadNotifications);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", loadNotifications);
      window.removeEventListener("notifications-refresh", loadNotifications);
    };
  }, [currentUser?.id, pathname]);

  const handleOpenNotifications = () => {
    const nextOpen = !isNotifOpen;
    setIsNotifOpen(nextOpen);
    if (nextOpen && currentUser?.id) {
      setNotifLoading(true);
      fetch("/api/notifications?limit=25", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!data) return;
          setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
          setUnreadNotifCount(Number(data.unreadCount || 0));
        })
        .catch(() => {})
        .finally(() => setNotifLoading(false));
    }
  };

  const handleNotificationClick = (notif) => {
    if (!notif) return;
    if (!notif.read) {
      setNotifications((prev) =>
        prev.map((item) => (item.id === notif.id ? { ...item, read: true } : item))
      );
      setUnreadNotifCount((prev) => Math.max(0, prev - 1));
      fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: notif.id }),
      }).catch(() => {});
    }
    setIsNotifOpen(false);
    if (notif.href) router.push(notif.href);
  };

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
    setUnreadNotifCount(0);
    fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    }).catch(() => {});
  };

  const visibleItems = useMemo(
    () =>
      navItems.filter(
        (item) => (!item.adminOnly || isAdmin) && (!item.managerOnly || isManager)
      ),
    [isAdmin, isManager]
  );

  // Warm-prefetch primary routes on idle so switching tabs feels instantaneous
  useEffect(() => {
    const targets = visibleItems.map((item) => item.href).filter((href) => href !== pathname);
    if (!targets.length) return undefined;
    let cancelled = false;
    const timers = [];
    const run = () => {
      targets.forEach((href, idx) => {
        const t = window.setTimeout(() => {
          if (!cancelled) router.prefetch(href);
        }, idx * 80);
        timers.push(t);
      });
    };
    const idleId =
      typeof window !== "undefined" && typeof window.requestIdleCallback === "function"
        ? window.requestIdleCallback(run, { timeout: 1200 })
        : window.setTimeout(run, 300);
    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearTimeout(t));
      if (typeof window !== "undefined" && typeof window.cancelIdleCallback === "function" && typeof idleId === "number") {
        window.cancelIdleCallback(idleId);
      } else {
        window.clearTimeout(idleId);
      }
    };
  }, [visibleItems, pathname, router]);

  const isItemActive = (href) => pathname === href || pathname.startsWith(`${href}/`);

  const primaryTabs = useMemo(() => {
    const basePrimary = visibleItems.filter((item) => item.primary);
    const activeSecondary = visibleItems.find((item) => !item.primary && isItemActive(item.href));
    return activeSecondary ? [...basePrimary, activeSecondary] : basePrimary;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleItems, pathname]);

  const moreTabs = useMemo(() => {
    const shownSet = new Set(primaryTabs.map((t) => t.href));
    return visibleItems.filter((item) => !shownSet.has(item.href));
  }, [visibleItems, primaryTabs]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return visibleItems.slice(0, 6);
    return visibleItems.filter((item) => item.label.toLowerCase().includes(q));
  }, [visibleItems, searchQuery]);

  // Lazy-fetch record index only when user actively searches 2+ chars
  useEffect(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!isSearchOpen || q.length < 2) {
      setRecordResults([]);
      setSearchLoading(false);
      return undefined;
    }

    const filterCache = (items) =>
      items
        .filter((item) => item.searchText.includes(q))
        .slice(0, 8);

    const now = Date.now();
    if (now - recordIndexCacheRef.current.fetchedAt < 60000 && recordIndexCacheRef.current.items.length > 0) {
      setRecordResults(filterCache(recordIndexCacheRef.current.items));
      setSearchLoading(false);
      return undefined;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      try {
        const [campRes, taskRes, tmplRes] = await Promise.all([
          fetch("/api/campaigns").then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch("/api/tasks?limit=150").then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch("/api/email-templates?pageSize=50").then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        if (cancelled) return;
        const indexed = [];
        (Array.isArray(campRes?.campaigns) ? campRes.campaigns : []).forEach((c) => {
          indexed.push({
            id: `camp-${c.id}`,
            href: `/campaigns/${c.id}`,
            objectLabel: "Campaign",
            autoNumber: c.auto_number || "",
            title: c.name || "Untitled Campaign",
            searchText: `${c.name || ""} ${c.auto_number || ""} ${c.company || ""}`.toLowerCase(),
          });
        });
        (Array.isArray(taskRes?.tasks) ? taskRes.tasks : []).forEach((t) => {
          indexed.push({
            id: `task-${t.id}`,
            href: `/tasks/${t.id}`,
            objectLabel: "Task",
            autoNumber: t.auto_number || "",
            title: t.title || "Untitled Task",
            searchText: `${t.title || ""} ${t.auto_number || ""}`.toLowerCase(),
          });
        });
        (Array.isArray(tmplRes?.templates) ? tmplRes.templates : []).forEach((et) => {
          indexed.push({
            id: `tmpl-${et.id}`,
            href: `/email-templates/${et.id}`,
            objectLabel: "Template",
            autoNumber: et.auto_number || "",
            title: et.name || "Untitled Template",
            searchText: `${et.name || ""} ${et.auto_number || ""} ${et.subject || ""}`.toLowerCase(),
          });
        });
        recordIndexCacheRef.current = { fetchedAt: Date.now(), items: indexed };
        setRecordResults(filterCache(indexed));
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isSearchOpen, searchQuery]);

  const handleSearchSelect = (href) => {
    setSearchQuery("");
    setIsSearchOpen(false);
    router.push(href);
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.06)] dark:bg-slate-900 print:hidden">
      {/* Row 1: Salesforce Global Header (Logo + Global Search + Utility Actions) */}
      <div className="flex h-11 items-center justify-between gap-3 border-b border-[#f3f3f3] px-3 dark:border-slate-800 sm:px-4">
        <Link
          href="/dashboard"
          className="no-hover-lift flex shrink-0 items-center gap-2 focus:outline-none"
          style={{ outline: "none" }}
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0176d3] text-white shadow-xs">
            <Sparkles size={15} />
          </div>
          <span className="hidden text-sm font-bold tracking-tight text-[#032d60] sm:inline dark:text-white">
            Marketing<span className="text-[#0176d3]">AI</span>
          </span>
        </Link>

        {/* Global Quick Jump Search */}
        <div className="relative flex-1 max-w-md" ref={searchRef}>
          <div className="relative flex items-center">
            <Search size={14} className="pointer-events-none absolute left-3 text-[#706e6b]" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setIsSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsSearchOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  const firstHref = searchMatches[0]?.href || recordResults[0]?.href;
                  if (firstHref) {
                    e.preventDefault();
                    handleSearchSelect(firstHref);
                  }
                } else if (e.key === "Escape") {
                  setIsSearchOpen(false);
                }
              }}
              placeholder="Search tabs, campaigns, tasks..."
              aria-label="Global search"
              className="h-7 w-full rounded-md border border-[#c9c9c9] bg-white pl-8 pr-3 text-xs text-[#181818] placeholder-[#706e6b] outline-none transition focus:border-[#0176d3] focus:ring-2 focus:ring-[#0176d3]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          {isSearchOpen ? (
            <div className="absolute left-0 right-0 top-full mt-1 z-50 max-h-80 overflow-y-auto rounded-lg border border-[#dddbda] bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-800">
              {searchMatches.length > 0 ? (
                <div>
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                    Modules
                  </div>
                  {searchMatches.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.href}
                        type="button"
                        onClick={() => handleSearchSelect(item.href)}
                        className="no-hover-lift flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs text-[#181818] hover:bg-[#eef4ff] hover:text-[#0176d3] dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Icon size={14} className="text-[#0176d3]" />
                        <span className="font-medium">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {searchQuery.trim().length >= 2 ? (
                <div className={searchMatches.length > 0 ? "mt-1 border-t border-[#f3f3f3] pt-1 dark:border-slate-700" : ""}>
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                    Records {searchLoading ? "(Searching...)" : ""}
                  </div>
                  {!searchLoading && recordResults.length === 0 ? (
                    <div className="px-3 py-1.5 text-xs text-[#706e6b]">No matching records</div>
                  ) : (
                    recordResults.map((rec) => (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => handleSearchSelect(rec.href)}
                        className="no-hover-lift flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs text-[#181818] hover:bg-[#eef4ff] hover:text-[#0176d3] dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="shrink-0 rounded bg-[#f3f3f3] px-1.5 py-0.5 text-[10px] font-semibold text-[#444444]">
                            {rec.objectLabel}
                          </span>
                          <span className="truncate font-medium">{rec.title}</span>
                        </span>
                        {rec.autoNumber ? (
                          <span className="shrink-0 rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3]">
                            {rec.autoNumber}
                          </span>
                        ) : null}
                      </button>
                    ))
                  )}
                </div>
              ) : null}

              {searchMatches.length === 0 && searchQuery.trim().length < 2 ? (
                <div className="px-3 py-2 text-xs text-[#706e6b]">No matching tabs</div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Right Global Utility Icons + User Menu */}
        <div className="flex shrink-0 items-center gap-1.5">
          <div className="relative" ref={quickAddRef}>
            <button
              type="button"
              onClick={() => setIsQuickAddOpen((p) => !p)}
              title="Quick Actions"
              aria-label="Quick Actions"
              className="no-hover-lift flex h-7 w-7 items-center justify-center rounded-full border border-[#c9c9c9] bg-white text-[#444444] transition hover:bg-[#f3f3f3] hover:text-[#0176d3] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              <Plus size={14} />
            </button>

            {isQuickAddOpen ? (
              <div className="absolute right-0 top-full mt-1.5 z-50 w-52 rounded-lg border border-[#dddbda] bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-800">
                <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                  Quick Navigation
                </div>
                <Link
                  href="/campaigns"
                  onClick={() => setIsQuickAddOpen(false)}
                  className="no-hover-lift flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-[#181818] hover:bg-[#eef4ff] hover:text-[#0176d3] dark:text-slate-200"
                >
                  <Megaphone size={13} className="text-[#0176d3]" />
                  New Campaign
                </Link>
                <Link
                  href="/create-post"
                  onClick={() => setIsQuickAddOpen(false)}
                  className="no-hover-lift flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-[#181818] hover:bg-[#eef4ff] hover:text-[#0176d3] dark:text-slate-200"
                >
                  <Sparkles size={13} className="text-[#0176d3]" />
                  Create &amp; Post
                </Link>
                <Link
                  href="/my-tasks"
                  onClick={() => setIsQuickAddOpen(false)}
                  className="no-hover-lift flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-[#181818] hover:bg-[#eef4ff] hover:text-[#0176d3] dark:text-slate-200"
                >
                  <ClipboardList size={13} className="text-[#0176d3]" />
                  Task
                </Link>
                <Link
                  href="/email-templates"
                  onClick={() => setIsQuickAddOpen(false)}
                  className="no-hover-lift flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-[#181818] hover:bg-[#eef4ff] hover:text-[#0176d3] dark:text-slate-200"
                >
                  <Mail size={13} className="text-[#0176d3]" />
                  Email Templates
                </Link>
                <Link
                  href="/calendar"
                  onClick={() => setIsQuickAddOpen(false)}
                  className="no-hover-lift flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-[#181818] hover:bg-[#eef4ff] hover:text-[#0176d3] dark:text-slate-200"
                >
                  <CalendarDays size={13} className="text-[#0176d3]" />
                  Schedule Meeting
                </Link>
                <Link
                  href="/platform-integration"
                  onClick={() => setIsQuickAddOpen(false)}
                  className="no-hover-lift flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-[#181818] hover:bg-[#eef4ff] hover:text-[#0176d3] dark:text-slate-200"
                >
                  <Link2 size={13} className="text-[#0176d3]" />
                  Platform Integration
                </Link>
                {isAdmin ? (
                  <Link
                    href="/users"
                    onClick={() => setIsQuickAddOpen(false)}
                    className="no-hover-lift flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-[#181818] hover:bg-[#eef4ff] hover:text-[#0176d3] dark:text-slate-200"
                  >
                    <UsersRound size={13} className="text-[#0176d3]" />
                    Manage Users
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>

          <Link
            href="/learning"
            title="Learning & Help"
            aria-label="Learning & Help"
            className="no-hover-lift hidden h-7 w-7 items-center justify-center rounded-full text-[#444444] transition hover:bg-[#f3f3f3] hover:text-[#0176d3] sm:flex dark:text-slate-300"
          >
            <HelpCircle size={16} />
          </Link>

          {/* Salesforce-style Bell Notification Menu */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={handleOpenNotifications}
              title="Notifications"
              aria-label="Notifications"
              className="no-hover-lift relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#444444] transition hover:bg-[#f3f3f3] hover:text-[#0176d3] dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Bell size={16} />
              {unreadNotifCount > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#ba0517] px-1 text-[9px] font-bold leading-none text-white shadow-2xs">
                  {unreadNotifCount > 9 ? "9+" : unreadNotifCount}
                </span>
              ) : null}
            </button>

            {isNotifOpen ? (
              <div className="absolute right-0 top-full mt-1.5 z-50 w-80 sm:w-96 overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-xl dark:border-slate-700 dark:bg-slate-800">
                <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#fafaf9] px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-900">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#032d60] dark:text-white">
                      Notifications
                    </span>
                    {unreadNotifCount > 0 ? (
                      <span className="rounded-full bg-[#eef4ff] px-2 py-0.5 text-[10px] font-bold text-[#0176d3]">
                        {unreadNotifCount} unread
                      </span>
                    ) : null}
                  </div>
                  {unreadNotifCount > 0 ? (
                    <button
                      type="button"
                      onClick={handleMarkAllNotificationsRead}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#0176d3] hover:underline"
                    >
                      <Check size={11} />
                      Mark all read
                    </button>
                  ) : null}
                </div>

                <div className="max-h-80 divide-y divide-[#f3f3f3] overflow-y-auto custom-sidebar-scroll dark:divide-slate-700">
                  {notifLoading && notifications.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-[#706e6b]">
                      Loading notifications...
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="px-4 py-8 text-center">
                      <Bell size={20} className="mx-auto mb-1.5 text-[#c9c9c9]" />
                      <p className="text-xs font-semibold text-[#444444] dark:text-slate-300">
                        No notifications yet
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#706e6b]">
                        Task assignments, approval requests, and scheduled meetings will appear here.
                      </p>
                    </div>
                  ) : (
                    notifications.map((n) => {
                      const CatIcon =
                        n.category === "post_approval"
                          ? ShieldCheck
                          : n.category === "meeting_scheduled"
                          ? CalendarDays
                          : ClipboardList;
                      const iconColor =
                        n.category === "post_approval"
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : n.category === "meeting_scheduled"
                          ? "bg-purple-50 text-purple-700 border-purple-200"
                          : "bg-[#eef4ff] text-[#0176d3] border-blue-200";

                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleNotificationClick(n)}
                          className={`no-hover-lift flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-[#f3f6fb] dark:hover:bg-slate-700 ${
                            !n.read ? "bg-[#f4f8ff] dark:bg-slate-800/80" : "bg-white dark:bg-slate-800"
                          }`}
                        >
                          <div className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${iconColor}`}>
                            <CatIcon size={13} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-1.5">
                              <p className={`text-xs leading-snug ${!n.read ? "font-bold text-[#032d60] dark:text-white" : "font-semibold text-[#181818] dark:text-slate-200"}`}>
                                {n.title}
                              </p>
                              {!n.read ? (
                                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#0176d3]" title="Unread" />
                              ) : null}
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-[11px] text-[#444444] dark:text-slate-300">
                              {n.message}
                            </p>
                            <p className="mt-1 text-[10px] text-[#706e6b]">
                              {n.createdAt ? formatDateTimeIST(n.createdAt) : "Just now"}
                            </p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            ) : null}
          </div>

          <div className="relative" ref={userMenuRef}>
            <button
              type="button"
              onClick={() => setIsUserMenuOpen((p) => !p)}
              className="no-hover-lift flex items-center gap-1.5 rounded-full border border-[#dddbda] bg-[#f3f3f3] py-0.5 pl-1 pr-2.5 text-[#181818] transition hover:border-[#0176d3] hover:bg-[#eef4ff] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              aria-label="Open profile menu"
              style={{ outline: "none" }}
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0176d3] text-[11px] font-bold text-white">
                {(currentUser?.name || "U").trim().charAt(0).toUpperCase()}
              </span>
              <span className="hidden max-w-[120px] truncate text-xs font-semibold sm:inline">
                {currentUser?.name || "User"}
              </span>
              <ChevronDown size={12} className="text-[#706e6b]" />
            </button>

            {isUserMenuOpen ? (
              <div className="absolute right-0 top-full mt-1.5 z-50 w-48 rounded-lg border border-[#dddbda] bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-800">
                <div className="border-b border-[#f3f3f3] px-3 py-1.5 dark:border-slate-700">
                  <p className="truncate text-xs font-semibold text-[#181818] dark:text-white">
                    {currentUser?.name || "User"}
                  </p>
                  {currentUser?.email ? (
                    <p className="truncate text-[11px] text-[#706e6b]">{currentUser.email}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    if (onEditProfileNavigate) onEditProfileNavigate();
                    else onOpenProfileModal?.();
                  }}
                  className="no-hover-lift mt-1 block w-full rounded-md px-3 py-1.5 text-left text-xs font-medium text-[#181818] hover:bg-[#eef4ff] hover:text-[#0176d3] focus:outline-none dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Edit Profile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    onLogout?.();
                  }}
                  className="no-hover-lift block w-full rounded-md px-3 py-1.5 text-left text-xs font-medium text-red-600 hover:bg-red-50 focus:outline-none dark:text-red-400 dark:hover:bg-red-950/30"
                >
                  Logout
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Row 2: Salesforce Lightning App Launcher + Single-Row Horizontal Object Tabs */}
      <div className="flex h-10 items-center gap-1 border-b border-[#dddbda] bg-white px-3 dark:border-slate-800 dark:bg-slate-900 sm:px-4">
        {/* 9-Dots App Launcher */}
        <div className="relative flex shrink-0 items-center pr-2" ref={launcherRef}>
          <button
            type="button"
            onClick={() => setIsLauncherOpen((p) => !p)}
            title="App Launcher"
            aria-label="App Launcher"
            className="no-hover-lift flex h-8 w-8 items-center justify-center rounded-md text-[#706e6b] transition hover:bg-[#f3f3f3] hover:text-[#0176d3] dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <LayoutGrid size={17} />
          </button>
          <span className="ml-1.5 text-[15px] font-semibold tracking-tight text-[#032d60] dark:text-white">
            Marketing AI
          </span>

          {isLauncherOpen ? (
            <div className="absolute left-0 top-full mt-1 z-50 w-[340px] sm:w-[440px] rounded-xl border border-[#dddbda] bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-slate-800">
              <div className="mb-2 flex items-center justify-between border-b border-[#f3f3f3] pb-2 dark:border-slate-700">
                <span className="text-xs font-bold uppercase tracking-wider text-[#032d60] dark:text-slate-200">
                  App Launcher — All Modules
                </span>
                <span className="text-[11px] text-[#706e6b]">{visibleItems.length} items</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active = isItemActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onMouseEnter={() => router.prefetch(item.href)}
                      onClick={() => setIsLauncherOpen(false)}
                      className={`no-hover-lift flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                        active
                          ? "border-[#0176d3] bg-[#eef4ff] text-[#0176d3]"
                          : "border-transparent text-[#181818] hover:border-[#dddbda] hover:bg-[#f3f3f3] dark:text-slate-200 dark:hover:bg-slate-700"
                      }`}
                    >
                      <Icon size={14} className="shrink-0 text-[#0176d3]" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        {/* Single-Row Horizontal Tabs */}
        <nav
          aria-label="Main navigation"
          className="flex h-full flex-1 min-w-0 items-center gap-0.5 overflow-x-auto custom-sidebar-scroll"
        >
          {primaryTabs.map((item) => {
            const active = isItemActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onMouseEnter={() => router.prefetch(item.href)}
                className={`no-hover-lift relative flex h-full shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 text-[13px] transition-colors focus:outline-none ${
                  active
                    ? "bg-[#eef4ff] font-semibold text-[#0176d3] dark:bg-blue-950/40 dark:text-blue-300"
                    : "font-medium text-[#181818] hover:bg-[#f3f3f3] hover:text-[#0176d3] dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
                style={{ outline: "none" }}
              >
                <span>{item.label}</span>
                {active ? (
                  <span
                    className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#0176d3]"
                    aria-hidden="true"
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>

        {/* Salesforce "More v" Overflow Tabs */}
        {moreTabs.length > 0 ? (
          <div className="relative flex h-full shrink-0 items-center" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => setIsMoreOpen((p) => !p)}
              className={`no-hover-lift flex h-full items-center gap-1 whitespace-nowrap px-2.5 text-[13px] font-medium transition-colors focus:outline-none ${
                isMoreOpen
                  ? "bg-[#eef4ff] text-[#0176d3]"
                  : "text-[#181818] hover:bg-[#f3f3f3] hover:text-[#0176d3] dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <span>More</span>
              <ChevronDown size={13} />
            </button>

            {isMoreOpen ? (
              <div className="absolute right-0 top-full mt-0.5 z-50 w-52 rounded-lg border border-[#dddbda] bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-800">
                {moreTabs.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onMouseEnter={() => router.prefetch(item.href)}
                      onClick={() => setIsMoreOpen(false)}
                      className="no-hover-lift flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-[#181818] hover:bg-[#eef4ff] hover:text-[#0176d3] dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Icon size={14} className="text-[#0176d3]" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </header>
  );
}
