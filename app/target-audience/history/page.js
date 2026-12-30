"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { downloadCsvFile } from "../../../lib/objectUtils";
import { ConfirmDialog, ExportButton, SelectionActionBar } from "../../../components/salesforce/ObjectPrimitives";
import {
  Calendar,
  Search,
  Star,
  Trash2,
  Play,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ArrowUpDown,
  Download,
  X,
  Building2,
  UserCheck
} from "lucide-react";

const cx = (...classes) => classes.filter(Boolean).join(" ");

export default function TargetAudienceHistoryPage() {
  const router = useRouter();
  
  // Storage State
  const [history, setHistory] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [confirmBulkDeleteOpen, setConfirmBulkDeleteOpen] = useState(false);
  const selectAllRef = useRef(null);
  
  // Search, Filters & Pagination State
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState("all"); // all | favorites
  const [sortField, setSortField] = useState("createdAt"); // createdAt | sessionName | results
  const [sortOrder, setSortOrder] = useState("desc"); // asc | desc
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Selected Session Details Drawer
  const [selectedSession, setSelectedSession] = useState(null);

  // Load history on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem("target_audience_history");
      if (stored) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setHistory(JSON.parse(stored));
      }
    } catch (e) {
      console.error("Failed to load history from localStorage:", e);
    }
  }, []);

  // Update localStorage when history changes
  const saveHistoryToStore = (updatedHistory) => {
    setHistory(updatedHistory);
    try {
      localStorage.setItem("target_audience_history", JSON.stringify(updatedHistory));
    } catch (e) {
      console.error("Failed to save updated history:", e);
    }
  };

  // Toggle Favorite Status
  const toggleFavorite = (sessionId, e) => {
    if (e) e.stopPropagation();
    const updated = history.map(s => {
      if (s.id === sessionId) {
        return { ...s, favorite: !s.favorite, updatedAt: new Date().toISOString() };
      }
      return s;
    });
    saveHistoryToStore(updated);
    if (selectedSession && selectedSession.id === sessionId) {
      setSelectedSession(prev => ({ ...prev, favorite: !prev.favorite }));
    }
  };

  // Delete Session
  const deleteSession = (sessionId, e) => {
    if (e) e.stopPropagation();
    const conf = window.confirm("Are you sure you want to delete this session?");
    if (!conf) return;

    const updated = history.filter(s => s.id !== sessionId);
    saveHistoryToStore(updated);

    // If deleting currently active session on the main page, clear its reference
    try {
      const currentActive = localStorage.getItem("target_audience_current_session_id");
      if (currentActive === sessionId) {
        localStorage.removeItem("target_audience_current_session_id");
        localStorage.removeItem("target_audience_chat_messages");
        localStorage.removeItem("target_audience_companies");
        localStorage.removeItem("target_audience_employees");
        localStorage.removeItem("target_audience_batches_count");
      }
    } catch (err) {}

    if (selectedSession && selectedSession.id === sessionId) {
      setSelectedSession(null);
    }
    setSelectedIds((prev) => prev.filter((id) => id !== sessionId));
  };

  // Toggle Sorting
  const requestSort = (field) => {
    if (sortField === field) {
      setSortOrder(prev => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortOrder("desc");
    }
    setCurrentPage(1);
  };

  // Open & Resume Session
  const openSession = (sessionId) => {
    router.push(`/target-audience?session=${sessionId}`);
  };

  // Filter history
  const filteredHistory = history.filter(s => {
    if (filterTab === "favorites" && !s.favorite) return false;
    
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      
      const matchName = (s.sessionName || "").toLowerCase().includes(q);
      const matchPrompt = (s.prompt || "").toLowerCase().includes(q);
      
      const formattedDate = new Date(s.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase();
      const matchDate = formattedDate.includes(q);
      
      const matchIndustry = s.results?.companies?.some(c => 
        (c.industry || "").toLowerCase().includes(q) || (c.sector || "").toLowerCase().includes(q)
      ) || false;

      if (!matchName && !matchPrompt && !matchDate && !matchIndustry) return false;
    }
    return true;
  });

  // Sort history
  const sortedHistory = [...filteredHistory].sort((a, b) => {
    let valA, valB;
    if (sortField === "createdAt") {
      valA = new Date(a.createdAt).getTime();
      valB = new Date(b.createdAt).getTime();
    } else if (sortField === "sessionName") {
      valA = (a.sessionName || "").toLowerCase();
      valB = (b.sessionName || "").toLowerCase();
    } else if (sortField === "results") {
      valA = (a.results?.companies?.length || 0) + (a.results?.employees?.length || 0);
      valB = (b.results?.companies?.length || 0) + (b.results?.employees?.length || 0);
    }
    
    if (valA < valB) return sortOrder === "asc" ? -1 : 1;
    if (valA > valB) return sortOrder === "asc" ? 1 : -1;
    return 0;
  });

  // Pagination
  const totalPages = Math.ceil(sortedHistory.length / itemsPerPage) || 1;
  const paginatedHistory = sortedHistory.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const existingIds = new Set(history.map((s) => s.id));
  const activeSelectedIds = selectedIds.filter((id) => existingIds.has(id));
  const visibleIds = paginatedHistory.map((s) => s.id).filter(Boolean);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => activeSelectedIds.includes(id));
  const someSelected = visibleIds.some((id) => activeSelectedIds.includes(id)) && !allSelected;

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
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const confirmBulkDelete = () => {
    if (!activeSelectedIds.length) return;
    const selectedSet = new Set(activeSelectedIds);
    const updated = history.filter((s) => !selectedSet.has(s.id));
    saveHistoryToStore(updated);
    try {
      const currentActive = localStorage.getItem("target_audience_current_session_id");
      if (currentActive && selectedSet.has(currentActive)) {
        localStorage.removeItem("target_audience_current_session_id");
        localStorage.removeItem("target_audience_chat_messages");
        localStorage.removeItem("target_audience_companies");
        localStorage.removeItem("target_audience_employees");
        localStorage.removeItem("target_audience_batches_count");
      }
    } catch {}
    if (selectedSession && selectedSet.has(selectedSession.id)) {
      setSelectedSession(null);
    }
    setSelectedIds([]);
    setConfirmBulkDeleteOpen(false);
  };

  const handleExportHistory = () => {
    const source = activeSelectedIds.length
      ? sortedHistory.filter((s) => activeSelectedIds.includes(s.id))
      : sortedHistory;
    if (!source.length) return;
    downloadCsvFile({
      filename: `target-audience-history-${new Date().toISOString().slice(0, 10)}.csv`,
      headers: ["Date", "Session Name", "Prompt", "Companies", "Employees", "Exported"],
      rows: source.map((sess) => [
        sess.createdAt ? new Date(sess.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "-",
        sess.sessionName || "",
        sess.prompt || "",
        sess.results?.companies?.length || 0,
        sess.results?.employees?.length || 0,
        sess.exported === "Yes" ? "Yes" : "No",
      ]),
    });
  };

  const handlePrevPage = () => {
    if (currentPage > 1) setCurrentPage(prev => prev - 1);
  };

  const handleNextPage = () => {
    if (currentPage < totalPages) setCurrentPage(prev => prev + 1);
  };

  return (
    <main className="min-h-full bg-[#f3f3f3] p-2.5 sm:p-3">
      <div className="w-full space-y-2.5">
        
        {/* Header */}
        <section className="flex flex-col justify-between gap-2 rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs sm:flex-row sm:items-center">
          <h1 className="text-sm font-bold text-[#032d60]">Target Audience History</h1>
          <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-center">
            <ExportButton
              onClick={handleExportHistory}
              disabled={sortedHistory.length === 0}
              label={activeSelectedIds.length ? `Export (${activeSelectedIds.length})` : "Export"}
            />
            <Link
              href="/target-audience"
              className="inline-flex h-8 items-center rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white transition hover:bg-[#014486]"
            >
              New
            </Link>
          </div>
        </section>

        {/* Filter Controls & Search */}
        <section className="flex flex-col items-center justify-between gap-3 rounded-lg border border-[#dddbda] bg-white px-3.5 py-2.5 shadow-2xs md:flex-row">
          {/* Tabs */}
          <div className="inline-flex w-full items-center gap-1 rounded-md border border-[#dddbda] bg-[#f3f3f3] p-0.5 md:w-auto">
            <button
              type="button"
              onClick={() => { setFilterTab("all"); setCurrentPage(1); }}
              className={cx(
                "flex-1 rounded px-3 py-1 text-center text-xs font-semibold transition md:flex-initial",
                filterTab === "all" ? "bg-white text-[#0176d3] shadow-2xs" : "text-[#706e6b] hover:text-[#181818]"
              )}
            >
              All Sessions
            </button>
            <button
              type="button"
              onClick={() => { setFilterTab("favorites"); setCurrentPage(1); }}
              className={cx(
                "flex flex-1 items-center justify-center gap-1 rounded px-3 py-1 text-center text-xs font-semibold transition md:flex-initial",
                filterTab === "favorites" ? "bg-white text-amber-600 shadow-2xs" : "text-[#706e6b] hover:text-[#181818]"
              )}
            >
              <Star size={12} className={filterTab === "favorites" ? "fill-amber-500 text-amber-500" : "text-amber-500"} /> Favorites
            </button>
          </div>

          {/* Search Box */}
          <div className="relative w-full md:max-w-sm">
            <Search className="absolute left-2.5 top-2 h-4 w-4 text-[#706e6b]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
              placeholder="Search by prompt, name, date, or industry..."
              className="h-8 w-full rounded-md border border-[#dddbda] bg-white pl-8 pr-3 text-xs text-[#181818] outline-none transition focus:border-[#0176d3]"
            />
          </div>
        </section>

        {/* History Table Card */}
        <section className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="salesforce-table w-full min-w-[700px] border-collapse text-left text-xs">
              <thead>
                <tr>
                  <th className="w-10 text-center">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all sessions"
                      className="h-3.5 w-3.5 cursor-pointer accent-[#0176d3]"
                    />
                  </th>
                  <th>
                    <button
                      type="button"
                      onClick={() => requestSort("createdAt")}
                      className="flex items-center gap-1 font-bold text-[#706e6b] hover:text-[#181818]"
                    >
                      Date <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      onClick={() => requestSort("sessionName")}
                      className="flex items-center gap-1 font-bold text-[#706e6b] hover:text-[#181818]"
                    >
                      Session Name <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      onClick={() => requestSort("results")}
                      className="flex items-center gap-1 font-bold text-[#706e6b] hover:text-[#181818]"
                    >
                      Results <ArrowUpDown size={12} />
                    </button>
                  </th>
                  <th>Exported</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedHistory.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-xs font-medium text-[#706e6b]">
                      No historical sessions match your criteria.
                    </td>
                  </tr>
                ) : (
                  paginatedHistory.map((sess) => {
                    const companiesCount = sess.results?.companies?.length || 0;
                    const employeesCount = sess.results?.employees?.length || 0;
                    const dateFormatted = new Date(sess.createdAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric"
                    });
                    const isSelected = selectedIds.includes(sess.id);
                    
                    return (
                      <tr
                        key={sess.id}
                        className={`group ${isSelected ? "bg-[#eef4ff]/60" : ""}`}
                      >
                        <td className="w-10 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(sess.id)}
                            aria-label={`Select session ${sess.sessionName || ""}`}
                            className="h-3.5 w-3.5 cursor-pointer accent-[#0176d3]"
                          />
                        </td>
                        <td className="whitespace-nowrap font-medium text-[#706e6b]">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar size={13} className="text-[#706e6b]" /> {dateFormatted}
                          </span>
                        </td>
                        <td className="font-semibold text-[#0176d3]">
                          <button
                            type="button"
                            onClick={() => setSelectedSession(sess)}
                            className="block max-w-[260px] cursor-pointer truncate text-left font-semibold text-[#0176d3] hover:underline"
                            title={sess.sessionName}
                          >
                            {sess.sessionName}
                          </button>
                          <div className="max-w-[260px] truncate text-[10px] font-normal text-[#706e6b]" title={sess.prompt}>
                            {sess.prompt}
                          </div>
                        </td>
                        <td className="font-medium text-[#181818]">
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded bg-[#eef4ff] px-1.5 py-0.5 text-[10px] font-bold text-[#0176d3]">
                              <Building2 size={10} /> {companiesCount} Co
                            </span>
                            {employeesCount > 0 && (
                              <span className="inline-flex items-center gap-1 rounded bg-[#f3f3f3] px-1.5 py-0.5 text-[10px] font-bold text-[#032d60]">
                                <UserCheck size={10} /> {employeesCount} Emp
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          {sess.exported === "Yes" ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#2e844a]">
                              ✓ Yes <span className="rounded bg-[#e6f4ea] px-1 text-[10px] font-bold">x{sess.exportCount || 1}</span>
                            </span>
                          ) : (
                            <span className="text-[#706e6b]">No</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={(e) => toggleFavorite(sess.id, e)}
                              className="rounded border border-[#dddbda] bg-white p-1 text-[#706e6b] transition hover:bg-[#f3f3f3] hover:text-amber-500"
                              title={sess.favorite ? "Unfavorite" : "Favorite"}
                            >
                              <Star size={13} className={cx(sess.favorite ? "fill-amber-500 text-amber-500" : "")} />
                            </button>
                            <button
                              type="button"
                              onClick={() => openSession(sess.id)}
                              className="rounded border border-[#dddbda] bg-white p-1 text-[#0176d3] transition hover:bg-[#eef4ff]"
                              title="Resume Session"
                            >
                              <Play size={13} fill="currentColor" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => deleteSession(sess.id, e)}
                              className="rounded border border-[#dddbda] bg-white p-1 text-[#706e6b] transition hover:bg-red-50 hover:text-[#c23934]"
                              title="Delete Session"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-[#dddbda] bg-[#fafaf9] px-4 py-2.5">
              <span className="text-xs font-semibold text-[#706e6b]">
                Page <span className="font-bold text-[#181818]">{currentPage}</span> of <span className="font-bold text-[#181818]">{totalPages}</span>
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={handlePrevPage}
                  className="inline-flex items-center gap-1 rounded-md border border-[#dddbda] bg-white px-2.5 py-1 text-xs font-semibold text-[#181818] transition hover:bg-[#f3f3f3] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ChevronLeft size={13} /> Previous
                </button>
                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={handleNextPage}
                  className="inline-flex items-center gap-1 rounded-md border border-[#dddbda] bg-white px-2.5 py-1 text-xs font-semibold text-[#181818] transition hover:bg-[#f3f3f3] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Next <ChevronRight size={13} />
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Details Side Drawer Panel */}
      {selectedSession && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs">
          <div className="flex h-screen w-full max-w-lg flex-col justify-between border-l border-[#dddbda] bg-white shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#fafaf9] px-4 py-3">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-[#032d60]" title={selectedSession.sessionName}>
                  {selectedSession.sessionName}
                </h3>
                <p className="mt-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase text-[#706e6b]">
                  {new Date(selectedSession.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleFavorite(selectedSession.id)}
                  className="rounded border border-[#dddbda] bg-white p-1.5 text-[#706e6b] transition hover:bg-[#f3f3f3] hover:text-amber-500"
                  title="Favorite"
                >
                  <Star size={14} className={cx(selectedSession.favorite ? "fill-amber-500 text-amber-500" : "")} />
                </button>
                <button
                  type="button"
                  onClick={() => deleteSession(selectedSession.id)}
                  className="rounded border border-[#dddbda] bg-white p-1.5 text-[#706e6b] transition hover:bg-red-50 hover:text-[#c23934]"
                  title="Delete"
                >
                  <Trash2 size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSession(null)}
                  className="ml-1 rounded border border-[#dddbda] bg-white p-1.5 text-[#706e6b] transition hover:bg-[#f3f3f3]"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Content Drawer Scrollable */}
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              <div>
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Initial Prompt</p>
                <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-3 text-xs font-medium leading-relaxed text-[#181818]">
                  {selectedSession.prompt}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Conversation History</p>
                {selectedSession.conversation && selectedSession.conversation.length > 0 ? (
                  <div className="space-y-2">
                    {selectedSession.conversation.map((msg, idx) => (
                      <div
                        key={idx}
                        className={cx(
                          "flex max-w-[85%] flex-col rounded-lg px-3 py-2 text-xs leading-relaxed",
                          msg.role === "user"
                            ? "ml-auto bg-[#0176d3] text-white"
                            : "mr-auto border border-[#dddbda] bg-[#fafaf9] text-[#181818]"
                        )}
                      >
                        <span className="mb-0.5 text-[9px] font-bold uppercase tracking-wider opacity-70">
                          {msg.role === "user" ? "You" : "AI"}
                        </span>
                        <p className="whitespace-pre-line font-medium">{msg.content}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs italic text-[#706e6b]">No chat messages in this session.</p>
                )}
              </div>

              <div>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Results Overview</p>
                <div className="grid grid-cols-2 gap-2 text-center text-xs font-semibold text-[#181818]">
                  <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-2.5">
                    <p className="text-[10px] font-bold uppercase text-[#706e6b]">Companies</p>
                    <p className="mt-1 text-lg font-bold text-[#0176d3]">{selectedSession.results?.companies?.length || 0}</p>
                  </div>
                  <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-2.5">
                    <p className="text-[10px] font-bold uppercase text-[#706e6b]">Employees</p>
                    <p className="mt-1 text-lg font-bold text-[#032d60]">{selectedSession.results?.employees?.length || 0}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex gap-2 border-t border-[#dddbda] bg-[#fafaf9] p-3">
              <button
                type="button"
                onClick={() => openSession(selectedSession.id)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#0176d3] py-2 text-xs font-semibold text-white transition hover:bg-[#014486]"
              >
                <Play size={13} fill="currentColor" /> Resume Conversation
              </button>
            </div>
          </div>
        </div>
      )}

      <SelectionActionBar
        count={activeSelectedIds.length}
        onDeleteSelected={() => setConfirmBulkDeleteOpen(true)}
      />

      <ConfirmDialog
        open={confirmBulkDeleteOpen}
        title="Delete Selected Sessions"
        message={`Delete ${activeSelectedIds.length} selected session${activeSelectedIds.length === 1 ? "" : "s"}? This action cannot be undone.`}
        confirmLabel="Delete Selected"
        onConfirm={confirmBulkDelete}
        onCancel={() => setConfirmBulkDeleteOpen(false)}
      />
    </main>
  );
}
