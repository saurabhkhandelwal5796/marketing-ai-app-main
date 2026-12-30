"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CalendarCheck, Search } from "lucide-react";
import SortableHeader from "../../../components/SortableHeader";
import { ExportButton, TableSkeleton } from "../../../components/salesforce/ObjectPrimitives";
import DayTaskAssignModal from "../../../components/post-schedule/DayTaskAssignModal";
import { downloadCsvFile } from "../../../lib/objectUtils";

const STATUS_BADGE = {
  Active: "border-emerald-200 bg-emerald-50 text-[#2e844a]",
  Scheduled: "border-purple-200 bg-purple-50 text-purple-700",
  Completed: "border-[#dddbda] bg-[#fafaf9] text-[#444444]",
  "Needs Coverage": "border-amber-200 bg-amber-50 text-amber-800",
  Upcoming: "border-blue-200 bg-[#eef4ff] text-[#0176d3]",
};

export default function SocialMediaPostYearMonthsPage() {
  const params = useParams();
  const yearParam = String(params?.year || "").trim();

  const [months, setMonths] = useState([]);
  const [todayIST, setTodayIST] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("month");
  const [sortOrder, setSortOrder] = useState("asc");
  const [modalOpen, setModalOpen] = useState(false);

  const loadMonths = useCallback(async () => {
    if (!yearParam) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/post-schedule?year=${encodeURIComponent(yearParam)}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Failed to load month schedule.");
      setMonths(Array.isArray(data?.months) ? data.months : []);
      setTodayIST(String(data?.todayIST || ""));
    } catch (e) {
      setError(e?.message || "Failed to load month schedule.");
    } finally {
      setLoading(false);
    }
  }, [yearParam]);

  useEffect(() => {
    loadMonths();
  }, [loadMonths]);

  const onSort = (key) => {
    if (sortBy === key) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortOrder("asc");
    }
  };

  const filteredMonths = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? months.filter(
          (m) =>
            String(m.name || "").toLowerCase().includes(q) ||
            String(m.autoNumber || "").toLowerCase().includes(q) ||
            String(m.status || "").toLowerCase().includes(q)
        )
      : months;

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
  }, [months, search, sortBy, sortOrder]);

  const currentYearMonth = todayIST ? todayIST.slice(0, 7) : "";

  const handleExport = () => {
    if (!filteredMonths.length) return;
    downloadCsvFile({
      filename: `social-media-post-${yearParam}-months.csv`,
      headers: [
        "Month No.",
        "Month",
        "Published",
        "Scheduled",
        "Tasks",
        "No Post (Past)",
        "Unscheduled (Future)",
        "Covered Days",
        "Total Days",
        "Status",
      ],
      rows: filteredMonths.map((m) => [
        m.autoNumber,
        m.name,
        m.publishedCount,
        m.scheduledCount,
        m.tasksCount,
        m.missingPastDays,
        m.unscheduledFutureDays,
        m.coveredDays,
        m.totalDays,
        m.status,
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
              <h1 className="text-sm font-bold text-[#032d60]">{yearParam} · Months</h1>
              <span className="text-[11px] font-medium text-[#706e6b]">({months.length})</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative w-44 sm:w-56">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#706e6b]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search months..."
                className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white pl-8 pr-2.5 text-xs text-[#181818] outline-none transition focus:border-[#0176d3]"
              />
            </div>

            <ExportButton onClick={handleExport} disabled={filteredMonths.length === 0} />

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex h-8 cursor-pointer items-center rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white transition hover:bg-[#014486]"
            >
              New
            </button>

            <Link
              href="/post-schedule"
              className="inline-flex h-8 items-center rounded-full border border-[#747474] bg-white px-3 text-xs font-semibold text-[#0176d3] hover:bg-[#f3f3f3]"
            >
              ← Back to Years
            </Link>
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
            <TableSkeleton rows={6} cols={9} />
          </div>
        ) : filteredMonths.length === 0 ? (
          <div className="m-3 rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] p-6 text-center text-xs text-[#706e6b]">
            No matching month records found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="salesforce-table">
              <thead>
                <tr>
                  <SortableHeader label="Month No." sortKey="autoNumber" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Month" sortKey="month" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Published" sortKey="publishedCount" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Scheduled" sortKey="scheduledCount" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Tasks" sortKey="tasksCount" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="No Post (Past)" sortKey="missingPastDays" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Unscheduled (Future)" sortKey="unscheduledFutureDays" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Coverage" sortKey="coveragePct" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Status" sortKey="status" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                </tr>
              </thead>
              <tbody>
                {filteredMonths.map((row) => {
                  const monthHref = `/post-schedule/${yearParam}/${row.monthPadded}`;
                  const isCurrentMonth = `${yearParam}-${row.monthPadded}` === currentYearMonth;

                  return (
                    <tr key={row.autoNumber}>
                      <td className="whitespace-nowrap">
                        <Link
                          href={monthHref}
                          className="inline-block rounded bg-[#eef4ff] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                        >
                          {row.autoNumber}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Link href={monthHref} className="font-semibold text-[#0176d3] hover:underline">
                            {row.name}
                          </Link>
                          {isCurrentMonth ? (
                            <span className="rounded-full border border-blue-200 bg-[#eef4ff] px-2 py-0.5 text-[10px] font-semibold text-[#0176d3]">
                              Current
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="text-xs font-semibold text-[#2e844a]">{row.publishedCount}</td>
                      <td className="text-xs font-semibold text-purple-700">{row.scheduledCount}</td>
                      <td className="text-xs font-semibold text-[#032d60]">{row.tasksCount}</td>
                      <td>
                        {row.missingPastDays > 0 ? (
                          <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            {row.missingPastDays}d missing
                          </span>
                        ) : (
                          <span className="text-xs text-[#706e6b]">0</span>
                        )}
                      </td>
                      <td>
                        {row.unscheduledFutureDays > 0 ? (
                          <span className="inline-flex rounded-full border border-dashed border-[#0176d3]/60 bg-[#eef4ff] px-2 py-0.5 text-[11px] font-semibold text-[#0176d3]">
                            {row.unscheduledFutureDays}d open
                          </span>
                        ) : (
                          <span className="text-xs text-[#706e6b]">0</span>
                        )}
                      </td>
                      <td>
                        <div className="flex w-28 items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-[#0176d3]"
                              style={{ width: `${Math.min(100, row.coveragePct || 0)}%` }}
                            />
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
        targetDate={todayIST || `${yearParam}-01-01`}
        isPast={false}
        onCreated={loadMonths}
      />
    </main>
  );
}
