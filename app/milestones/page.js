"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Flag, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { getCurrentSessionId, getCurrentUserId } from "../../lib/getCurrentUserId";
import Avatar from "../../components/Avatar";
import SortableHeader from "../../components/SortableHeader";
import { ConfirmDialog, ExportButton, KanbanBoard, SelectionActionBar, TableSkeleton, ViewModeToggle } from "../../components/salesforce/ObjectPrimitives";
import { CreateMilestoneModal } from "../../components/salesforce/CreateMilestoneTaskModals";
import { downloadCsvFile, formatDateTimeIST } from "../../lib/objectUtils";

function formatDateLabel(value) {
  if (!value) return "-";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export default function MilestonesPage() {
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
              page_name: "Milestones",
              time_spent_ms: timeSpent,
              details: `Spent ${Math.round(timeSpent / 1000)} seconds on Milestones page`,
              session_id: getCurrentSessionId(),
            }),
          }).catch(() => {});
        })();
      }
    };
  }, []);
  const router = useRouter();
  const [milestones, setMilestones] = useState([]);
  const [loadingMilestones, setLoadingMilestones] = useState(false);
  const [pageError, setPageError] = useState("");
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState("list");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");
  const [selectedMilestoneIds, setSelectedMilestoneIds] = useState(() => new Set());
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingSelected, setDeletingSelected] = useState(false);
  const [createMilestoneOpen, setCreateMilestoneOpen] = useState(false);
  const [campaigns, setCampaigns] = useState([]);

  const onSort = (key) => {
    if (sortBy === key) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortOrder("desc");
    }
  };

  const reloadMilestones = async () => {
    try {
      const res = await fetch("/api/milestones");
      const data = await res.json();
      if (res.ok && !data?.error) {
        setMilestones(Array.isArray(data?.milestones) ? data.milestones : []);
      }
    } catch {
      // non-critical
    }
  };

  useEffect(() => {
    const loadMilestones = async () => {
      setLoadingMilestones(true);
      setPageError("");
      try {
        const [res, campsRes] = await Promise.all([
          fetch("/api/milestones"),
          fetch("/api/campaigns?all=true"),
        ]);
        const [data, campsData] = await Promise.all([res.json(), campsRes.json().catch(() => ({}))]);
        if (!res.ok || data?.error) throw new Error(data?.error || "Failed to load milestones.");
        setMilestones(Array.isArray(data?.milestones) ? data.milestones : []);
        if (campsRes.ok && Array.isArray(campsData?.campaigns)) {
          setCampaigns(campsData.campaigns);
        }
      } catch (error) {
        setPageError(error?.message || "Failed to load milestones.");
      } finally {
        setLoadingMilestones(false);
      }
    };
    loadMilestones();
  }, []);

  const milestoneRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const rows = milestones
      .map((m) => {
        const endTs = m.end_date ? new Date(`${m.end_date}T00:00:00`).getTime() : 0;
        const isOverdue =
          Boolean(m.end_date) && endTs < today.getTime() && (Number(m.progress) || 0) < 100;
        const computedStatus = isOverdue ? "Overdue" : m.status || "Not Started";
        const tasksCount = Array.isArray(m.tasks) ? m.tasks.length : Number(m.task_count) || 0;
        return {
          ...m,
          computedStatus,
          isOverdue,
          tasksCount,
          dueDateTs: endTs,
        };
      })
      .filter((m) => {
        if (!query) return true;
        return (
          String(m.title || "").toLowerCase().includes(query) ||
          String(m.auto_number || "").toLowerCase().includes(query) ||
          String(m.campaign_name || "").toLowerCase().includes(query) ||
          String(m.assignee_name || "").toLowerCase().includes(query)
        );
      });

    rows.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "auto_number") {
        cmp = String(a.auto_number || "").localeCompare(String(b.auto_number || ""), undefined, {
          numeric: true,
          sensitivity: "base",
        });
      } else if (sortBy === "name") {
        cmp = String(a.title || "").localeCompare(String(b.title || ""), undefined, { sensitivity: "base" });
      } else if (sortBy === "status") {
        cmp = String(a.computedStatus || "").localeCompare(String(b.computedStatus || ""), undefined, {
          sensitivity: "base",
        });
      } else if (sortBy === "count") {
        cmp = a.tasksCount - b.tasksCount;
      } else if (sortBy === "progress") {
        cmp = (Number(a.progress) || 0) - (Number(b.progress) || 0);
      } else if (sortBy === "assignees") {
        cmp = String(a.assignee_name || "zzz").localeCompare(String(b.assignee_name || "zzz"), undefined, {
          sensitivity: "base",
        });
      } else if (sortBy === "due_date") {
        cmp = (a.dueDateTs || Number.MAX_SAFE_INTEGER) - (b.dueDateTs || Number.MAX_SAFE_INTEGER);
      } else {
        cmp = (Date.parse(a.created_at || "") || 0) - (Date.parse(b.created_at || "") || 0);
      }
      return sortOrder === "asc" ? cmp : -cmp;
    });

    return rows;
  }, [milestones, search, sortBy, sortOrder]);

  const filteredMilestonesForKanban = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = milestones.filter(
      (m) =>
        !q ||
        String(m.title || "").toLowerCase().includes(q) ||
        String(m.campaign_name || "").toLowerCase().includes(q) ||
        String(m.auto_number || "").toLowerCase().includes(q)
    );
    list.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
    return list;
  }, [milestones, search]);

  useEffect(() => {
    setSelectedMilestoneIds((prev) => {
      if (!prev.size) return prev;
      const visible = new Set(milestoneRows.map((m) => m.id));
      const next = new Set();
      prev.forEach((id) => {
        if (visible.has(id)) next.add(id);
      });
      return next.size === prev.size ? prev : next;
    });
  }, [milestoneRows]);

  const toggleMilestoneSelected = (milestoneId, checked) => {
    setSelectedMilestoneIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(milestoneId);
      else next.delete(milestoneId);
      return next;
    });
  };

  const allSelected =
    milestoneRows.length > 0 && milestoneRows.every((m) => selectedMilestoneIds.has(m.id));

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedMilestoneIds(new Set());
    } else {
      setSelectedMilestoneIds(new Set(milestoneRows.map((m) => m.id)));
    }
  };

  const selectedMilestones = useMemo(
    () => milestoneRows.filter((m) => selectedMilestoneIds.has(m.id)),
    [milestoneRows, selectedMilestoneIds]
  );

  const handleExport = () => {
    const source = selectedMilestones.length ? selectedMilestones : milestoneRows;
    if (!source.length) return;
    downloadCsvFile({
      filename: `milestones-${new Date().toISOString().slice(0, 10)}.csv`,
      headers: [
        "Milestone No.",
        "Milestone Name",
        "Campaign",
        "Created Date",
        "Status",
        "Tasks",
        "Progress",
        "Assignee",
        "Date Range",
        "Overdue",
      ],
      rows: source.map((m) => [
        m.auto_number || "-",
        m.title || "",
        m.campaign_name && m.campaign_name !== "-" ? m.campaign_name : "General",
        formatDateTimeIST(m.created_at),
        m.computedStatus || "Not Started",
        m.tasksCount,
        `${m.progress || 0}%`,
        m.assignee_name && m.assignee_name !== "-" ? m.assignee_name : "Unassigned",
        m.start_date || m.end_date ? `${formatDateLabel(m.start_date)} to ${formatDateLabel(m.end_date)}` : "-",
        m.isOverdue ? "Yes" : "No",
      ]),
    });
  };

  const deleteSelected = () => {
    if (!selectedMilestones.length) return;
    setConfirmDeleteOpen(true);
  };

  const confirmDeleteSelected = async () => {
    if (!selectedMilestones.length) return;
    setDeletingSelected(true);
    setPageError("");
    try {
      const idsToDelete = selectedMilestones.map((m) => m.id).filter(Boolean);
      await Promise.all(idsToDelete.map((id) => fetch(`/api/milestones/${id}`, { method: "DELETE" })));
      setMilestones((prev) => prev.filter((m) => !idsToDelete.includes(m.id)));
      setSelectedMilestoneIds(new Set());
      setConfirmDeleteOpen(false);
    } catch (e) {
      setPageError(e?.message || "Failed to delete selected milestones.");
      setConfirmDeleteOpen(false);
    } finally {
      setDeletingSelected(false);
    }
  };

  const markAllAsComplete = async () => {
    if (!selectedMilestones.length) return;
    setPageError("");
    try {
      const calls = [];
      selectedMilestones.forEach((m) => {
        (m.tasks || []).forEach((t) => {
          if (t?.id && t.status !== "Completed") {
            calls.push(
              fetch(`/api/milestones/${m.id}/tasks/${t.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: "Completed" }),
              })
            );
          }
        });
      });
      await Promise.all(calls);
      const res = await fetch("/api/milestones");
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to refresh milestones.");
      setMilestones(Array.isArray(data?.milestones) ? data.milestones : []);
      setSelectedMilestoneIds(new Set());
    } catch (e) {
      setPageError(e?.message || "Failed to mark selected milestones complete.");
    }
  };

  return (
    <main className="min-h-full space-y-2.5 bg-[#f3f3f3] p-2.5 sm:p-3">
      <div className="space-y-2.5">
        <section className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0176d3] text-white">
                <Flag size={15} />
              </div>
              <div className="flex items-baseline gap-2">
                <h1 className="text-sm font-bold text-[#032d60]">Milestones</h1>
                <span className="text-[11px] font-medium text-[#706e6b]">({milestones.length})</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative w-44 sm:w-56">
                <Search
                  size={13}
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#706e6b]"
                />
                <input
                  type="text"
                  placeholder="Search campaigns or milestones..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white pl-8 pr-2.5 text-xs text-[#181818] outline-none transition focus:border-[#0176d3]"
                />
              </div>
              <ViewModeToggle view={viewMode} onChange={setViewMode} />
              <ExportButton
                onClick={handleExport}
                disabled={milestoneRows.length === 0}
                label={selectedMilestoneIds.size ? `Export (${selectedMilestoneIds.size})` : "Export"}
              />
              <button
                type="button"
                onClick={() => setCreateMilestoneOpen(true)}
                className="inline-flex h-8 items-center rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white transition hover:bg-[#014486]"
              >
                New
              </button>
            </div>
          </div>

          {pageError ? (
            <div className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-[#ba0517]">
              {pageError}
            </div>
          ) : null}
        </section>

        <section className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs">
          {loadingMilestones ? (
            <div className="p-3">
              <TableSkeleton rows={6} cols={8} />
            </div>
          ) : viewMode === "list" ? (
            milestoneRows.length === 0 ? (
              <div className="m-3 rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] p-6 text-center text-xs text-[#706e6b]">
                {milestones.length === 0 ? "No milestones yet." : "No milestones match the current search."}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="salesforce-table">
                  <thead>
                    <tr>
                      <th className="w-10 text-center">
                        <input
                          type="checkbox"
                          checked={allSelected}
                          onChange={toggleSelectAll}
                          onClick={(e) => e.stopPropagation()}
                          className="h-3.5 w-3.5 rounded border-[#c9c9c9] text-[#0176d3]"
                          aria-label="Select all milestones"
                        />
                      </th>
                      <SortableHeader label="Milestone No." sortKey="auto_number" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                      <SortableHeader label="Milestone Name" sortKey="name" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                      <SortableHeader label="Created Date" sortKey="created_at" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                      <SortableHeader label="Status" sortKey="status" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                      <SortableHeader label="Tasks" sortKey="count" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                      <SortableHeader label="Progress" sortKey="progress" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                      <SortableHeader label="Assignee" sortKey="assignees" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                      <SortableHeader label="Date Range" sortKey="due_date" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                    </tr>
                  </thead>
                  <tbody>
                    {milestoneRows.map((m) => {
                      const recordHref = `/milestones/${m.campaign_id || "general"}/${m.id}`;
                      const progressPct = Number(m.progress) || 0;
                      const assigneeName = m.assignee_name && m.assignee_name !== "-" ? m.assignee_name : "";
                      return (
                        <tr key={m.id}>
                          <td className="w-10 text-center" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={selectedMilestoneIds.has(m.id)}
                              onChange={(e) => toggleMilestoneSelected(m.id, e.target.checked)}
                              className="h-3.5 w-3.5 rounded border-[#c9c9c9] text-[#0176d3]"
                              aria-label={`Select ${m.title || m.auto_number || "milestone"}`}
                            />
                          </td>
                          <td onClick={(e) => e.stopPropagation()} className="whitespace-nowrap">
                            <Link
                              href={recordHref}
                              className="inline-block rounded bg-[#eef4ff] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                            >
                              {m.auto_number || "MS-001"}
                            </Link>
                          </td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <Link
                              href={recordHref}
                              className="font-semibold text-[#0176d3] hover:underline"
                            >
                              {m.title || "Untitled Milestone"}
                            </Link>
                          </td>
                          <td className="whitespace-nowrap text-xs text-[#444444]">
                            {formatDateTimeIST(m.created_at)}
                          </td>
                          <td>
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                                m.computedStatus === "Completed"
                                  ? "border-emerald-200 bg-emerald-50 text-[#2e844a]"
                                  : m.computedStatus === "In Progress"
                                  ? "border-blue-200 bg-[#eef4ff] text-[#0176d3]"
                                  : m.computedStatus === "Overdue"
                                  ? "border-red-200 bg-red-50 text-[#ba0517]"
                                  : "border-[#dddbda] bg-[#fafaf9] text-[#444444]"
                              }`}
                            >
                              {m.computedStatus}
                            </span>
                          </td>
                          <td>
                            <span className="inline-flex min-w-[24px] justify-center rounded-full bg-[#f3f3f3] px-2 py-0.5 text-[11px] font-bold text-[#032d60]">
                              {m.tasksCount}
                            </span>
                          </td>
                          <td>
                            <div className="flex w-28 items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                                <div className="h-full rounded-full bg-[#0176d3]" style={{ width: `${progressPct}%` }} />
                              </div>
                              <span className="w-8 text-right text-[11px] font-semibold text-[#444444]">{progressPct}%</span>
                            </div>
                          </td>
                          <td className="whitespace-nowrap">
                            {assigneeName ? (
                              <div className="flex items-center gap-1.5">
                                <Avatar name={assigneeName} imageUrl={m.assignee_avatar} size="sm" />
                                <span className="text-xs text-[#181818]">{assigneeName}</span>
                              </div>
                            ) : (
                              <span className="text-xs text-[#706e6b]">Unassigned</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap text-xs text-[#444444]">
                            {formatDateLabel(m.start_date)} to {formatDateLabel(m.end_date)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : (
            <div className="p-3">
              <KanbanBoard
                columns={["Not Started", "In Progress", "Completed", "Overdue"].map((st) => ({
                  key: st,
                  label: st,
                  items: filteredMilestonesForKanban.filter((m) => (m.status || "Not Started") === st),
                }))}
                emptyText="No milestones"
                renderCard={(m) => (
                  <article
                    key={m.id}
                    onClick={() => router.push(`/milestones/${m.campaign_id || "general"}/${m.id}`)}
                    className="cursor-pointer rounded-md border border-[#dddbda] bg-white p-3 shadow-2xs transition hover:border-[#0176d3]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/milestones/${m.campaign_id || "general"}/${m.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-xs font-semibold text-[#0176d3] hover:underline"
                      >
                        {m.title}
                      </Link>
                      <Link
                        href={`/milestones/${m.campaign_id || "general"}/${m.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="shrink-0 rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3] hover:underline"
                      >
                        {m.auto_number || "MS-001"}
                      </Link>
                    </div>
                    <p className="mt-1 text-[11px] text-[#706e6b]">
                      Created: {formatDateTimeIST(m.created_at)}
                    </p>
                    <p className="mt-1 truncate text-[11px] text-[#444444]">
                      Campaign: {m.campaign_name || "General"}
                    </p>
                    <div className="mt-2">
                      <div className="flex justify-between text-[10px] font-semibold text-[#444444]">
                        <span>Progress</span>
                        <span>{m.progress || 0}%</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-[#0176d3]" style={{ width: `${m.progress || 0}%` }} />
                      </div>
                    </div>
                  </article>
                )}
              />
            </div>
          )}
        </section>
        <SelectionActionBar
          count={selectedMilestoneIds.size}
          deleting={deletingSelected}
          onDeleteSelected={deleteSelected}
        >
          <button
            type="button"
            onClick={markAllAsComplete}
            className="rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-[#2e844a] hover:bg-emerald-100"
          >
            Mark all as Complete
          </button>
        </SelectionActionBar>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Selected Milestones"
        message={`Delete ${selectedMilestones.length} selected milestone${selectedMilestones.length === 1 ? "" : "s"}? This action cannot be undone.`}
        confirmLabel="Delete Selected"
        loading={deletingSelected}
        onConfirm={confirmDeleteSelected}
        onCancel={() => {
          if (!deletingSelected) setConfirmDeleteOpen(false);
        }}
      />

      <CreateMilestoneModal
        open={createMilestoneOpen}
        onClose={() => setCreateMilestoneOpen(false)}
        campaigns={campaigns}
        onCreated={reloadMilestones}
      />
    </main>
  );
}
