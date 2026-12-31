"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ClipboardList,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Search,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import {
  LightningRecordTabs,
  MiscInfoCard,
  ObjectDetailLayout,
  ParentLookupCard,
  TableSkeleton,
} from "../../../../../components/salesforce/ObjectPrimitives";
import DayTaskAssignModal from "../../../../../components/post-schedule/DayTaskAssignModal";
import { formatDateOnlyIST, formatDateTimeIST } from "../../../../../lib/objectUtils";

const MONTH_NAMES = [
  "",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function getPostStatusBadgeClass(status) {
  if (status === "Published") return "border-emerald-200 bg-emerald-50 text-[#2e844a]";
  if (status === "Scheduled") return "border-purple-200 bg-purple-50 text-purple-700";
  if (status === "Pending Approval") return "border-amber-200 bg-amber-50 text-amber-800";
  if (status === "Rejected") return "border-red-300 bg-red-50 text-[#ba0517]";
  if (status === "Finalized") return "border-blue-200 bg-[#eef4ff] text-[#0176d3]";
  if (status === "Failed") return "border-red-200 bg-red-50 text-[#ba0517]";
  return "border-[#dddbda] bg-[#fafaf9] text-[#444444]";
}

const POSTS_PAGE_SIZE = 10;

export default function SocialMediaPostDayRecordPage() {
  const params = useParams();
  const yearParam = String(params?.year || "").trim();
  const monthParam = String(params?.month || "").trim().padStart(2, "0");
  const dayParam = String(params?.day || "").trim();

  const [dayRecord, setDayRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("posts");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState("create");
  const [publishingPostId, setPublishingPostId] = useState("");
  const [postSearch, setPostSearch] = useState("");
  const [postStatusFilter, setPostStatusFilter] = useState("all");
  const [postPlatformFilter, setPostPlatformFilter] = useState("all");
  const [postsPage, setPostsPage] = useState(1);
  const [previewPost, setPreviewPost] = useState(null);

  const loadDay = useCallback(async () => {
    if (!dayParam) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/post-schedule?day=${encodeURIComponent(dayParam)}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Failed to load day record.");
      setDayRecord(data?.day || null);
    } catch (e) {
      setError(e?.message || "Failed to load day record.");
    } finally {
      setLoading(false);
    }
  }, [dayParam]);

  useEffect(() => {
    loadDay();
  }, [loadDay]);

  const handlePublishNow = async (postId) => {
    setError("");
    setPublishingPostId(postId);
    try {
      const res = await fetch(`/api/task-posts/${encodeURIComponent(postId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "publish_now" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Failed to submit post for approval.");
      await loadDay();
      if (!data?.pendingApproval) {
        window.dispatchEvent(new CustomEvent("task-post-published"));
      }
    } catch (e) {
      setError(e?.message || "Failed to publish post.");
    } finally {
      setPublishingPostId("");
    }
  };

  const monthTitle = `${MONTH_NAMES[Number(monthParam)] || monthParam} ${yearParam}`;
  const backMonthHref = `/post-schedule/${yearParam}/${monthParam}`;

  const rawPosts = useMemo(() => (Array.isArray(dayRecord?.posts) ? dayRecord.posts : []), [dayRecord?.posts]);

  const filteredPosts = useMemo(() => {
    const q = postSearch.trim().toLowerCase();
    return rawPosts.filter((p) => {
      if (postStatusFilter !== "all" && String(p.status || "").trim() !== postStatusFilter) return false;
      if (postPlatformFilter !== "all" && String(p.platform || "LinkedIn").toLowerCase() !== postPlatformFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(p.title || "").toLowerCase().includes(q) ||
        String(p.content || "").toLowerCase().includes(q) ||
        String(p.taskAutoNumber || "").toLowerCase().includes(q) ||
        String(p.taskTitle || "").toLowerCase().includes(q) ||
        String(p.assigneeName || "").toLowerCase().includes(q)
      );
    });
  }, [rawPosts, postSearch, postStatusFilter, postPlatformFilter]);

  const totalPostsPages = Math.max(1, Math.ceil(filteredPosts.length / POSTS_PAGE_SIZE));
  const safePostsPage = Math.min(postsPage, totalPostsPages);
  const pagedPosts = useMemo(() => {
    const start = (safePostsPage - 1) * POSTS_PAGE_SIZE;
    return filteredPosts.slice(start, start + POSTS_PAGE_SIZE);
  }, [filteredPosts, safePostsPage]);

  if (loading) {
    return (
      <main className="min-h-full bg-[#f3f3f3] p-3">
        <div className="rounded-lg border border-[#dddbda] bg-white p-4">
          <TableSkeleton rows={6} cols={4} />
        </div>
      </main>
    );
  }

  if (!dayRecord) {
    return (
      <main className="min-h-full bg-[#f3f3f3] p-3">
        <div className="rounded-lg border border-[#dddbda] bg-white p-4">
          <p className="text-xs font-semibold text-[#ba0517]">{error || "Day record not found."}</p>
          <Link
            href={backMonthHref}
            className="mt-3 inline-flex rounded-full border border-[#747474] bg-white px-3 py-1 text-xs font-semibold text-[#0176d3]"
          >
            ← Back to {monthTitle}
          </Link>
        </div>
      </main>
    );
  }

  const posts = rawPosts;
  const tasks = Array.isArray(dayRecord.tasks) ? dayRecord.tasks : [];
  const isGapDay = dayRecord.status === "No Post Published" || dayRecord.status === "Unscheduled";

  return (
    <>
      <ObjectDetailLayout
        header={
        <section className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                  Social Media Post Day
                </span>
                <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3]">
                  {dayRecord.autoNumber}
                </span>
                <span className="rounded-full border border-[#dddbda] bg-[#fafaf9] px-2 py-0.5 text-[10px] font-semibold text-[#181818]">
                  {dayRecord.status}
                </span>
              </div>
              <h1 className="mt-0.5 truncate text-sm font-bold text-[#032d60]">
                {dayRecord.weekday}, {formatDateOnlyIST(dayRecord.date)}
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {(() => {
                const hasUnassignedTask = tasks.some(
                  (t) => !t?.assignee_id || !t?.assignee_name || t.assignee_name === "Unassigned"
                );
                return (
                  <button
                    type="button"
                    onClick={() => {
                      setModalMode(hasUnassignedTask ? "assign" : "create");
                      setModalOpen(true);
                    }}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white hover:bg-[#014486]"
                  >
                    <Plus size={13} />
                    {hasUnassignedTask ? "Assign Task" : "Create Task"}
                  </button>
                );
              })()}
              <Link
                href={backMonthHref}
                className="inline-flex h-8 items-center rounded-full border border-[#747474] bg-white px-3 text-xs font-semibold text-[#0176d3] hover:bg-[#f3f3f3]"
              >
                ← Back to {monthTitle}
              </Link>
            </div>
          </div>

          {error ? (
            <div className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-[#ba0517]">
              {error}
            </div>
          ) : null}

          {isGapDay ? (
            <div
              className={`mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
                dayRecord.isPast
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-dashed border-[#0176d3]/60 bg-[#eef4ff] text-[#032d60]"
              }`}
            >
              <span>
                {dayRecord.isPast
                  ? "No post was published on this date. Create and assign a task to cover it."
                  : "No post is scheduled for this upcoming date yet."}
              </span>
              <button
                type="button"
                onClick={() => {
                  const hasUnassignedTask = tasks.some(
                    (t) => !t?.assignee_id || !t?.assignee_name || t.assignee_name === "Unassigned"
                  );
                  setModalMode(hasUnassignedTask ? "assign" : "create");
                  setModalOpen(true);
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#0176d3] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#014486]"
              >
                <Plus size={11} />
                {tasks.some((t) => !t?.assignee_id || !t?.assignee_name || t.assignee_name === "Unassigned")
                  ? "Assign Task"
                  : "Create Task"}
              </button>
            </div>
          ) : null}
        </section>
      }
      left={
        <LightningRecordTabs
          activeTab={activeTab}
          onChange={setActiveTab}
          tabs={[
            {
              id: "posts",
              label: "Posts",
              count: posts.length,
              icon: FileText,
              content: (
                <div className="space-y-2.5">
                  {posts.length === 0 ? (
                    <div className="rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] p-6 text-center text-xs text-[#706e6b]">
                      <p>No posts recorded for {formatDateOnlyIST(dayRecord.date)} yet.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setModalMode("create");
                          setModalOpen(true);
                        }}
                        className="mt-2.5 inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#0176d3] px-3 py-1 text-xs font-semibold text-white hover:bg-[#014486]"
                      >
                        <Plus size={12} />
                        Create Task
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#dddbda] bg-[#fafaf9] px-2.5 py-2">
                        <div className="relative min-w-[190px] flex-1">
                          <Search
                            size={13}
                            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#706e6b]"
                          />
                          <input
                            type="text"
                            value={postSearch}
                            onChange={(e) => {
                              setPostSearch(e.target.value);
                              setPostsPage(1);
                            }}
                            placeholder="Search posts by title, caption, task, user..."
                            className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white pl-8 pr-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            value={postStatusFilter}
                            onChange={(e) => {
                              setPostStatusFilter(e.target.value);
                              setPostsPage(1);
                            }}
                            className="h-8 rounded-md border border-[#c9c9c9] bg-white px-2 text-xs font-medium text-[#181818] outline-none focus:border-[#0176d3]"
                          >
                            <option value="all">Status: All</option>
                            <option value="Published">Published</option>
                            <option value="Scheduled">Scheduled</option>
                            <option value="Pending Approval">Pending Approval</option>
                            <option value="Finalized">Finalized</option>
                            <option value="Draft">Draft</option>
                            <option value="Rejected">Rejected</option>
                            <option value="Failed">Failed</option>
                          </select>

                          <select
                            value={postPlatformFilter}
                            onChange={(e) => {
                              setPostPlatformFilter(e.target.value);
                              setPostsPage(1);
                            }}
                            className="h-8 rounded-md border border-[#c9c9c9] bg-white px-2 text-xs font-medium text-[#181818] outline-none focus:border-[#0176d3]"
                          >
                            <option value="all">Platform: All</option>
                            <option value="linkedin">LinkedIn</option>
                            <option value="instagram">Instagram</option>
                            <option value="facebook">Facebook</option>
                          </select>
                        </div>
                      </div>

                      {filteredPosts.length === 0 ? (
                        <div className="rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] p-6 text-center text-xs text-[#706e6b]">
                          No posts match your search or filter.
                        </div>
                      ) : (
                        <div className="overflow-hidden rounded-md border border-[#dddbda] bg-white">
                          <div className="overflow-x-auto">
                            <table className="salesforce-table">
                              <thead>
                                <tr>
                                  <th className="w-10">#</th>
                                  <th>Post Title &amp; Task</th>
                                  <th>Caption &amp; Visual</th>
                                  <th>Platform</th>
                                  <th>Status</th>
                                  <th>Time</th>
                                  <th className="text-right">Actions</th>
                                </tr>
                              </thead>
                              <tbody>
                                {pagedPosts.map((post, idx) => {
                                  const rowNum = (safePostsPage - 1) * POSTS_PAGE_SIZE + idx + 1;
                                  const studioHref = post.taskId
                                    ? `/tasks/${encodeURIComponent(post.taskId)}?tab=post${
                                        post.source === "task_post" && post.id
                                          ? `&postId=${encodeURIComponent(post.id)}`
                                          : ""
                                      }`
                                    : "";
                                  const canPublishAction =
                                    post.source === "task_post" &&
                                    (post.status === "Draft" || post.status === "Finalized" || post.status === "Failed");
                                  const timeValue = post.publishedAt
                                    ? formatDateTimeIST(post.publishedAt)
                                    : post.scheduledAt
                                    ? formatDateTimeIST(post.scheduledAt)
                                    : "—";

                                  return (
                                    <tr key={post.id}>
                                      <td className="font-mono text-[11px] font-semibold text-[#706e6b]">
                                        {rowNum}
                                      </td>
                                      <td className="max-w-[200px]">
                                        <button
                                          type="button"
                                          onClick={() => setPreviewPost(post)}
                                          className="line-clamp-1 cursor-pointer text-left text-xs font-semibold text-[#0176d3] hover:underline"
                                          title={post.title}
                                        >
                                          {post.title || "Untitled Post"}
                                        </button>
                                        {post.taskId ? (
                                          <p className="mt-0.5 truncate text-[10px] text-[#706e6b]">
                                            <Link
                                              href={`/tasks/${encodeURIComponent(post.taskId)}?tab=post`}
                                              className="font-semibold text-[#032d60] hover:text-[#0176d3] hover:underline"
                                            >
                                              {post.taskAutoNumber || "Task"}
                                            </Link>
                                            {post.assigneeName ? ` · ${post.assigneeName}` : ""}
                                          </p>
                                        ) : null}
                                      </td>
                                      <td className="max-w-[260px]">
                                        <div className="flex min-w-0 items-center gap-2">
                                          {post.imageUrl ? (
                                            /* eslint-disable-next-line @next/next/no-img-element */
                                            <img
                                              src={post.imageUrl}
                                              alt={post.title || "Post visual"}
                                              className="h-9 w-12 shrink-0 rounded border border-[#dddbda] object-cover"
                                            />
                                          ) : null}
                                          <p className="line-clamp-2 min-w-0 flex-1 text-xs text-[#444444]">
                                            {post.content || "—"}
                                          </p>
                                        </div>
                                      </td>
                                      <td className="whitespace-nowrap">
                                        <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 text-[10px] font-semibold text-[#0176d3]">
                                          {post.platform || "LinkedIn"}
                                        </span>
                                      </td>
                                      <td className="whitespace-nowrap">
                                        <span
                                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${getPostStatusBadgeClass(
                                            post.status
                                          )}`}
                                        >
                                          {post.status}
                                        </span>
                                      </td>
                                      <td className="whitespace-nowrap text-[11px] text-[#444444]">{timeValue}</td>
                                      <td className="whitespace-nowrap text-right">
                                        <div className="inline-flex items-center justify-end gap-1">
                                          <button
                                            type="button"
                                            onClick={() => setPreviewPost(post)}
                                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#dddbda] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#032d60] hover:bg-[#eef4ff]"
                                          >
                                            <Eye size={11} />
                                            View
                                          </button>
                                          {canPublishAction ? (
                                            <button
                                              type="button"
                                              onClick={() => handlePublishNow(post.id)}
                                              disabled={publishingPostId === post.id}
                                              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#0176d3] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#014486] disabled:opacity-60"
                                            >
                                              {publishingPostId === post.id ? (
                                                <Loader2 size={11} className="animate-spin" />
                                              ) : (
                                                <Send size={11} />
                                              )}
                                              Submit for approval
                                            </button>
                                          ) : null}
                                          {studioHref ? (
                                            <Link
                                              href={studioHref}
                                              className="inline-flex items-center gap-1 rounded-full border border-[#747474] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0176d3] hover:bg-[#f3f3f3]"
                                              title="Open Task Post Studio"
                                            >
                                              <Sparkles size={11} />
                                              Studio
                                            </Link>
                                          ) : null}
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>

                          {filteredPosts.length > POSTS_PAGE_SIZE ? (
                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#dddbda] bg-[#fafaf9] px-3 py-2 text-xs text-[#444444]">
                              <span>
                                Showing{" "}
                                <strong>
                                  {(safePostsPage - 1) * POSTS_PAGE_SIZE + 1}–
                                  {Math.min(safePostsPage * POSTS_PAGE_SIZE, filteredPosts.length)}
                                </strong>{" "}
                                of <strong>{filteredPosts.length}</strong> posts (Page {safePostsPage} of{" "}
                                {totalPostsPages})
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={safePostsPage <= 1}
                                  onClick={() => setPostsPage((p) => Math.max(1, p - 1))}
                                  className="cursor-pointer rounded-full border border-[#dddbda] bg-white px-3 py-1 text-[11px] font-semibold text-[#032d60] hover:bg-[#f3f3f3] disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  Previous
                                </button>
                                <button
                                  type="button"
                                  disabled={safePostsPage >= totalPostsPages}
                                  onClick={() => setPostsPage((p) => Math.min(totalPostsPages, p + 1))}
                                  className="cursor-pointer rounded-full border border-[#dddbda] bg-white px-3 py-1 text-[11px] font-semibold text-[#032d60] hover:bg-[#f3f3f3] disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  Next
                                </button>
                              </div>
                            </div>
                          ) : null}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ),
            },
            {
              id: "tasks",
              label: "Assigned Tasks",
              count: tasks.length,
              icon: ClipboardList,
              content: (
                <div>
                  {tasks.length === 0 ? (
                    <div className="rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] p-6 text-center text-xs text-[#706e6b]">
                      No tasks assigned for {formatDateOnlyIST(dayRecord.date)}.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="salesforce-table">
                        <thead>
                          <tr>
                            <th>Task No.</th>
                            <th>Title</th>
                            <th>Assignee</th>
                            <th>Type</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {tasks.map((t) => (
                            <tr key={t.id}>
                              <td className="whitespace-nowrap">
                                <Link
                                  href={`/tasks/${encodeURIComponent(t.id)}?tab=post`}
                                  className="rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                                >
                                  {t.auto_number}
                                </Link>
                              </td>
                              <td>
                                <Link
                                  href={`/tasks/${encodeURIComponent(t.id)}?tab=post`}
                                  className="font-semibold text-[#0176d3] hover:underline"
                                >
                                  {t.title}
                                </Link>
                              </td>
                              <td className="whitespace-nowrap text-xs text-[#444444]">{t.assignee_name}</td>
                              <td className="whitespace-nowrap text-xs text-[#444444]">{t.task_type}</td>
                              <td className="whitespace-nowrap">
                                <span className="rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-semibold text-[#0176d3]">
                                  {t.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ),
            },
          ]}
        />
      }
      right={
        <MiscInfoCard
          title="Record Information"
          autoNumber={dayRecord.autoNumber}
          autoNumberLabel="Day Number"
        >
          <ParentLookupCard
            label="Parent Month"
            title={`MO-${yearParam}-${monthParam} · ${monthTitle}`}
            href={backMonthHref}
          />
          <ParentLookupCard
            label="Parent Year"
            title={`YR-${yearParam} · ${yearParam} Social Media Post`}
            href={`/post-schedule/${yearParam}`}
          />
        </MiscInfoCard>
      }
      />

      <DayTaskAssignModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        targetDate={dayRecord.date}
        isPast={Boolean(dayRecord.isPast)}
        initialMode={modalMode}
        dayTasks={tasks}
        onCreated={loadDay}
      />

      {previewPost ? (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setPreviewPost(null);
          }}
        >
          <div className="w-full max-w-2xl overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#dddbda] bg-[#fafaf9] px-4 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${getPostStatusBadgeClass(
                      previewPost.status
                    )}`}
                  >
                    {previewPost.status}
                  </span>
                  <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 text-[10px] font-semibold text-[#0176d3]">
                    {previewPost.platform || "LinkedIn"}{previewPost.accountName && " · " + previewPost.accountName}
                  </span>
                </div>
                <h3 className="mt-1 truncate text-sm font-bold text-[#032d60]">
                  {previewPost.title || "Untitled Post"}
                </h3>
                {previewPost.taskId ? (
                  <p className="mt-0.5 text-[11px] text-[#706e6b]">
                    Task: {previewPost.taskAutoNumber ? `${previewPost.taskAutoNumber} · ` : ""}
                    {previewPost.taskTitle || "Open Task"}
                    {previewPost.assigneeName ? ` · ${previewPost.assigneeName}` : ""}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setPreviewPost(null)}
                className="cursor-pointer rounded p-1 text-[#706e6b] hover:bg-[#ecebea] hover:text-[#181818]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="max-h-[70vh] space-y-3 overflow-y-auto p-4">
              <div className="whitespace-pre-wrap rounded-md border border-[#dddbda] bg-[#fafaf9] p-3 text-xs leading-relaxed text-[#181818]">
                {previewPost.content || "—"}
              </div>

              {previewPost.imageUrl ? (
                <div className="overflow-hidden rounded-md border border-[#dddbda] bg-[#fafaf9]">
                  <div className="flex items-center justify-between border-b border-[#ecebea] bg-white px-3 py-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#032d60]">
                      <ImageIcon size={12} className="text-[#0176d3]" />
                      {previewPost.status === "Published" ? "Posted Image" : "Attached Image"}
                    </span>
                    <a
                      href={previewPost.imageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-semibold text-[#0176d3] hover:underline"
                    >
                      Open Full Image ↗
                    </a>
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewPost.imageUrl}
                    alt={previewPost.title || "Post visual"}
                    className="max-h-72 w-full object-contain p-2"
                  />
                </div>
              ) : null}

              <div className="flex flex-wrap gap-3 text-[11px] text-[#706e6b]">
                {previewPost.publishedAt ? <span>Published: {formatDateTimeIST(previewPost.publishedAt)}</span> : null}
                {previewPost.scheduledAt ? <span>Scheduled: {formatDateTimeIST(previewPost.scheduledAt)}</span> : null}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#dddbda] bg-[#fafaf9] px-4 py-2.5">
              {previewPost.taskId ? (
                <Link
                  href={`/tasks/${encodeURIComponent(previewPost.taskId)}?tab=post${
                    previewPost.source === "task_post" && previewPost.id
                      ? `&postId=${encodeURIComponent(previewPost.id)}`
                      : ""
                  }`}
                  className="inline-flex items-center gap-1 rounded-full bg-[#0176d3] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#014486]"
                >
                  <Sparkles size={12} />
                  Open Post Studio →
                </Link>
              ) : null}
              <button
                type="button"
                onClick={() => setPreviewPost(null)}
                className="cursor-pointer rounded-full border border-[#dddbda] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#444444] hover:bg-[#f3f3f3]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
