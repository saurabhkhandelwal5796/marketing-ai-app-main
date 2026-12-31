"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CalendarCheck, Plus, Search } from "lucide-react";
import SortableHeader from "../../../../components/SortableHeader";
import { ExportButton, TableSkeleton } from "../../../../components/salesforce/ObjectPrimitives";
import DayTaskAssignModal from "../../../../components/post-schedule/DayTaskAssignModal";
import { downloadCsvFile, formatDateOnlyIST } from "../../../../lib/objectUtils";

const DAY_STATUS_STYLES = {
  Published: {
    row: "",
    badge: "border-emerald-200 bg-emerald-50 text-[#2e844a]",
  },
  Scheduled: {
    row: "",
    badge: "border-purple-200 bg-purple-50 text-purple-700",
  },
  "Task Assigned": {
    row: "",
    badge: "border-blue-200 bg-[#eef4ff] text-[#0176d3]",
  },
  "Task Unassigned": {
    row: "bg-[#fffaf0]",
    badge: "border-amber-300 bg-amber-50 text-amber-800",
  },
  "No Post Published": {
    row: "bg-[#fffaf0]",
    badge: "border-amber-300 bg-amber-50 text-amber-800",
  },
  Unscheduled: {
    row: "bg-[#f8fbff]",
    badge: "border-dashed border-[#0176d3]/65 bg-[#eef4ff] text-[#0176d3]",
  },
};

