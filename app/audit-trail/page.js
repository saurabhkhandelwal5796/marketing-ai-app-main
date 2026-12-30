"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ScrollText, Search, Users, X } from "lucide-react";
import { getCurrentSessionId, getCurrentUserId } from "../../lib/getCurrentUserId";
import { getClientSession } from "../../lib/sessionClient";
import Avatar from "../../components/Avatar";
import SortableHeader from "../../components/SortableHeader";
import UserAuditRecordView from "../../components/audit/UserAuditRecordView";
import {
  ExportButton,
  KanbanBoard,
  TableSkeleton,
  ViewModeToggle,
} from "../../components/salesforce/ObjectPrimitives";
import { downloadCsvFile, formatDateTimeIST } from "../../lib/objectUtils";

function ymdLocal(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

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

export default function AuditTrailPage() {
  const [sessionUser, setSessionUser] = useState(null);
  const [summaryDate, setSummaryDate] = useState(() => ymdLocal());
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState("");
  const [statsPayload, setStatsPayload] = useState(null);

  const [allUsers, setAllUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");
  const [viewMode, setViewMode] = useState("list");

  const [selectedIds, setSelectedIds] = useState([]);
  const selectAllRef = useRef(null);
  const [exporting, setExporting] = useState(false);

  const [openUserTabs, setOpenUserTabs] = useState([]);
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState("overview");
  const deepLinkHandledRef = useRef(false);

  useEffect(() => {
    let m = true;
    (async () => {
      try {
        const user = await getClientSession();
        if (m) setSessionUser(user || null);
      } catch {
        if (m) setSessionUser(null);
      }
    })();
    return () => {
      m = false;
    };
  }, []);

  useEffect(() => {
    if (!sessionUser?.id) return;
    let m = true;
    (async () => {
      try {
        const res = await fetch("/api/users?pageSize=100&page=1");
        const data = await res.json();
        if (!m) return;
        if (res.ok && !data?.error && Array.isArray(data.users)) {
          setAllUsers(data.users);
        } else {
          setAllUsers([sessionUser]);
        }
      } catch {
        if (m) setAllUsers([sessionUser]);
      } finally {
        if (m) setUsersLoading(false);
      }
    })();
    return () => {
      m = false;
    };
  }, [sessionUser]);

  // Preserve page visit telemetry on unmount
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
              page_name: "Audit Trail",
              time_spent_ms: timeSpent,
              details: `Spent ${Math.round(timeSpent / 1000)} seconds on Audit Trail page`,
              session_id: getCurrentSessionId(),
            }),
          }).catch(() => {});
        })();
      }
    };
  }, []);

  const loadSummary = useCallback(async () => {
    setStatsLoading(true);
    setStatsError("");
    try {
      const res = await fetch(`/api/audit?summary=1&date=${encodeURIComponent(summaryDate)}`);
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to load audit summary.");
      setStatsPayload(data);
    } catch (e) {
      setStatsError(e?.message || "Failed to load audit summary.");
    } finally {
      setStatsLoading(false);
    }
  }, [summaryDate]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const syncUserIdUrl = useCallback((tabId) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (!tabId || tabId === "overview") url.searchParams.delete("userId");
    else url.searchParams.set("userId", tabId);
    window.history.replaceState({}, "", url.toString());
  }, []);

  const openUserWorkspaceTab = useCallback(
    (user) => {
      if (!user?.id) return;
      setOpenUserTabs((prev) => {
        if (prev.some((t) => t.id === user.id)) return prev;
        return [...prev, { id: user.id, user, subTab: "overview" }];
      });
      setActiveWorkspaceTab(user.id);
      syncUserIdUrl(user.id);
    },
    [syncUserIdUrl]
  );

  const closeUserWorkspaceTab = useCallback(
    (userId) => {
      const idx = openUserTabs.findIndex((t) => t.id === userId);
      const next = openUserTabs.filter((t) => t.id !== userId);
      setOpenUserTabs(next);
      if (activeWorkspaceTab === userId) {
        const fallback = next[idx - 1]?.id || next[0]?.id || "overview";
        setActiveWorkspaceTab(fallback);
        syncUserIdUrl(fallback);
      }
    },
    [openUserTabs, activeWorkspaceTab, syncUserIdUrl]
  );

  const returnToList = useCallback(() => {
    setActiveWorkspaceTab("overview");
    syncUserIdUrl("overview");
  }, [syncUserIdUrl]);

  const updateUserSubTab = useCallback((userId, subTab) => {
    setOpenUserTabs((prev) =>
      prev.map((t) => (t.id === userId ? { ...t, subTab } : t))
    );
  }, []);

  // Support deep link /audit-trail?userId=... from Dashboard or shared links
  useEffect(() => {
    if (deepLinkHandledRef.current || !allUsers.length || typeof window === "undefined") return;
    const requestedId = new URLSearchParams(window.location.search).get("userId");
    deepLinkHandledRef.current = true;
    if (!requestedId) return;
    const target = allUsers.find((u) => u.id === requestedId);
    if (target) openUserWorkspaceTab(target);
  }, [allUsers, openUserWorkspaceTab]);

  const summaryByUserId = useMemo(() => {
    const map = new Map();
    for (const row of statsPayload?.userSummaries || []) {
      if (row?.user?.id) map.set(row.user.id, row);
    }
    return map;
  }, [statsPayload]);

  const onSort = (key) => {
    if (sortBy === key) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortOrder(
        key === "created_at" || key === "actionsToday" || key === "timeSpentMsToday" ? "desc" : "asc"
      );
    }
  };

  const sortedUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allUsers
      .map((u, idx) => {
        const summary = summaryByUserId.get(u.id);
        return {
          ...u,
          autoNumberDisplay: u.auto_number || `USR-${String(idx + 1).padStart(3, "0")}`,
          roleLabel: u.is_admin ? "Admin" : u.role || "User",
          statusLabel: u.status || "Active",
          actionsToday: summary?.actionsToday ?? 0,
          timeSpentMsToday: summary?.timeSpentMsToday ?? 0,
          mostUsedPage: summary?.mostUsedPage || "—",
          lastSeen: summary?.lastSeen || null,
        };
      })
      .filter((u) => {
        if (roleFilter !== "all" && u.roleLabel.toLowerCase() !== roleFilter.toLowerCase()) return false;
        if (statusFilter !== "all" && u.statusLabel.toLowerCase() !== statusFilter.toLowerCase()) return false;
        if (!q) return true;
        return [u.autoNumberDisplay, u.name, u.email, u.roleLabel, u.statusLabel, u.mostUsedPage]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "actionsToday" || sortBy === "timeSpentMsToday") {
        cmp = (Number(a[sortBy]) || 0) - (Number(b[sortBy]) || 0);
      } else if (sortBy === "created_at") {
        cmp = (Date.parse(a.created_at || "") || 0) - (Date.parse(b.created_at || "") || 0);
      } else if (sortBy === "role") {
        cmp = String(a.roleLabel).localeCompare(String(b.roleLabel), undefined, { sensitivity: "base" });
      } else if (sortBy === "status") {
        cmp = String(a.statusLabel).localeCompare(String(b.statusLabel), undefined, { sensitivity: "base" });
      } else if (sortBy === "auto_number") {
        cmp = String(a.autoNumberDisplay).localeCompare(String(b.autoNumberDisplay), undefined, { numeric: true, sensitivity: "base" });
      } else {
        cmp = String(a[sortBy] || "").localeCompare(String(b[sortBy] || ""), undefined, {
          numeric: true,
          sensitivity: "base",
        });
      }
      return sortOrder === "asc" ? cmp : -cmp;
    });

    return list;
  }, [allUsers, summaryByUserId, search, roleFilter, statusFilter, sortBy, sortOrder]);

  useEffect(() => {
    const visible = new Set(sortedUsers.map((u) => u.id));
    setSelectedIds((prev) => prev.filter((id) => visible.has(id)));
  }, [sortedUsers]);

  const allSelected = useMemo(
    () => sortedUsers.length > 0 && sortedUsers.every((u) => selectedIds.includes(u.id)),
    [sortedUsers, selectedIds]
  );

  const someSelected = useMemo(
    () => sortedUsers.some((u) => selectedIds.includes(u.id)) && !allSelected,
    [sortedUsers, selectedIds, allSelected]
  );

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
      return;
    }
    setSelectedIds(sortedUsers.map((u) => u.id));
  };

  const handleExport = async () => {
    const rowsToExport = selectedIds.length
      ? sortedUsers.filter((u) => selectedIds.includes(u.id))
      : sortedUsers;
    if (!rowsToExport.length) return;

    setExporting(true);
    try {
      downloadCsvFile({
        filename: `audit-trail-users-${summaryDate}.csv`,
        headers: [
          "User No.",
          "User Name",
          "Created Date",
          "Status",
          "Role",
          "Email",
          "Actions",
          "Time Spent",
          "Top Page",
        ],
        rows: rowsToExport.map((u) => [
          u.autoNumberDisplay,
          u.name || "-",
          formatDateTimeIST(u.created_at),
          u.statusLabel,
          u.roleLabel,
          u.email || "-",
          u.actionsToday,
          formatMs(u.timeSpentMsToday),
          u.mostUsedPage || "-",
        ]),
      });
    } finally {
      setExporting(false);
    }
  };

  const activeTabObj = useMemo(
    () => openUserTabs.find((t) => t.id === activeWorkspaceTab) || null,
    [openUserTabs, activeWorkspaceTab]
  );

  return (
    <main className="min-h-full space-y-2.5 bg-[#f3f3f3] p-2.5 sm:p-3 text-[#181818]">
      {/* Salesforce Lightning Console Workspace Tabs (visible when user record tabs are open) */}
      {openUserTabs.length > 0 ? (
        <div className="flex items-center gap-1 overflow-x-auto rounded-lg border border-[#dddbda] bg-white px-2 pt-1.5 shadow-2xs">
          <button
            type="button"
            onClick={returnToList}
            className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-1.5 text-xs font-semibold transition ${
              activeWorkspaceTab === "overview"
                ? "border-[#0176d3] bg-[#eef4ff]/60 text-[#0176d3]"
                : "border-transparent text-[#706e6b] hover:bg-[#f3f3f3] hover:text-[#181818]"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Audit Trail List</span>
          </button>

          {openUserTabs.map((tab) => {
            const isActive = activeWorkspaceTab === tab.id;
            return (
              <div
                key={tab.id}
                onClick={() => {
                  setActiveWorkspaceTab(tab.id);
                  if (typeof window !== "undefined") {
                    const url = new URL(window.location.href);
                    url.searchParams.set("userId", tab.id);
                    window.history.replaceState({}, "", url.toString());
                  }
                }}
                role="tab"
                aria-selected={isActive}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setActiveWorkspaceTab(tab.id);
                  }
                }}
                className={`group inline-flex max-w-[210px] shrink-0 cursor-pointer items-center gap-1.5 border-b-2 px-2.5 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? "border-[#0176d3] bg-[#eef4ff]/60 text-[#0176d3]"
                    : "border-transparent text-[#444444] hover:bg-[#f3f3f3] hover:text-[#181818]"
                }`}
              >
                <Avatar name={tab.user.name} imageUrl={tab.user.avatar} size="xs" />
                <span className="truncate">{tab.user.name || "User"}</span>
                <button
                  type="button"
                  aria-label={`Close ${tab.user.name} tab`}
                  onClick={(e) => {
                    e.stopPropagation();
                    closeUserWorkspaceTab(tab.id);
                  }}
                  className="ml-0.5 rounded p-0.5 text-[#706e6b] opacity-70 transition hover:bg-[#dddbda] hover:text-[#181818] group-hover:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      ) : null}

      {activeTabObj ? (
        <UserAuditRecordView
          key={activeTabObj.id}
          user={activeTabObj.user}
          isAdmin={!!sessionUser?.is_admin}
          activeSubTab={activeTabObj.subTab}
          onSubTabChange={(subTab) => updateUserSubTab(activeTabObj.id, subTab)}
          onBack={returnToList}
        />
      ) : (
        <>
          {/* Salesforce Object List Header */}
          <section className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0176d3] text-white">
                  <ScrollText size={15} />
                </div>
                <h1 className="text-sm font-bold text-[#032d60]">Audit Trail</h1>
                <span className="rounded bg-[#f3f3f3] px-1.5 py-0.5 text-[11px] font-semibold text-[#706e6b]">
                  {sortedUsers.length}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="relative w-full sm:w-52">
                  <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#706e6b]" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search user name, email, role..."
                    className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white pl-8 pr-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                  />
                </div>
                <input
                  type="date"
                  value={summaryDate}
                  onChange={(e) => setSummaryDate(e.target.value)}
                  aria-label="Audit date"
                  className="h-8 rounded-md border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                />
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  aria-label="Filter by role"
                  className="h-8 rounded-md border border-[#c9c9c9] bg-white px-2 text-xs font-medium text-[#181818] outline-none focus:border-[#0176d3]"
                >
                  <option value="all">All Roles</option>
                  <option value="Admin">Admin</option>
                  <option value="User">User</option>
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filter by status"
                  className="h-8 rounded-md border border-[#c9c9c9] bg-white px-2 text-xs font-medium text-[#181818] outline-none focus:border-[#0176d3]"
                >
                  <option value="all">All Status</option>
                  <option value="Active">Active</option>
                  <option value="Pending">Pending</option>
                  <option value="Inactive">Inactive</option>
                </select>
                <ViewModeToggle view={viewMode} onChange={setViewMode} />
                <ExportButton
                  onClick={handleExport}
                  disabled={sortedUsers.length === 0 || exporting}
                  label={selectedIds.length ? `Export (${selectedIds.length})` : "Export"}
                />
              </div>
            </div>

            {statsError ? (
              <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
                {statsError}
              </div>
            ) : null}
          </section>

          {/* Salesforce List View / Kanban View */}
          <section className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs">
            {usersLoading || statsLoading ? (
              <div className="p-3">
                <TableSkeleton rows={6} cols={9} />
              </div>
            ) : sortedUsers.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#eef4ff] text-[#0176d3]">
                  <Users size={24} />
                </div>
                <h3 className="text-sm font-semibold text-[#181818]">No audit records found</h3>
                <p className="mt-1 text-xs text-[#706e6b]">Try adjusting your search or filter criteria.</p>
              </div>
            ) : viewMode === "list" ? (
              <div className="overflow-x-auto">
                <table className="salesforce-table min-w-full">
                  <thead>
                    <tr>
                      <th className="w-10 text-center">
                        <input
                          ref={selectAllRef}
                          type="checkbox"
                          checked={allSelected}
                          onChange={toggleSelectAll}
                          aria-label="Select all users"
                          className="h-3.5 w-3.5 cursor-pointer accent-[#0176d3]"
                        />
                      </th>
                      <SortableHeader label="User No." sortKey="auto_number" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                      <SortableHeader label="User Name" sortKey="name" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                      <SortableHeader label="Created Date" sortKey="created_at" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                      <SortableHeader label="Status" sortKey="status" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                      <SortableHeader label="Role" sortKey="role" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                      <SortableHeader label="Email" sortKey="email" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                      <SortableHeader label="Actions" sortKey="actionsToday" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                      <SortableHeader label="Time Spent" sortKey="timeSpentMsToday" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                      <SortableHeader label="Top Page" sortKey="mostUsedPage" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                    </tr>
                  </thead>
                  <tbody>
                    {sortedUsers.map((u) => {
                      const isSelected = selectedIds.includes(u.id);
                      const statusStyles =
                        u.statusLabel === "Active"
                          ? "border-emerald-200 bg-emerald-50 text-[#2e844a]"
                          : u.statusLabel === "Pending"
                          ? "border-amber-200 bg-amber-50 text-[#dd7a01]"
                          : "border-red-200 bg-red-50 text-[#ba0517]";

                      return (
                        <tr key={u.id} className={isSelected ? "bg-[#eef4ff]/60" : ""}>
                          <td className="w-10 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelect(u.id)}
                              aria-label={`Select ${u.name}`}
                              className="h-3.5 w-3.5 cursor-pointer accent-[#0176d3]"
                            />
                          </td>
                          <td className="whitespace-nowrap">
                            <Link
                              href={`/audit-trail?userId=${encodeURIComponent(u.id)}`}
                              onClick={(e) => {
                                e.preventDefault();
                                openUserWorkspaceTab(u);
                              }}
                              className="inline-block rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                            >
                              {u.autoNumberDisplay}
                            </Link>
                          </td>
                          <td>
                            <div className="flex items-center gap-2">
                              <Avatar name={u.name} imageUrl={u.avatar} size="xs" />
                              <Link
                                href={`/audit-trail?userId=${encodeURIComponent(u.id)}`}
                                onClick={(e) => {
                                  e.preventDefault();
                                  openUserWorkspaceTab(u);
                                }}
                                className="font-semibold text-[#0176d3] hover:underline"
                              >
                                {u.name || "—"}
                              </Link>
                            </div>
                          </td>
                          <td className="whitespace-nowrap text-xs text-[#444444]">
                            {formatDateTimeIST(u.created_at)}
                          </td>
                          <td>
                            <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusStyles}`}>
                              {u.statusLabel}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                u.is_admin ? "bg-[#eef4ff] text-[#0176d3]" : "bg-[#f3f3f3] text-[#444444]"
                              }`}
                            >
                              {u.roleLabel}
                            </span>
                          </td>
                          <td className="text-xs text-[#444444]">{u.email || "—"}</td>
                          <td className="font-semibold text-[#181818]">{u.actionsToday}</td>
                          <td className="whitespace-nowrap text-xs text-[#444444]">{formatMs(u.timeSpentMsToday)}</td>
                          <td className="max-w-[160px] truncate text-xs text-[#444444]" title={u.mostUsedPage}>
                            {u.mostUsedPage || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-3">
                <KanbanBoard
                  columns={["Active", "Pending", "Inactive"].map((st) => ({
                    key: st,
                    label: st,
                    items: sortedUsers.filter((u) => u.statusLabel === st),
                  }))}
                  emptyText="No users"
                  renderCard={(u) => (
                    <article
                      key={u.id}
                      className="rounded-md border border-[#dddbda] bg-white p-3 shadow-2xs transition hover:border-[#0176d3]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <Avatar name={u.name} imageUrl={u.avatar} size="xs" />
                          <Link
                            href={`/audit-trail?userId=${encodeURIComponent(u.id)}`}
                            onClick={(e) => {
                              e.preventDefault();
                              openUserWorkspaceTab(u);
                            }}
                            className="truncate text-xs font-semibold text-[#0176d3] hover:underline"
                          >
                            {u.name || "—"}
                          </Link>
                        </div>
                        <Link
                          href={`/audit-trail?userId=${encodeURIComponent(u.id)}`}
                          onClick={(e) => {
                            e.preventDefault();
                            openUserWorkspaceTab(u);
                          }}
                          className="shrink-0 rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3] hover:underline"
                        >
                          {u.autoNumberDisplay}
                        </Link>
                      </div>
                      <p className="mt-1.5 truncate text-[11px] text-[#706e6b]">{u.email || "—"}</p>
                      <div className="mt-2 flex items-center justify-between border-t border-[#f3f3f3] pt-2 text-[11px] text-[#444444]">
                        <span>{u.actionsToday} actions</span>
                        <span>{formatMs(u.timeSpentMsToday)}</span>
                      </div>
                    </article>
                  )}
                />
              </div>
            )}
          </section>

          {selectedIds.length > 0 ? (
            <div className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full border border-[#dddbda] bg-white px-4 py-2 shadow-xl">
              <span className="text-xs font-semibold text-[#181818]">{selectedIds.length} selected</span>
              <button
                type="button"
                onClick={handleExport}
                disabled={exporting}
                className="rounded-full border border-[#0176d3] bg-[#eef4ff] px-3 py-1 text-xs font-semibold text-[#0176d3] hover:bg-[#dcebff] disabled:opacity-50"
              >
                Export Selected
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="rounded-full border border-[#dddbda] bg-white px-3 py-1 text-xs font-semibold text-[#444444] hover:bg-[#f3f3f3]"
              >
                Clear
              </button>
            </div>
          ) : null}
        </>
      )}
    </main>
  );
}
