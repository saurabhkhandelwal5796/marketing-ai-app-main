"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ClipboardList,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Send,
  Sparkles,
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
      if (!res.ok) throw new Error(data?.error || "Failed to publish post on LinkedIn.");
      await loadDay();
      window.dispatchEvent(new CustomEvent("task-post-published"));
    } catch (e) {
      setError(e?.message || "Failed to publish post.");
    } finally {
      setPublishingPostId("");
    }
  };

  const monthTitle = `${MONTH_NAMES[Number(monthParam)] || monthParam} ${yearParam}`;
  const backMonthHref = `/post-schedule/${yearParam}/${monthParam}`;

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

  const posts = Array.isArray(dayRecord.posts) ? dayRecord.posts : [];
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
              <button
                type="button"
                onClick={() => {
                  setModalMode(tasks.length > 0 ? "assign" : "create");
                  setModalOpen(true);
                }}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white hover:bg-[#014486]"
              >
                <Plus size={13} />
                {tasks.length > 0 ? "Assign / Add Task" : "Create Task"}
              </button>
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
                onClick={() => setModalOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#0176d3] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#014486]"
              >
                <Plus size={11} />
                {dayRecord.isPast ? "Create Task" : "Assign Task"}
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
                        onClick={() => setModalOpen(true)}
                        className="mt-2.5 inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#0176d3] px-3 py-1 text-xs font-semibold text-white hover:bg-[#014486]"
                      >
                        <Plus size={12} />
                        Create & Assign Task
                      </button>
                    </div>
                  ) : (
                    posts.map((post) => (
                      <div
                        key={post.id}
                        className="rounded-md border border-[#dddbda] bg-white p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                  post.status === "Published"
                                    ? "border-emerald-200 bg-emerald-50 text-[#2e844a]"
                                    : post.status === "Scheduled"
                                    ? "border-purple-200 bg-purple-50 text-purple-700"
                                    : "border-[#dddbda] bg-[#fafaf9] text-[#444444]"
                                }`}
                              >
                                {post.status}
                              </span>
                              <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 text-[10px] font-semibold text-[#0176d3]">
                                {post.platform || "LinkedIn"}
                              </span>
                            </div>
                            <h3 className="mt-1 text-sm font-bold text-[#032d60]">{post.title}</h3>
                            {post.taskId ? (
                              <p className="mt-0.5 text-[11px] text-[#706e6b]">
                                Task:{" "}
                                <Link
                                  href={`/tasks/${encodeURIComponent(post.taskId)}?tab=post`}
                                  className="font-semibold text-[#0176d3] hover:underline"
                                >
                                  {post.taskAutoNumber ? `${post.taskAutoNumber} · ` : ""}
                                  {post.taskTitle || "Open Task"}
                                </Link>
                                {post.assigneeName ? ` · ${post.assigneeName}` : ""}
                              </p>
                            ) : null}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {post.source === "task_post" && post.status !== "Published" ? (
                              <button
                                type="button"
                                onClick={() => handlePublishNow(post.id)}
                                disabled={publishingPostId === post.id}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#0176d3] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#014486] disabled:opacity-60"
                              >
                                {publishingPostId === post.id ? <Loader2 size={11} className="animate-spin" /> : <Send size={11} />}
                                Publish Now
                              </button>
                            ) : null}
                            {post.taskId ? (
                              <Link
                                href={`/tasks/${encodeURIComponent(post.taskId)}?tab=post${
                                  post.source === "task_post" && post.id
                                    ? `&postId=${encodeURIComponent(post.id)}`
                                    : ""
                                }`}
                                className="inline-flex items-center gap-1 rounded-full border border-[#747474] bg-white px-3 py-1 text-[11px] font-semibold text-[#0176d3] hover:bg-[#f3f3f3]"
                              >
                                <Sparkles size={11} />
                                Open Post Studio →
                              </Link>
                            ) : null}
                          </div>
                        </div>

                        {post.content ? (
                          <div className="mt-2 whitespace-pre-wrap rounded border border-[#ecebea] bg-[#fafaf9] p-2.5 text-xs leading-relaxed text-[#181818]">
                            {post.content}
                          </div>
                        ) : null}

                        {post.imageUrl ? (
                          <div className="mt-2 overflow-hidden rounded border border-[#dddbda] bg-[#fafaf9]">
                            <div className="flex items-center justify-between border-b border-[#ecebea] bg-white px-2.5 py-1">
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#032d60]">
                                <ImageIcon size={12} className="text-[#0176d3]" />
                                {post.status === "Published" ? "Posted Image" : "Attached Image"}
                              </span>
                              <a
                                href={post.imageUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] font-semibold text-[#0176d3] hover:underline"
                              >
                                Open Image ↗
                              </a>
                            </div>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={post.imageUrl}
                              alt={post.title || "Post visual"}
                              className="max-h-60 w-full object-contain p-2"
                            />
                          </div>
                        ) : null}

                        <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[#706e6b]">
                          {post.publishedAt ? <span>Published: {formatDateTimeIST(post.publishedAt)}</span> : null}
                          {post.scheduledAt ? <span>Scheduled: {formatDateTimeIST(post.scheduledAt)}</span> : null}
                        </div>
                      </div>
                    ))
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
    </>
  );
}