export default function SocialMediaPostMonthDaysPage() {
  const params = useParams();
  const yearParam = String(params?.year || "").trim();
  const monthParam = String(params?.month || "").trim().padStart(2, "0");

  const [days, setDays] = useState([]);
  const [monthName, setMonthName] = useState("");
  const [todayIST, setTodayIST] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("date");
  const [sortOrder, setSortOrder] = useState("asc");

  const [modalOpen, setModalOpen] = useState(false);
  const [modalDay, setModalDay] = useState(null);
  const [modalMode, setModalMode] = useState("create");

  const loadMonthDays = useCallback(async () => {
    if (!yearParam || !monthParam) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/post-schedule?year=${encodeURIComponent(yearParam)}&month=${encodeURIComponent(Number(monthParam))}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Failed to load day records.");
      setDays(Array.isArray(data?.days) ? data.days : []);
      setMonthName(data?.monthName || monthParam);
      setTodayIST(String(data?.todayIST || ""));
    } catch (e) {
      setError(e?.message || "Failed to load day records.");
    } finally {
      setLoading(false);
    }
  }, [yearParam, monthParam]);

  useEffect(() => {
    loadMonthDays();
  }, [loadMonthDays]);

  const onSort = (key) => {
    if (sortBy === key) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortOrder("asc");
    }
  };

  const filteredDays = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = days.filter((d) => {
      if (statusFilter === "has_post" && (d.posts?.length || 0) === 0) return false;
      if (statusFilter === "no_post_published" && d.status !== "No Post Published") return false;
      if (statusFilter === "unscheduled" && d.status !== "Unscheduled") return false;
      if (statusFilter === "task_assigned" && d.status !== "Task Assigned") return false;
      if (statusFilter === "task_unassigned" && d.status !== "Task Unassigned") return false;

      if (!q) return true;
      const postText = (d.posts || []).map((p) => `${p.title} ${p.content || ""}`).join(" ").toLowerCase();
      const taskText = (d.tasks || []).map((t) => `${t.title} ${t.auto_number} ${t.assignee_name}`).join(" ").toLowerCase();
      return (
        String(d.date).toLowerCase().includes(q) ||
        String(d.autoNumber).toLowerCase().includes(q) ||
        String(d.weekday).toLowerCase().includes(q) ||
        String(d.status).toLowerCase().includes(q) ||
        postText.includes(q) ||
        taskText.includes(q)
      );
    });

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
  }, [days, search, statusFilter, sortBy, sortOrder]);

  const handleOpenCreateModal = (dayRow, mode = "create") => {
    setModalDay(dayRow);
    setModalMode(mode);
    setModalOpen(true);
  };

  const handleExport = () => {
    if (!filteredDays.length) return;
    downloadCsvFile({
      filename: `social-media-post-${yearParam}-${monthParam}-days.csv`,
      headers: ["Day No.", "Date", "Weekday", "Status", "Published", "Scheduled", "Tasks", "Posts", "Assigned Tasks"],
      rows: filteredDays.map((d) => [
        d.autoNumber,
        d.date,
        d.weekday,
        d.status,
        d.publishedCount,
        d.scheduledCount,
        d.tasksCount,
        (d.posts || []).map((p) => `${p.title} (${p.status})`).join(" | "),
        (d.tasks || []).map((t) => `${t.auto_number}: ${t.title}`).join(" | "),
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
              <h1 className="text-sm font-bold text-[#032d60]">
                {monthName} {yearParam} · Days
              </h1>
              <span className="text-[11px] font-medium text-[#706e6b]">({filteredDays.length})</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative w-40 sm:w-52">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#706e6b]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search days, posts, tasks..."
                className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white pl-8 pr-2.5 text-xs text-[#181818] outline-none transition focus:border-[#0176d3]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs font-medium text-[#181818] outline-none focus:border-[#0176d3]"
            >
              <option value="all">Status: All Days</option>
              <option value="has_post">Has Post</option>
              <option value="no_post_published">No Post Published (Past)</option>
              <option value="unscheduled">Unscheduled (Future)</option>
              <option value="task_assigned">Task Assigned</option>
              <option value="task_unassigned">Task Unassigned</option>
            </select>

            <ExportButton onClick={handleExport} disabled={filteredDays.length === 0} />

            <button
              type="button"
              onClick={() => handleOpenCreateModal({ date: todayIST || `${yearParam}-${monthParam}-01`, isPast: false })}
              className="inline-flex h-8 cursor-pointer items-center rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white transition hover:bg-[#014486]"
            >
              New
            </button>

            <Link
              href={`/post-schedule/${yearParam}`}
              className="inline-flex h-8 items-center rounded-full border border-[#747474] bg-white px-3 text-xs font-semibold text-[#0176d3] hover:bg-[#f3f3f3]"
            >
              ← Back to {yearParam}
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
            <TableSkeleton rows={10} cols={6} />
          </div>
        ) : filteredDays.length === 0 ? (
          <div className="m-3 rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] p-6 text-center text-xs text-[#706e6b]">
            No matching day records found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="salesforce-table">
              <thead>
                <tr>
                  <SortableHeader label="Day No." sortKey="autoNumber" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Date" sortKey="date" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Status" sortKey="status" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <th>Posts</th>
                  <th>Assigned Tasks</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredDays.map((day) => {
                  const dayHref = `/post-schedule/${yearParam}/${monthParam}/${day.date}`;
                  const style = DAY_STATUS_STYLES[day.status] || {
                    row: "",
                    badge: "border-[#dddbda] bg-[#fafaf9] text-[#444444]",
                  };

                  return (
                    <tr key={day.date} className={style.row}>
                      <td className="whitespace-nowrap">
                        <Link
                          href={dayHref}
                          className="inline-block rounded bg-[#eef4ff] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                        >
                          {day.autoNumber}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Link href={dayHref} className="font-semibold text-[#0176d3] hover:underline">
                            {formatDateOnlyIST(day.date)}
                          </Link>
                          <span className="text-[11px] text-[#706e6b]">({day.weekday?.slice(0, 3)})</span>
                          {day.isToday ? (
                            <span className="rounded-full border border-blue-200 bg-[#eef4ff] px-1.5 py-0.5 text-[10px] font-semibold text-[#0176d3]">
                              Today
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="whitespace-nowrap">
                        <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${style.badge}`}>
                          {day.status}
                        </span>
                      </td>
                      <td className="max-w-[230px]">
                        {day.posts?.length ? (
                          <div className="space-y-1">
                            {day.posts.slice(0, 2).map((post) => {
                              const postTarget = post.taskId
                                ? `/tasks/${encodeURIComponent(post.taskId)}?tab=post${
                                    post.source === "task_post" && post.id
                                      ? `&postId=${encodeURIComponent(post.id)}`
                                      : ""
                                  }`
                                : dayHref;
                              return (
                                <div key={post.id} className="flex min-w-0 max-w-[220px] items-center gap-1.5">
                                  {post.imageUrl ? (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img
                                      src={post.imageUrl}
                                      alt={post.title || "Post visual"}
                                      className="h-6 w-8 shrink-0 rounded border border-[#dddbda] object-cover"
                                    />
                                  ) : null}
                                  <Link
                                    href={postTarget}
                                    title={post.title}
                                    className="min-w-0 flex-1 truncate text-xs font-semibold text-[#0176d3] hover:underline"
                                  >
                                    {post.title}
                                  </Link>
                                  <span className="shrink-0 text-[10px] font-semibold text-[#706e6b]">({post.status})</span>
                                </div>
                              );
                            })}
                            {day.posts.length > 2 ? (
                              <Link href={dayHref} className="text-[11px] font-semibold text-[#0176d3] hover:underline">
                                +{day.posts.length - 2} more
                              </Link>
                            ) : null}
                          </div>
                        ) : (
                          <span className={`text-xs italic ${day.isPast ? "text-amber-800" : "text-[#0176d3]"}`}>
                            {day.isPast ? "No post published" : "Unscheduled"}
                          </span>
                        )}
                      </td>
                      <td className="max-w-[220px]">
                        {day.tasks?.length ? (
                          <div className="space-y-1">
                            {day.tasks.slice(0, 2).map((t) => (
                              <div key={t.id} className="flex min-w-0 max-w-[210px] items-center gap-1.5 text-xs">
                                <Link
                                  href={`/tasks/${encodeURIComponent(t.id)}?tab=post`}
                                  className="shrink-0 rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3] hover:underline"
                                >
                                  {t.auto_number}
                                </Link>
                                <Link
                                  href={`/tasks/${encodeURIComponent(t.id)}?tab=post`}
                                  title={t.title}
                                  className="min-w-0 flex-1 truncate font-medium text-[#181818] hover:text-[#0176d3] hover:underline"
                                >
                                  {t.title}
                                </Link>
                                <span className="max-w-[85px] shrink-0 truncate text-[11px] text-[#706e6b]">
                                  · {t.assignee_name}
                                </span>
                              </div>
                            ))}
                            {day.tasks.length > 2 ? (
                              <Link href={dayHref} className="text-[11px] font-semibold text-[#0176d3] hover:underline">
                                +{day.tasks.length - 2} more
                              </Link>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-xs text-[#706e6b]">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-right">
                        {(() => {
                          const dayTasks = Array.isArray(day.tasks) ? day.tasks : [];
                          const hasUnassignedTask = dayTasks.some(
                            (t) => !t?.assignee_id || !t?.assignee_name || t.assignee_name === "Unassigned"
                          );

                          if (hasUnassignedTask) {
                            return (
                              <button
                                type="button"
                                onClick={() => handleOpenCreateModal(day, "assign")}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#0176d3] bg-white px-3 py-1 text-[11px] font-semibold text-[#0176d3] transition hover:bg-[#eef4ff]"
                                title="Assign a team member to the unassigned task on this day"
                              >
                                Assign Task
                              </button>
                            );
                          }

                          if (dayTasks.length === 0) {
                            return (
                              <button
                                type="button"
                                onClick={() => handleOpenCreateModal(day, "create")}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#0176d3] bg-white px-3 py-1 text-[11px] font-semibold text-[#0176d3] transition hover:bg-[#eef4ff]"
                                title="Create or link a task for this day"
                              >
                                <Plus size={11} />
                                Create Task
                              </button>
                            );
                          }

                          return (
                            <Link
                              href={dayHref}
                              className="inline-flex items-center rounded-full border border-[#dddbda] bg-white px-3 py-1 text-[11px] font-semibold text-[#0176d3] transition hover:bg-[#eef4ff]"
                            >
                              Open Day
                            </Link>
                          );
                        })()}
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
        targetDate={modalDay?.date || ""}
        isPast={Boolean(modalDay?.isPast)}
        initialMode={modalMode}
        dayTasks={Array.isArray(modalDay?.tasks) ? modalDay.tasks : []}
        onCreated={loadMonthDays}
      />
    </main>
  );
}
