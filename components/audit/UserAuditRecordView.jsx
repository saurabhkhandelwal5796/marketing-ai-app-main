"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Clock,
  Download,
  ExternalLink,
  Eye,
  History,
  RefreshCw,
  Search,
  UserCheck,
  X,
} from "lucide-react";
import Avatar from "../Avatar";
import SortableHeader from "../SortableHeader";
import { downloadCsvFile, formatDateTimeIST } from "../../lib/objectUtils";
import { ExportButton, MiscInfoCard, TableSkeleton } from "../salesforce/ObjectPrimitives";

function formatMs(ms) {
  if (ms == null || !Number.isFinite(ms) || ms <= 0) return "—";
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m < 60) return r ? `${m}m ${r}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM ? `${h}h ${remM}m` : `${h}h`;
}

function describeLog(row) {
  const page = row.page_name || "—";
  if (row.event_type === "login") return "Logged In";
  if (row.event_type === "logout") return "Logged Out";
  if (row.event_type === "action" && row.action_name) return row.action_name;
  if (row.event_type === "page_visit") return `Visited ${page}`;
  return row.event_type || "Event";
}

function toReadableLabel(key) {
  return String(key || "")
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function parseDetailsEntries(details) {
  const raw = String(details || "").trim();
  if (!raw) return null;
  if (!raw.startsWith("{")) return [{ label: "Details", value: raw }];
  try {
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
      return [{ label: "Details", value: raw }];
    }
    return Object.entries(obj).map(([k, v]) => ({
      label: toReadableLabel(k),
      value: typeof v === "object" && v !== null ? JSON.stringify(v) : String(v ?? "—"),
    }));
  } catch {
    return [{ label: "Details", value: raw }];
  }
}

function formatDetailsText(details) {
  const entries = parseDetailsEntries(details);
  if (!entries) return "—";
  return entries.map((e) => (e.label === "Details" ? e.value : `${e.label}: ${e.value}`)).join(" • ");
}

const SUB_TABS = [
  { id: "overview", label: "Overview & Charts", icon: BarChart3 },
  { id: "history", label: "History Table", icon: History },
  { id: "timeline", label: "Activity Timeline", icon: Activity },
  { id: "details", label: "Details", icon: UserCheck },
];

export default function UserAuditRecordView({
  user,
  isAdmin = false,
  activeSubTab = "overview",
  onSubTabChange,
  onBack,
}) {
  const [days, setDays] = useState("30");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [records, setRecords] = useState([]);
  const [summaryData, setSummaryData] = useState(null);
  const [mounted, setMounted] = useState(false);

  const [search, setSearch] = useState("");
  const [eventFilter, setEventFilter] = useState("all");
  const [pageFilter, setPageFilter] = useState("");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");
  const [inspectLog, setInspectLog] = useState(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const loadUserAudit = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    setError("");
    try {
      const daysParam = days === "all" ? "90" : days;
      const [sumRes, listRes] = await Promise.all([
        fetch(`/api/audit?summary=1&days=${daysParam}&userId=${encodeURIComponent(user.id)}`),
        fetch(`/api/audit?limit=200&offset=0&days=${daysParam}&userId=${encodeURIComponent(user.id)}`),
      ]);
      const [sumJson, listJson] = await Promise.all([sumRes.json(), listRes.json()]);
      if (!sumRes.ok || sumJson?.error) throw new Error(sumJson?.error || "Failed to load user summary.");
      if (!listRes.ok || listJson?.error) throw new Error(listJson?.error || "Failed to load user history.");
      setSummaryData(sumJson);
      setRecords(Array.isArray(listJson?.records) ? listJson.records : []);
    } catch (e) {
      setError(e?.message || "Failed to load user audit history.");
    } finally {
      setLoading(false);
    }
  }, [user?.id, days]);

  useEffect(() => {
    loadUserAudit();
  }, [loadUserAudit]);

  const stats = useMemo(() => {
    let visits = 0;
    let actions = 0;
    let authEvents = 0;
    let totalTimeMs = 0;
    const byPage = new Map();
    const byDay = new Map();

    records.forEach((r) => {
      if (r.event_type === "page_visit") {
        visits += 1;
        const ms = Number(r.time_spent_ms) > 0 ? Number(r.time_spent_ms) : 0;
        totalTimeMs += ms;
        const pg = r.page_name || "Other";
        const cur = byPage.get(pg) || { page: pg, visits: 0, timeMs: 0 };
        cur.visits += 1;
        cur.timeMs += ms;
        byPage.set(pg, cur);
      } else if (r.event_type === "action") {
        actions += 1;
        const pg = r.page_name || "Other";
        const cur = byPage.get(pg) || { page: pg, visits: 0, timeMs: 0 };
        byPage.set(pg, cur);
      } else if (r.event_type === "login" || r.event_type === "logout") {
        authEvents += 1;
      }

      if (r.created_at) {
        const dayKey = String(r.created_at).slice(0, 10);
        if (!byDay.has(dayKey)) byDay.set(dayKey, { date: dayKey, Visits: 0, Actions: 0, total: 0 });
        const d = byDay.get(dayKey);
        if (r.event_type === "page_visit") d.Visits += 1;
        else d.Actions += 1;
        d.total += 1;
      }
    });

    const pageBreakdown = [...byPage.values()]
      .sort((a, b) => b.visits - a.visits || b.timeMs - a.timeMs)
      .map((item) => ({
        ...item,
        avgMs: item.visits > 0 ? Math.round(item.timeMs / item.visits) : 0,
        sharePct: visits > 0 ? Math.round((item.visits / visits) * 100) : 0,
      }));

    const pageBars = pageBreakdown.slice(0, 10).map((item) => ({
      page: item.page.length > 18 ? `${item.page.slice(0, 16)}…` : item.page,
      fullPage: item.page,
      visits: item.visits,
    }));

    const eventPie = [
      { name: "Page Visits", value: visits, color: "#0176d3" },
      { name: "Actions", value: actions, color: "#2e844a" },
      { name: "Login / Logout", value: authEvents, color: "#dd7a01" },
    ].filter((x) => x.value > 0);

    const dailyTrend = [...byDay.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14);

    const peakDay = [...byDay.values()].sort((a, b) => b.total - a.total)[0] || null;
    const topPage = pageBreakdown[0]?.page || summaryData?.stats?.mostVisitedPage || "—";
    const avgVisitMs = visits > 0 ? Math.round(totalTimeMs / visits) : 0;

    return {
      total: records.length,
      visits,
      actions,
      authEvents,
      totalTimeMs,
      avgVisitMs,
      topPage,
      peakDay,
      uniquePages: pageBreakdown.length,
      latestEventAt: records[0]?.created_at || null,
      sessions: summaryData?.stats?.totalSessionsToday ?? 0,
      pageBreakdown,
      pageBars,
      eventPie,
      dailyTrend,
      pageList: [...byPage.keys()].sort((a, b) => a.localeCompare(b)),
    };
  }, [records, summaryData]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = records.filter((r) => {
      if (eventFilter === "auth" && r.event_type !== "login" && r.event_type !== "logout") return false;
      if (eventFilter !== "all" && eventFilter !== "auth" && r.event_type !== eventFilter) return false;
      if (pageFilter && r.page_name !== pageFilter) return false;
      if (q) {
        const hay = `${r.page_name || ""} ${r.action_name || ""} ${r.event_type || ""} ${r.details || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === "event_type") {
        cmp = String(a.event_type || "").localeCompare(String(b.event_type || ""));
      } else if (sortBy === "page_name") {
        cmp = String(a.page_name || "").localeCompare(String(b.page_name || ""));
      } else if (sortBy === "action_name") {
        cmp = describeLog(a).localeCompare(describeLog(b));
      } else if (sortBy === "time_spent_ms") {
        cmp = (Number(a.time_spent_ms) || 0) - (Number(b.time_spent_ms) || 0);
      } else {
        cmp = (Date.parse(a.created_at || "") || 0) - (Date.parse(b.created_at || "") || 0);
      }
      return sortOrder === "asc" ? cmp : -cmp;
    });
  }, [records, search, eventFilter, pageFilter, sortBy, sortOrder]);

  const onSort = (key) => {
    if (sortBy === key) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortOrder(key === "created_at" || key === "time_spent_ms" ? "desc" : "asc");
    }
  };

  const handleExportUserCsv = () => {
    if (!filteredRecords.length) return;
    const safeName = String(user?.name || "user").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    downloadCsvFile({
      filename: `audit-${safeName}-${new Date().toISOString().slice(0, 10)}.csv`,
      headers: ["Date & Time", "Event Type", "Page", "Action", "Details", "Time Spent"],
      rows: filteredRecords.map((r) => [
        formatDateTimeIST(r.created_at),
        r.event_type || "-",
        r.page_name || "-",
        describeLog(r),
        formatDetailsText(r.details),
        formatMs(r.time_spent_ms),
      ]),
    });
  };

  return (
    <div className="space-y-2.5">
      {/* Salesforce Lightning Record Highlights Panel */}
      <section className="rounded-lg border border-[#dddbda] bg-white px-3.5 py-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                title="Back to Audit Trail List"
                className="inline-flex h-8 items-center gap-1 rounded-full border border-[#dddbda] bg-white px-2.5 text-xs font-semibold text-[#444444] transition hover:bg-[#f3f3f3] hover:text-[#0176d3]"
              >
                <ArrowLeft size={13} />
                List
              </button>
            ) : null}
            <Avatar name={user?.name || "User"} imageUrl={user?.avatar} size="md" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">Audit Trail Record</span>
                {user?.auto_number ? (
                  <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3]">
                    {user.auto_number}
                  </span>
                ) : null}
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    user?.is_admin
                      ? "border-blue-200 bg-[#eef4ff] text-[#0176d3]"
                      : "border-[#dddbda] bg-[#fafaf9] text-[#444444]"
                  }`}
                >
                  {user?.is_admin ? "Admin" : user?.role || "User"}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    String(user?.status || "Active").toLowerCase() === "active"
                      ? "border-emerald-200 bg-emerald-50 text-[#2e844a]"
                      : "border-[#dddbda] bg-[#f3f3f3] text-[#706e6b]"
                  }`}
                >
                  {user?.status || "Active"}
                </span>
              </div>
              <h2 className="mt-0.5 text-base font-bold text-[#032d60]">{user?.name || "User"}</h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={days}
              onChange={(e) => setDays(e.target.value)}
              aria-label="User audit date range"
              className="h-8 rounded-full border border-[#747474] bg-white px-3 text-xs font-semibold text-[#0176d3] outline-none hover:bg-[#f3f3f3]"
            >
              <option value="1">Today</option>
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
              <option value="all">Last 90 Days</option>
            </select>

            <ExportButton
              onClick={handleExportUserCsv}
              disabled={filteredRecords.length === 0}
              label="Export"
            />

            <button
              type="button"
              onClick={loadUserAudit}
              disabled={loading}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#747474] bg-white px-3 text-xs font-semibold text-[#0176d3] transition hover:bg-[#f3f3f3] disabled:opacity-50"
            >
              <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>

            {isAdmin && user?.id ? (
              <Link
                href={`/users/${user.id}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white transition hover:bg-[#014486]"
              >
                User Profile <ExternalLink size={12} />
              </Link>
            ) : null}
          </div>
        </div>

        {/* Highlights Strip */}
        <div className="mt-2.5 grid grid-cols-2 gap-2.5 border-t border-[#f3f3f3] pt-2 text-xs sm:grid-cols-6">
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Email</span>
            <span className="block truncate font-medium text-[#181818]">{user?.email || "—"}</span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Total Events</span>
            <span className="font-bold text-[#032d60]">{loading ? "…" : stats.total}</span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Page Visits</span>
            <span className="font-bold text-[#0176d3]">{loading ? "…" : stats.visits}</span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Actions</span>
            <span className="font-bold text-[#2e844a]">{loading ? "…" : stats.actions}</span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Time Spent</span>
            <span className="font-bold text-[#181818]">{loading ? "…" : formatMs(stats.totalTimeMs)}</span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Top Page</span>
            <span className="block truncate font-bold text-[#0176d3]" title={stats.topPage}>
              {loading ? "…" : stats.topPage}
            </span>
          </div>
        </div>
      </section>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#ba0517]">{error}</div>
      ) : null}

      {/* Salesforce Lightning Two-Column Record Page Body */}
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
        {/* Left Main Record Workspace */}
        <section className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs lg:col-span-9">
          <div className="flex h-10 items-center gap-1 overflow-x-auto border-b border-[#dddbda] bg-[#fafaf9] px-2">
            {SUB_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSubTabChange?.(tab.id)}
                  className={`relative flex h-full shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-xs transition ${
                    active
                      ? "bg-white font-semibold text-[#0176d3]"
                      : "font-medium text-[#444444] hover:bg-[#f3f3f3] hover:text-[#0176d3]"
                  }`}
                >
                  <Icon size={13} className={active ? "text-[#0176d3]" : "text-[#706e6b]"} />
                  <span>{tab.label}</span>
                  {active ? (
                    <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#0176d3]" aria-hidden="true" />
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="p-3">
            {activeSubTab === "overview" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] px-3 py-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Sessions Today</p>
                    <p className="mt-0.5 text-base font-bold text-[#032d60]">{loading ? "…" : stats.sessions}</p>
                  </div>
                  <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] px-3 py-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Unique Pages</p>
                    <p className="mt-0.5 text-base font-bold text-[#0176d3]">{loading ? "…" : stats.uniquePages}</p>
                  </div>
                  <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] px-3 py-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Avg Time / Visit</p>
                    <p className="mt-0.5 text-base font-bold text-[#181818]">{loading ? "…" : formatMs(stats.avgVisitMs)}</p>
                  </div>
                  <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] px-3 py-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Peak Day</p>
                    <p className="mt-0.5 truncate text-sm font-bold text-[#2e844a]">
                      {loading ? "…" : stats.peakDay ? `${stats.peakDay.date} (${stats.peakDay.total})` : "—"}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
                  <div className="rounded-md border border-[#dddbda] bg-white p-3 xl:col-span-7">
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">Visits by Page</h3>
                      <span className="text-[11px] text-[#706e6b]">Top visited pages</span>
                    </div>
                    <div className="h-[210px] min-w-0 w-full">
                      {mounted && stats.pageBars.length > 0 ? (
                        <ResponsiveContainer width="100%" height={210} minWidth={0}>
                          <BarChart data={stats.pageBars} margin={{ top: 10, right: 12, left: -16, bottom: 28 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                            <XAxis dataKey="page" tick={{ fontSize: 10, fill: "#64748b" }} interval={0} angle={-20} textAnchor="end" height={45} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                            <Tooltip
                              labelFormatter={(_, payload) => payload?.[0]?.payload?.fullPage || ""}
                              contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.1)", fontSize: "12px" }}
                            />
                            <Bar dataKey="visits" fill="#0176d3" radius={[4, 4, 0, 0]} name="Visits" />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-[#706e6b]">
                          {loading ? "Loading charts..." : "No page visits recorded in this period."}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="rounded-md border border-[#dddbda] bg-white p-3 xl:col-span-5">
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">Event Breakdown</h3>
                      <span className="text-[11px] text-[#706e6b]">Visits vs Actions vs Auth</span>
                    </div>
                    <div className="h-[210px] min-w-0 w-full">
                      {mounted && stats.eventPie.length > 0 ? (
                        <ResponsiveContainer width="100%" height={210} minWidth={0}>
                          <PieChart>
                            <Pie data={stats.eventPie} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={76} paddingAngle={4} stroke="none">
                              {stats.eventPie.map((entry, idx) => (
                                <Cell key={idx} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.1)", fontSize: "12px" }} />
                            <Legend iconType="circle" wrapperStyle={{ fontSize: "11px" }} />
                          </PieChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-[#706e6b]">
                          {loading ? "Loading charts..." : "No event data recorded in this period."}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-md border border-[#dddbda] bg-white p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">Daily Activity Trend</h3>
                    <span className="text-[11px] text-[#706e6b]">Last 14 active days</span>
                  </div>
                  <div className="h-[190px] min-w-0 w-full">
                    {mounted && stats.dailyTrend.length > 0 ? (
                      <ResponsiveContainer width="100%" height={190} minWidth={0}>
                        <BarChart data={stats.dailyTrend} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                          <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                          <Tooltip contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.1)", fontSize: "12px" }} />
                          <Legend iconType="circle" wrapperStyle={{ fontSize: "11px" }} />
                          <Bar dataKey="Visits" fill="#0176d3" radius={[3, 3, 0, 0]} />
                          <Bar dataKey="Actions" fill="#2e844a" radius={[3, 3, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-[#706e6b]">
                        {loading ? "Loading trend..." : "No daily activity trend available."}
                      </div>
                    )}
                  </div>
                </div>

                <div className="overflow-hidden rounded-md border border-[#dddbda]">
                  <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#fafaf9] px-3 py-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">Page-Level Time &amp; Visit Breakdown</h3>
                    <span className="text-[11px] text-[#706e6b]">{stats.pageBreakdown.length} pages</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="salesforce-table min-w-full">
                      <thead>
                        <tr>
                          <th>Page</th>
                          <th>Visits</th>
                          <th>Total Time</th>
                          <th>Avg Time / Visit</th>
                          <th>Share</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.pageBreakdown.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-5 text-center text-xs text-[#706e6b]">
                              {loading ? "Loading..." : "No page metrics recorded."}
                            </td>
                          </tr>
                        ) : (
                          stats.pageBreakdown.slice(0, 12).map((row) => (
                            <tr key={row.page}>
                              <td className="font-semibold text-[#181818]">{row.page}</td>
                              <td>{row.visits}</td>
                              <td>{formatMs(row.timeMs)}</td>
                              <td>{formatMs(row.avgMs)}</td>
                              <td>
                                <div className="flex items-center gap-2">
                                  <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[#e5e5e5]">
                                    <div className="h-full bg-[#0176d3]" style={{ width: `${row.sharePct}%` }} />
                                  </div>
                                  <span className="text-[11px] text-[#706e6b]">{row.sharePct}%</span>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {activeSubTab === "history" && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-52">
                      <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#706e6b]" />
                      <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search history..."
                        className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white pl-8 pr-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                      />
                    </div>
                    <select
                      value={eventFilter}
                      onChange={(e) => setEventFilter(e.target.value)}
                      className="h-8 rounded-md border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                    >
                      <option value="all">All Events</option>
                      <option value="page_visit">Page Visits</option>
                      <option value="action">Actions</option>
                      <option value="auth">Login / Logout</option>
                    </select>
                    <select
                      value={pageFilter}
                      onChange={(e) => setPageFilter(e.target.value)}
                      className="h-8 max-w-[200px] rounded-md border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                    >
                      <option value="">All Pages</option>
                      {stats.pageList.map((pg) => (
                        <option key={pg} value={pg}>{pg}</option>
                      ))}
                    </select>
                  </div>
                  <span className="text-xs text-[#706e6b]">
                    Showing <span className="font-bold text-[#181818]">{filteredRecords.length}</span> records
                  </span>
                </div>

                {loading ? (
                  <TableSkeleton rows={6} cols={6} />
                ) : (
                  <div className="overflow-x-auto rounded-md border border-[#dddbda]">
                    <table className="salesforce-table min-w-full">
                      <thead>
                        <tr>
                          <SortableHeader label="Date & Time" sortKey="created_at" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                          <SortableHeader label="Event Type" sortKey="event_type" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                          <SortableHeader label="Page" sortKey="page_name" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                          <SortableHeader label="Action" sortKey="action_name" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                          <th>Details</th>
                          <SortableHeader label="Time Spent" sortKey="time_spent_ms" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                          <th className="text-right">Inspect</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredRecords.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-xs text-[#706e6b]">
                              No audit history found for the selected filters.
                            </td>
                          </tr>
                        ) : (
                          filteredRecords.map((r, idx) => (
                            <tr key={`${r.id}-${idx}`}>
                              <td className="whitespace-nowrap text-xs text-[#444444]">{formatDateTimeIST(r.created_at)}</td>
                              <td>
                                <span
                                  className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                                    r.event_type === "action"
                                      ? "border-emerald-200 bg-emerald-50 text-[#2e844a]"
                                      : r.event_type === "login" || r.event_type === "logout"
                                      ? "border-amber-200 bg-amber-50 text-[#dd7a01]"
                                      : "border-blue-200 bg-[#eef4ff] text-[#0176d3]"
                                  }`}
                                >
                                  {r.event_type}
                                </span>
                              </td>
                              <td className="text-xs font-medium text-[#181818]">{r.page_name || "—"}</td>
                              <td className="text-xs font-semibold text-[#032d60]">{describeLog(r)}</td>
                              <td className="max-w-md truncate text-xs text-[#706e6b]" title={formatDetailsText(r.details)}>
                                {formatDetailsText(r.details)}
                              </td>
                              <td className="whitespace-nowrap text-xs text-[#444444]">{formatMs(r.time_spent_ms)}</td>
                              <td className="text-right">
                                <button
                                  type="button"
                                  onClick={() => setInspectLog(r)}
                                  className="inline-flex items-center gap-1 rounded border border-[#dddbda] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0176d3] hover:bg-[#eef4ff]"
                                >
                                  <Eye size={11} />
                                  View
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeSubTab === "timeline" && (
              <div className="space-y-2">
                {loading ? (
                  <TableSkeleton rows={5} cols={4} />
                ) : filteredRecords.length === 0 ? (
                  <div className="rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] py-8 text-center text-xs text-[#706e6b]">
                    No timeline activity recorded in this period.
                  </div>
                ) : (
                  <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1">
                    {filteredRecords.map((r, idx) => {
                      const dotColor =
                        r.event_type === "action"
                          ? "bg-[#2e844a]"
                          : r.event_type === "login" || r.event_type === "logout"
                          ? "bg-[#dd7a01]"
                          : "bg-[#0176d3]";
                      const detailEntries = parseDetailsEntries(r.details);
                      return (
                        <div
                          key={`tl-${r.id}-${idx}`}
                          className="relative flex items-start gap-3 rounded-md border border-[#dddbda] bg-[#fafaf9] px-3 py-2.5 transition hover:border-[#0176d3]/60 hover:bg-white"
                        >
                          <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${dotColor}`} />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-bold text-[#032d60]">{describeLog(r)}</span>
                                <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 text-[10px] font-semibold text-[#0176d3]">
                                  {r.page_name || "—"}
                                </span>
                                {r.time_spent_ms > 0 ? (
                                  <span className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#706e6b] border border-[#dddbda]">
                                    <Clock size={10} /> {formatMs(r.time_spent_ms)}
                                  </span>
                                ) : null}
                              </div>
                              <span className="shrink-0 text-[11px] font-medium text-[#706e6b]">
                                {formatDateTimeIST(r.created_at)}
                              </span>
                            </div>
                            {detailEntries ? (
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {detailEntries.map((item, eIdx) => (
                                  <span
                                    key={eIdx}
                                    className="rounded border border-[#ecebea] bg-white px-2 py-0.5 text-[11px] text-[#444444]"
                                  >
                                    {item.label !== "Details" ? (
                                      <strong className="mr-1 font-semibold text-[#181818]">{item.label}:</strong>
                                    ) : null}
                                    {item.value}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeSubTab === "details" && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-3">
                  <h3 className="mb-2 border-b border-[#dddbda] pb-1.5 text-xs font-bold uppercase tracking-wider text-[#032d60]">
                    User Record Details
                  </h3>
                  <dl className="space-y-2 text-xs">
                    <div className="flex justify-between gap-2 border-b border-[#ecebea] pb-1.5">
                      <dt className="text-[#706e6b]">Full Name</dt>
                      <dd className="font-semibold text-[#181818]">{user?.name || "—"}</dd>
                    </div>
                    <div className="flex justify-between gap-2 border-b border-[#ecebea] pb-1.5">
                      <dt className="text-[#706e6b]">User Number</dt>
                      <dd className="font-mono font-bold text-[#0176d3]">{user?.auto_number || "—"}</dd>
                    </div>
                    <div className="flex justify-between gap-2 border-b border-[#ecebea] pb-1.5">
                      <dt className="text-[#706e6b]">Email</dt>
                      <dd className="font-medium text-[#181818]">{user?.email || "—"}</dd>
                    </div>
                    <div className="flex justify-between gap-2 border-b border-[#ecebea] pb-1.5">
                      <dt className="text-[#706e6b]">Company</dt>
                      <dd className="font-medium text-[#181818]">{user?.company || "—"}</dd>
                    </div>
                    <div className="flex justify-between gap-2 border-b border-[#ecebea] pb-1.5">
                      <dt className="text-[#706e6b]">Role</dt>
                      <dd className="font-semibold text-[#181818]">{user?.is_admin ? "Admin" : user?.role || "User"}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#706e6b]">Status</dt>
                      <dd className="font-semibold text-[#2e844a]">{user?.status || "Active"}</dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-3">
                  <h3 className="mb-2 border-b border-[#dddbda] pb-1.5 text-xs font-bold uppercase tracking-wider text-[#032d60]">
                    Audit Telemetry Summary
                  </h3>
                  <dl className="space-y-2 text-xs">
                    <div className="flex justify-between gap-2 border-b border-[#ecebea] pb-1.5">
                      <dt className="text-[#706e6b]">User Created</dt>
                      <dd className="font-medium text-[#181818]">{formatDateTimeIST(user?.created_at)}</dd>
                    </div>
                    <div className="flex justify-between gap-2 border-b border-[#ecebea] pb-1.5">
                      <dt className="text-[#706e6b]">Most Visited Page</dt>
                      <dd className="font-semibold text-[#0176d3]">{stats.topPage}</dd>
                    </div>
                    <div className="flex justify-between gap-2 border-b border-[#ecebea] pb-1.5">
                      <dt className="text-[#706e6b]">Total Sessions Today</dt>
                      <dd className="font-semibold text-[#181818]">{stats.sessions}</dd>
                    </div>
                    <div className="flex justify-between gap-2 border-b border-[#ecebea] pb-1.5">
                      <dt className="text-[#706e6b]">Total Time Spent</dt>
                      <dd className="font-semibold text-[#181818]">{formatMs(stats.totalTimeMs)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#706e6b]">Avg Time / Visit</dt>
                      <dd className="font-semibold text-[#181818]">{formatMs(stats.avgVisitMs)}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right Miscellaneous & Insights Sidebar */}
        <aside className="space-y-2.5 lg:col-span-3">
          <MiscInfoCard
            title="User Record Info"
            autoNumber={user?.auto_number || "USR"}
            autoNumberLabel="User No."
            createdAt={user?.created_at}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#f3f3f3] pb-2">
              <span className="font-medium text-[#706e6b]">Last Activity</span>
              <span className="font-medium text-[#181818]">
                {stats.latestEventAt ? formatDateTimeIST(stats.latestEventAt) : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-[#706e6b]">Auth Events</span>
              <span className="font-semibold text-[#dd7a01]">{loading ? "…" : stats.authEvents}</span>
            </div>
          </MiscInfoCard>

          <div className="rounded-lg border border-[#dddbda] bg-white p-3 shadow-2xs">
            <div className="border-b border-[#f3f3f3] pb-1.5">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#032d60]">Top Visited Pages</h3>
            </div>
            <div className="mt-2 space-y-2">
              {stats.pageBreakdown.length === 0 ? (
                <p className="text-xs text-[#706e6b]">{loading ? "Loading..." : "No visits in range."}</p>
              ) : (
                stats.pageBreakdown.slice(0, 5).map((item) => (
                  <div key={item.page} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate font-semibold text-[#181818]" title={item.page}>{item.page}</span>
                      <span className="shrink-0 font-semibold text-[#0176d3]">{item.visits}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[#e5e5e5]">
                      <div className="h-full bg-[#0176d3]" style={{ width: `${item.sharePct}%` }} />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-lg border border-[#dddbda] bg-white p-3 shadow-2xs">
            <div className="flex items-center justify-between border-b border-[#f3f3f3] pb-1.5">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#032d60]">Recent Activity</h3>
              <button
                type="button"
                onClick={() => onSubTabChange?.("history")}
                className="text-[11px] font-semibold text-[#0176d3] hover:underline"
              >
                View All
              </button>
            </div>
            <div className="mt-2 space-y-2">
              {records.length === 0 ? (
                <p className="text-xs text-[#706e6b]">{loading ? "Loading..." : "No recent logs."}</p>
              ) : (
                records.slice(0, 5).map((r, idx) => (
                  <div key={`snap-${r.id}-${idx}`} className="border-b border-[#f3f3f3] pb-1.5 last:border-b-0 last:pb-0">
                    <p className="truncate text-xs font-semibold text-[#181818]">{describeLog(r)}</p>
                    <div className="mt-0.5 flex items-center justify-between text-[10px] text-[#706e6b]">
                      <span>{r.page_name || "—"}</span>
                      <span>{formatDateTimeIST(r.created_at)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Audit Log Event Detail Inspector Modal */}
      {inspectLog ? (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setInspectLog(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#fafaf9] px-4 py-2.5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Audit Log Detail</p>
                <h3 className="text-sm font-bold text-[#032d60]">{describeLog(inspectLog)}</h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectLog(null)}
                className="rounded p-1 text-[#706e6b] hover:bg-[#e5e5e5] hover:text-[#181818]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="max-h-[70vh] space-y-2.5 overflow-y-auto p-4 text-xs">
              <div className="grid grid-cols-2 gap-2 rounded-md border border-[#dddbda] bg-[#fafaf9] p-2.5">
                <div>
                  <span className="block text-[10px] font-bold uppercase text-[#706e6b]">Timestamp (IST)</span>
                  <span className="font-semibold text-[#181818]">{formatDateTimeIST(inspectLog.created_at)}</span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold uppercase text-[#706e6b]">Event Type</span>
                  <span className="font-semibold uppercase text-[#0176d3]">{inspectLog.event_type || "—"}</span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold uppercase text-[#706e6b]">Page</span>
                  <span className="font-semibold text-[#181818]">{inspectLog.page_name || "—"}</span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold uppercase text-[#706e6b]">Time Spent</span>
                  <span className="font-semibold text-[#181818]">{formatMs(inspectLog.time_spent_ms)}</span>
                </div>
              </div>
              {inspectLog.session_id ? (
                <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] px-2.5 py-2">
                  <span className="block text-[10px] font-bold uppercase text-[#706e6b]">Session ID</span>
                  <span className="break-all font-mono text-[11px] text-[#444444]">{inspectLog.session_id}</span>
                </div>
              ) : null}
              <div className="rounded-md border border-[#dddbda] bg-white p-2.5">
                <span className="mb-1.5 block text-[10px] font-bold uppercase text-[#706e6b]">Parsed Details</span>
                <dl className="space-y-1.5">
                  {(parseDetailsEntries(inspectLog.details) || [{ label: "Details", value: "No extra metadata." }]).map((item, idx) => (
                    <div key={idx} className="flex justify-between gap-3 border-b border-[#f3f3f3] pb-1 last:border-b-0 last:pb-0">
                      <dt className="font-semibold text-[#706e6b]">{item.label}</dt>
                      <dd className="break-all text-right font-medium text-[#181818]">{item.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
            <div className="flex justify-end border-t border-[#f3f3f3] bg-[#fafaf9] px-4 py-2">
              <button
                type="button"
                onClick={() => setInspectLog(null)}
                className="rounded-full bg-[#0176d3] px-4 py-1 text-xs font-semibold text-white hover:bg-[#014486]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
