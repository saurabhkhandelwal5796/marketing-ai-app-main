"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarCheck, Search } from "lucide-react";
import SortableHeader from "../../components/SortableHeader";
import { ExportButton, TableSkeleton } from "../../components/salesforce/ObjectPrimitives";
import DayTaskAssignModal from "../../components/post-schedule/DayTaskAssignModal";
import { downloadCsvFile } from "../../lib/objectUtils";

const STATUS_BADGE = {
  Active: "border-emerald-200 bg-emerald-50 text-[#2e844a]",
  Scheduled: "border-purple-200 bg-purple-50 text-purple-700",
  Completed: "border-[#dddbda] bg-[#fafaf9] text-[#444444]",
  "Needs Coverage": "border-amber-200 bg-amber-50 text-amber-800",
};

export default function SocialMediaPostYearsPage() {
  const [years, setYears] = useState([]);
  const [todayIST, setTodayIST] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("year");
  const [sortOrder, setSortOrder] = useState("desc");
  const [modalOpen, setModalOpen] = useState(false);

  const loadYears = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/post-schedule", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Failed to load yearly social media post schedule.");
      setYears(Array.isArray(data?.years) ? data.years : []);
      setTodayIST(String(data?.todayIST || ""));
    } catch (e) {
      setError(e?.message || "Failed to load yearly social media post schedule.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadYears();
  }, []);

  const onSort = (key) => {
    if (sortBy === key) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortOrder(key === "year" ? "desc" : "asc");
    }
  };

  const filteredYears = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? years.filter(
          (y) =>
            String(y.year).includes(q) ||
            String(y.autoNumber || "").toLowerCase().includes(q) ||
            String(y.status || "").toLowerCase().includes(q)
        )
      : years;

    return [...list].sort((a, b) => {
      const valA = a[sortBy] ?? "";
      const valB = b[sortBy] ?? "";
      let cmp = 0;
      if (typeof valA === "number" && typeof valB === "number") {
        cmp = valA - valB;
      } else {
        cmp = String(valA).localeCompare(String(valB), undefined, { numeric: true, sensitivity: "base" });
      }
      return sortOrder === "asc" ? cmp : -cmp;
    });
  }, [years, search, sortBy, sortOrder]);

  const currentYear = todayIST ? todayIST.slice(0, 4) : String(new Date().getFullYear());

  const handleExport = () => {
    if (!filteredYears.length) return;
    downloadCsvFile({
      filename: `social-media-post-years-${new Date().toISOString().slice(0, 10)}.csv`,
      headers: ["Year No.", "Year", "Published", "Scheduled", "Drafts", "Tasks", "Covered Days", "Total Days", "Status"],
      rows: filteredYears.map((y) => [
        y.autoNumber,
        `${y.year} Social Media Post`,
        y.publishedCount,
        y.scheduledCount,
        y.draftCount,
        y.tasksCount,
        y.coveredDays,
        y.totalDays,
        y.status,
      ]),
    });
  };

  return (
    <main className="min-h-full space-y-2.5 bg-[#f3f3f3] p-2.5 sm:p-3">
      <section className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0176d3] text-white">
              <CalendarCheck size={15} />
            </div>
            <div className="flex items-baseline gap-2">
              <h1 className="text-sm font-bold text-[#032d60]">Social Media Post</h1>
              <span className="text-[11px] font-medium text-[#706e6b]">({years.length})</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative w-44 sm:w-56">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#706e6b]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by year no. or year..."
                className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white pl-8 pr-2.5 text-xs text-[#181818] outline-none transition focus:border-[#0176d3]"
              />
            </div>

            <ExportButton onClick={handleExport} disabled={filteredYears.length === 0} />

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex h-8 cursor-pointer items-center rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white transition hover:bg-[#014486]"
            >
              New
            </button>
          </div>
        </div>

        {error ? (
          <div className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-[#ba0517]">
            {error}
          </div>
        ) : null}
      </section>

      <section className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs">
        {loading ? (
          <div className="p-3">
            <TableSkeleton rows={4} cols={8} />
          </div>
        ) : filteredYears.length === 0 ? (
          <div className="m-3 rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] p-6 text-center text-xs text-[#706e6b]">
            No matching year records found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="salesforce-table">
              <thead>
                <tr>
                  <SortableHeader label="Year No." sortKey="autoNumber" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Year" sortKey="year" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Published" sortKey="publishedCount" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Scheduled" sortKey="scheduledCount" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Drafts" sortKey="draftCount" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Tasks" sortKey="tasksCount" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Coverage" sortKey="coveredDays" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Status" sortKey="status" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                </tr>
              </thead>
              <tbody>
                {filteredYears.map((row) => {
                  const pct = row.totalDays ? Math.round(((row.coveredDays || 0) / row.totalDays) * 100) : 0;
                  const yearHref = `/post-schedule/${row.year}`;
                  const isCurrent = String(row.year) === String(currentYear);

                  return (
                    <tr key={row.year}>
                      <td className="whitespace-nowrap">
                        <Link
                          href={yearHref}
                          className="inline-block rounded bg-[#eef4ff] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                        >
                          {row.autoNumber}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Link href={yearHref} className="font-semibold text-[#0176d3] hover:underline">
                            {`${row.year} Social Media Post`}
                          </Link>
                          {isCurrent ? (
                            <span className="rounded-full border border-blue-200 bg-[#eef4ff] px-2 py-0.5 text-[10px] font-semibold text-[#0176d3]">
                              Current Year
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="text-xs font-semibold text-[#2e844a]">{row.publishedCount}</td>
                      <td className="text-xs font-semibold text-purple-700">{row.scheduledCount}</td>
                      <td className="text-xs text-[#444444]">{row.draftCount}</td>
                      <td className="text-xs font-semibold text-[#032d60]">{row.tasksCount}</td>
                      <td>
                        <div className="flex w-32 items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full bg-[#0176d3]" style={{ width: `${Math.min(100, pct)}%` }} />
                          </div>
                          <span className="whitespace-nowrap text-[11px] font-semibold text-[#444444]">
                            {row.coveredDays}/{row.totalDays}d
                          </span>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            STATUS_BADGE[row.status] || "border-[#dddbda] bg-[#fafaf9] text-[#444444]"
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <DayTaskAssignModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        targetDate={todayIST}
        isPast={false}
        onCreated={loadYears}
      />
    </main>
  );
}
