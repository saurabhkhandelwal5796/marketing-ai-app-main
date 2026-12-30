"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Megaphone, Pencil } from "lucide-react";
import { useAuditUserAndPage } from "../../lib/useAuditPageVisit";
import SortableHeader from "../../components/SortableHeader";
import { downloadCsvFile } from "../../lib/objectUtils";
import { ConfirmDialog, ExportButton, KanbanBoard, SelectionActionBar, TableSkeleton, ViewModeToggle } from "../../components/salesforce/ObjectPrimitives";

// const formatDate = (value) => {
//   if (!value) return "-";
//   const date = new Date(value);
//   if (Number.isNaN(date.getTime())) return "-";
//   return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
// };
const formatDate = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("en-IN", { 
    day: "numeric", 
    month: "short", 
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata"
  });
};


export default function CampaignListPage() {
  useAuditUserAndPage("Campaigns");
  const router = useRouter();
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [selectedCampaignIds, setSelectedCampaignIds] = useState([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [search, setSearch] = useState("");
  const PAGE_SIZE = 15;
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");
  const [isFetching, setIsFetching] = useState(false);
  const createInFlightRef = useRef(false);
  const fetchInFlightRef = useRef(false);
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState("");
  const [viewMode, setViewMode] = useState("list"); // list | kanban
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const onSort = (key) => {
    if (sortBy === key) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortOrder("asc");
    }
  };

  const loadCampaigns = useCallback(async ({ nextOffset = 0, append = false } = {}) => {
    if (fetchInFlightRef.current) return;
    fetchInFlightRef.current = true;
    setIsFetching(true);
    if (append) setLoadingMore(true);
    else setLoading(true);
    if (!append) setError("");
    try {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(nextOffset),
        sortBy: sortBy,
        sortOrder: sortOrder,
      });
      if (search.trim()) params.set("search", search.trim());
      const res = await fetch(`/api/campaigns?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to fetch campaigns.");
      const nextRows = Array.isArray(data?.campaigns) ? data.campaigns : [];
      setCampaigns((prev) => (append ? [...prev, ...nextRows] : nextRows));
      setOffset(nextOffset + nextRows.length);
      setHasMore(Boolean(data?.hasMore));
    } catch (err) {
      setError(err.message || "Failed to fetch campaigns.");
    } finally {
      fetchInFlightRef.current = false;
      setIsFetching(false);
      setLoading(false);
      setLoadingMore(false);
    }
  }, [PAGE_SIZE, search, sortBy, sortOrder]);

  useEffect(() => {
    const delay = search.trim() ? 220 : 0;
    const timer = window.setTimeout(() => {
      setOffset(0);
      loadCampaigns({ nextOffset: 0, append: false });
    }, delay);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortBy, sortOrder, search]);

  useEffect(() => {
    const onScroll = () => {
      if (!hasMore || isFetching || loading) return;
      const scrollBottom = window.innerHeight + window.scrollY;
      const pageBottom = document.documentElement.scrollHeight;
      if (pageBottom - scrollBottom < 120) {
        loadCampaigns({ nextOffset: offset, append: true });
      }
    };
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, [hasMore, isFetching, loading, loadCampaigns, offset]);

  const handleCreateNew = async () => {
    if (creating || createInFlightRef.current) return;
    createInFlightRef.current = true;
    setCreating(true);
    setError("");
    try {
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to create campaign.");
      if (!data?.campaign?.id) throw new Error("Campaign ID missing from response.");
      router.push(`/campaigns/${data.campaign.id}`);
    } catch (err) {
      setError(err.message || "Failed to create campaign.");
    } finally {
      setCreating(false);
      createInFlightRef.current = false;
    }
  };

  useEffect(() => {
    setSelectedCampaignIds([]);
  }, [search]);

  const allSelected = campaigns.length > 0 && selectedCampaignIds.length === campaigns.length;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedCampaignIds([]);
      return;
    }
    setSelectedCampaignIds(campaigns.map((item) => item.id).filter(Boolean));
  };

  const toggleSelectOne = (id) => {
    setSelectedCampaignIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };
 
  // Added
  const handleStatusChange = async (id, newStatus) => {
  const original = campaigns.find((c) => c.id === id);
  setCampaigns((prev) =>
    prev.map((c) => (c.id === id ? { ...c, status: newStatus } : c))
  );
  try {
    const res = await fetch(`/api/campaigns/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    const data = await res.json();
    if (!res.ok || data?.error) throw new Error(data?.error || "Failed to update status.");
    // if (data?.campaign) {
    //   setCampaigns((prev) =>
    //     prev.map((c) =>
    //       c.id === id
    //         ? { ...c, updated_at: data.campaign.updated_at, updated_by: data.campaign.updated_by }
    //         : c
    //     )
    //   );
    // }
    if (data?.campaign) {
      setCampaigns((prev) =>
        prev.map((c) =>
          c.id === id
            ? {
                ...c,
                status: data.campaign.status,
                updated_at: data.campaign.updated_at,
                updated_by: data.campaign.updated_by,
                last_modified_by_name: c.created_by_name || data.campaign.updated_by,
              }
            : c
        )
      );
    }
  } catch (err) {
    if (original) {
      setCampaigns((prev) =>
        prev.map((c) => (c.id === id ? { ...c, status: original.status } : c))
      );
    }
    setError(err.message || "Failed to update status.");
  }
};

const handleNameSave = async (id) => {
  const trimmed = editingName.trim();
  const original = campaigns.find((c) => c.id === id);
  setEditingId(null);
  if (!trimmed || trimmed === original?.name) return;
  setCampaigns((prev) => prev.map((c) => (c.id === id ? { ...c, name: trimmed } : c)));
  try {
    const res = await fetch(`/api/campaigns/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: trimmed }),
    });
    const data = await res.json();
    if (!res.ok || data?.error) throw new Error(data?.error || "Failed to update name.");
    if (data?.campaign) {
      setCampaigns((prev) =>
        prev.map((c) =>
          c.id === id
            ? { ...c, name: data.campaign.name, updated_at: data.campaign.updated_at, updated_by: data.campaign.updated_by, last_modified_by_name: c.created_by_name || data.campaign.updated_by }
            : c
        )
      );
    }
  } catch (err) {
    if (original) setCampaigns((prev) => prev.map((c) => (c.id === id ? { ...c, name: original.name } : c)));
    setError(err.message || "Failed to update name.");
  }
};


  //Added



  const handleExport = () => {
    const source = selectedCampaignIds.length
      ? campaigns.filter((c) => selectedCampaignIds.includes(c.id))
      : campaigns;
    if (!source.length) return;
    downloadCsvFile({
      filename: `campaigns-${new Date().toISOString().slice(0, 10)}.csv`,
      headers: [
        "Campaign No.",
        "Campaign Name",
        "Created Date",
        "Status",
        "Last Modified Date",
        "Created By",
        "Last Modified By",
      ],
      rows: source.map((item, idx) => [
        item.campaign_no || `C-${String(idx + 1).padStart(2, "0")}`,
        item.name || "Generating title...",
        formatDate(item.created_at),
        item.status || "Open",
        formatDate(item.updated_at),
        item.created_by_name || item.created_by || "-",
        item.last_modified_by_name || item.updated_by || "-",
      ]),
    });
  };

  const handleDeleteSelected = () => {
    if (!selectedCampaignIds.length || deleting) return;
    setConfirmDeleteOpen(true);
  };

  const confirmDeleteSelected = async () => {
    if (!selectedCampaignIds.length || deleting) return;
    setDeleting(true);
    setError("");
    try {
      const res = await fetch("/api/campaigns", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedCampaignIds }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || "Failed to delete one or more campaigns.");
      }
      setCampaigns((prev) => prev.filter((item) => !selectedCampaignIds.includes(item.id)));
      setSelectedCampaignIds([]);
      setConfirmDeleteOpen(false);
    } catch (err) {
      setError(err.message || "Failed to delete campaigns.");
      setConfirmDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <main className="min-h-full space-y-2.5 bg-[#f3f3f3] p-2.5 sm:p-3">
      <div className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0176d3] text-white">
              <Megaphone size={15} />
            </div>
            <div className="flex items-baseline gap-2">
              <h1 className="text-sm font-bold text-[#032d60]">Campaigns</h1>
              <span className="text-[11px] font-medium text-[#706e6b]">({campaigns.length})</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="w-full sm:w-56">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by Campaign no. or name"
                className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
              />
            </div>
            <ViewModeToggle view={viewMode} onChange={setViewMode} />
            <ExportButton
              onClick={handleExport}
              disabled={campaigns.length === 0}
              label={selectedCampaignIds.length ? `Export (${selectedCampaignIds.length})` : "Export"}
            />
            <button
              onClick={handleCreateNew}
              disabled={creating}
              className="inline-flex h-8 items-center rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white transition hover:bg-[#014486] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {creating ? "Creating..." : "New"}
            </button>
          </div>
        </div>

        {error ? (
          <div className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-[#ba0517]">
            {error}
          </div>
        ) : null}
      </div>

      <div className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs">
        {loading ? (
          <div className="p-3">
            <TableSkeleton rows={6} cols={8} />
          </div>
        ) : campaigns.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#706e6b]">No campaigns found</div>
        ) : viewMode === "list" ? (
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
                      aria-label="Select all campaigns"
                    />
                  </th>
                  <SortableHeader label="Campaign No." sortKey="campaign_no" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Campaign Name" sortKey="name" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Created Date" sortKey="created_at" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Status" sortKey="status" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Last Modified Date" sortKey="updated_at" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Created By" sortKey="created_by" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Last Modified By" sortKey="updated_by" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                </tr>
              </thead>
              <tbody>
                {campaigns.map((item, idx) => {
                  const autoNo = item.campaign_no || `C-${String(idx + 1).padStart(2, "0")}`;
                  return (
                    <tr
                      key={item.id}
                    >
                      <td className="w-10 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedCampaignIds.includes(item.id)}
                          onChange={() => toggleSelectOne(item.id)}
                          aria-label={`Select campaign ${item.name || idx + 1}`}
                        />
                      </td>
                      <td
                        onClick={(e) => e.stopPropagation()}
                        className="whitespace-nowrap"
                      >
                        <Link
                          href={`/campaigns/${item.id}`}
                          className="inline-block rounded bg-[#eef4ff] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                        >
                          {autoNo}
                        </Link>
                      </td>
                      <td className="font-medium" onClick={(e) => e.stopPropagation()}>
                        {editingId === item.id ? (
                          <input
                            autoFocus
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onBlur={() => handleNameSave(item.id)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleNameSave(item.id);
                              if (e.key === "Escape") setEditingId(null);
                            }}
                            className="w-full rounded border border-[#0176d3] px-2 py-0.5 text-xs text-[#181818] outline-none focus:ring-2 focus:ring-[#0176d3]/20"
                          />
                        ) : (
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/campaigns/${item.id}`}
                              className="font-semibold text-[#0176d3] hover:underline"
                            >
                              {item.name || "Generating title..."}
                            </Link>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(item.id);
                                setEditingName(item.name || "");
                              }}
                              title="Rename campaign"
                              aria-label="Rename campaign"
                              className="rounded p-1 text-[#706e6b] hover:bg-[#eef4ff] hover:text-[#0176d3]"
                            >
                              <Pencil size={12} />
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-xs text-[#444444]">{formatDate(item.created_at)}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <select
                          value={item.status || "Open"}
                          onChange={(e) => handleStatusChange(item.id, e.target.value)}
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold outline-none cursor-pointer ${
                            (item.status || "Open") === "Open"
                              ? "border-blue-200 bg-[#eef4ff] text-[#0176d3]"
                              : (item.status || "Open") === "In progress"
                              ? "border-amber-200 bg-amber-50 text-[#dd7a01]"
                              : "border-emerald-200 bg-emerald-50 text-[#2e844a]"
                          }`}
                        >
                          <option value="Open">Open</option>
                          <option value="In progress">In progress</option>
                          <option value="Closed">Closed</option>
                        </select>
                      </td>
                      <td className="whitespace-nowrap text-xs text-[#444444]">{formatDate(item.updated_at)}</td>
                      <td className="text-xs text-[#444444]">{item.created_by_name || item.created_by || "-"}</td>
                      <td className="text-xs text-[#444444]">{item.last_modified_by_name || item.updated_by || "-"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-3">
            <KanbanBoard
              columns={["Open", "In progress", "Closed"].map((st) => ({
                key: st,
                label: st,
                items: campaigns.filter((c) => (c.status || "Open") === st),
              }))}
              emptyText="No campaigns"
              renderCard={(item) => (
                <article
                  key={item.id}
                  onClick={() => router.push(`/campaigns/${item.id}`)}
                  className="cursor-pointer rounded-md border border-[#dddbda] bg-white p-3 shadow-2xs transition hover:border-[#0176d3]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/campaigns/${item.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs font-semibold text-[#0176d3] hover:underline"
                    >
                      {item.name || "Generating title..."}
                    </Link>
                    <Link
                      href={`/campaigns/${item.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="shrink-0 rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3] hover:underline"
                    >
                      {item.campaign_no || "C-01"}
                    </Link>
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#706e6b]">
                    Created: {formatDate(item.created_at)}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-2" onClick={(e) => e.stopPropagation()}>
                    <span className="truncate text-[11px] text-[#444444]">
                      {item.created_by_name || item.created_by || "-"}
                    </span>
                    <select
                      value={item.status || "Open"}
                      onChange={(e) => handleStatusChange(item.id, e.target.value)}
                      className="rounded-full border border-[#dddbda] bg-[#fafaf9] px-2 py-0.5 text-[11px] font-semibold text-[#181818] outline-none"
                    >
                      <option value="Open">Open</option>
                      <option value="In progress">In progress</option>
                      <option value="Closed">Closed</option>
                    </select>
                  </div>
                </article>
              )}
            />
          </div>
        )}
      </div>
      {loadingMore ? (
        <div className="text-center text-xs text-[#706e6b]">Loading more campaigns...</div>
      ) : null}

      <SelectionActionBar
        count={selectedCampaignIds.length}
        deleting={deleting}
        onDeleteSelected={handleDeleteSelected}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Selected Campaigns"
        message={`Delete ${selectedCampaignIds.length} selected campaign${selectedCampaignIds.length === 1 ? "" : "s"}? This action cannot be undone.`}
        confirmLabel="Delete Selected"
        loading={deleting}
        onConfirm={confirmDeleteSelected}
        onCancel={() => {
          if (!deleting) setConfirmDeleteOpen(false);
        }}
      />
    </main>
  );
}
