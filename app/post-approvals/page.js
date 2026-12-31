"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Loader2, Search, ShieldCheck, X } from "lucide-react";
import { getClientSession } from "../../lib/sessionClient";
import SortableHeader from "../../components/SortableHeader";
import { ExportButton, TableSkeleton } from "../../components/salesforce/ObjectPrimitives";
import ReapprovePostModal from "../../components/post-approvals/ReapprovePostModal";
import { downloadCsvFile, formatDateTimeIST } from "../../lib/objectUtils";

const STATUS_BADGE = {
  "Pending Approval": "border-amber-300 bg-amber-50 text-amber-800",
  Scheduled: "border-purple-200 bg-purple-50 text-purple-700",
  Published: "border-emerald-200 bg-emerald-50 text-[#2e844a]",
  Rejected: "border-red-300 bg-red-50 text-[#ba0517]",
  Failed: "border-red-200 bg-red-50 text-[#ba0517]",
};

export default function PostApprovalsPage() {
  const [sessionUser, setSessionUser] = useState(null);
  const [sessionReady, setSessionReady] = useState(false);

  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [platformFilter, setPlatformFilter] = useState("all");
  const [sortBy, setSortBy] = useState("requestedAt");
  const [sortOrder, setSortOrder] = useState("desc");

  const [reviewingId, setReviewingId] = useState("");
  const [rejectModalPost, setRejectModalPost] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [reapproveModalPost, setReapproveModalPost] = useState(null);

  const loadApprovals = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/post-approvals", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Failed to load approval queue.");
      setPosts(Array.isArray(data?.posts) ? data.posts : []);
    } catch (e) {
      setError(e?.message || "Failed to load approval queue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const user = await getClientSession({ force: true });
      if (!active) return;
      setSessionUser(user || null);
      setSessionReady(true);
      if (user?.is_manager) {
        await loadApprovals();
      } else {
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadApprovals]);

  const onSort = (key) => {
    if (sortBy === key) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortOrder("asc");
    }
  };

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = posts.filter((p) => {
      if (statusFilter !== "all" && String(p.status || "").trim() !== statusFilter) return false;
      if (platformFilter !== "all" && String(p.platform || "").toLowerCase() !== platformFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(p.autoNumber || "").toLowerCase().includes(q) ||
        String(p.title || "").toLowerCase().includes(q) ||
        String(p.content || "").toLowerCase().includes(q) ||
        String(p.platform || "").toLowerCase().includes(q) ||
        String(p.requestedByName || p.createdBy || "").toLowerCase().includes(q) ||
        String(p.taskAutoNumber || "").toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const valA = a[sortBy] ?? "";
      const valB = b[sortBy] ?? "";
      const cmp = String(valA).localeCompare(String(valB), undefined, {
        numeric: true,
        sensitivity: "base",
      });
      return sortOrder === "asc" ? cmp : -cmp;
    });
  }, [posts, search, statusFilter, platformFilter, sortBy, sortOrder]);

  const handleDecision = async (postId, decision, reason = "", extra = {}) => {
    setError("");
    setBanner("");
    setReviewingId(postId);
    try {
      const res = await fetch(`/api/post-approvals/${encodeURIComponent(postId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reason, ...extra, expectedUpdatedAt: posts.find(p => p.id === postId)?.updatedAt }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Failed to ${decision} post.`);
      setBanner(data?.message || `Post ${decision}d.`);
      setRejectModalPost(null);
      setRejectReason("");
      setReapproveModalPost(null);
      await loadApprovals();
      window.dispatchEvent(new CustomEvent("task-post-published"));
    } catch (e) {
      setError(e?.message || `Failed to ${decision} post.`);
      await loadApprovals();
    } finally {
      setReviewingId("");
    }
  };

  const handleExport = () => {
    if (!filteredPosts.length) return;
    downloadCsvFile({
      filename: `post-approvals-${new Date().toISOString().slice(0, 10)}.csv`,
      headers: [
        "Approval No.",
        "Post Title",
        "Platform",
        "Requested By",
        "Requested Action",
        "Scheduled Time",
        "Status",
        "Reviewed By",
        "Submitted Time",
      ],
      rows: filteredPosts.map((p) => [
        p.autoNumber || "APR-001",
        p.title || "Untitled Post",
        p.platform || "LinkedIn",
        p.requestedByName || p.createdBy || "-",
        p.requestedAction === "schedule" ? "Schedule" : "Publish Now",
        p.scheduledAt ? formatDateTimeIST(p.scheduledAt) : "-",
        p.status,
        p.reviewedByName || "-",
        formatDateTimeIST(p.requestedAt || p.updatedAt),
      ]),
    });
  };

  if (sessionReady && !sessionUser?.is_manager) {
    return (
      <main className="min-h-full bg-[#f3f3f3] p-3">
        <div className="mx-auto max-w-lg rounded-lg border border-[#dddbda] bg-white p-6 text-center shadow-2xs">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-amber-50 text-amber-700">
            <ShieldCheck size={20} />
          </div>
          <h1 className="text-sm font-bold text-[#032d60]">Manager Access Only</h1>
          <p className="mt-1 text-xs text-[#706e6b]">
            The Post for Approval tab is restricted to users with the isManager permission enabled.
          </p>
          <Link
            href="/dashboard"
            className="mt-4 inline-flex rounded-full bg-[#0176d3] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#014486]"
          >
            Back to Dashboard
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-full space-y-2.5 bg-[#f3f3f3] p-2.5 sm:p-3">
      <section className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0176d3] text-white">
              <ShieldCheck size={15} />
            </div>
            <div className="flex items-baseline gap-2">
              <h1 className="text-sm font-bold text-[#032d60]">Post for Approval</h1>
              <span className="text-[11px] font-medium text-[#706e6b]">({filteredPosts.length})</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative w-40 sm:w-52">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#706e6b]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, user, platform..."
                className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white pl-8 pr-2.5 text-xs text-[#181818] outline-none transition focus:border-[#0176d3]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs font-medium text-[#181818] outline-none focus:border-[#0176d3]"
            >
              <option value="all">Status: All</option>
              <option value="Pending Approval">Pending Approval</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Published">Published</option>
              <option value="Rejected">Rejected</option>
              <option value="Failed">Failed</option>
            </select>

            <select
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value)}
              className="h-8 rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs font-medium text-[#181818] outline-none focus:border-[#0176d3]"
            >
              <option value="all">Platform: All</option>
              <option value="linkedin">LinkedIn</option>
              <option value="instagram">Instagram</option>
              <option value="facebook">Facebook</option>
            </select>

            <ExportButton onClick={handleExport} disabled={filteredPosts.length === 0} />
          </div>
        </div>

        {error ? (
          <div className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-[#ba0517]">
            {error}
          </div>
        ) : null}
        {banner ? (
          <div className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[#2e844a]">
            {banner}
          </div>
        ) : null}
      </section>

      <section className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs">
        {loading ? (
          <div className="p-3">
            <TableSkeleton rows={6} cols={8} />
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="m-3 rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] p-8 text-center text-xs text-[#706e6b]">
            No posts waiting for approval or matching your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="salesforce-table">
              <thead>
                <tr>
                  <SortableHeader label="Approval No." sortKey="autoNumber" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Post Title" sortKey="title" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <th>Content &amp; Visual</th>
                  <SortableHeader label="Platform" sortKey="platform" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Requested By" sortKey="requestedByName" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Request" sortKey="requestedAction" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Status" sortKey="status" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredPosts.map((p) => {
                  const detailHref = `/post-approvals/${encodeURIComponent(p.id)}`;
                  const canApprove =
                    p.status === "Pending Approval" || p.status === "Failed" || p.status === "Rejected";
                  const canReject =
                    p.status === "Pending Approval" || p.status === "Failed" || p.status === "Scheduled";
                  const isBusy = reviewingId === p.id;

                  return (
                    <tr key={p.id}>
                      <td className="whitespace-nowrap">
                        <Link
                          href={detailHref}
                          className="inline-block rounded bg-[#eef4ff] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                        >
                          {p.autoNumber || "APR-001"}
                        </Link>
                      </td>
                      <td className="max-w-[180px]">
                        <Link
                          href={detailHref}
                          title={p.title}
                          className="line-clamp-2 font-semibold text-[#0176d3] hover:underline"
                        >
                          {p.title || "Untitled Post"}
                        </Link>
                        {p.taskAutoNumber ? (
                          <span className="mt-0.5 block font-mono text-[10px] text-[#706e6b]">
                            {p.taskAutoNumber}
                          </span>
                        ) : null}
                      </td>
                      <td className="max-w-[230px]">
                        <div className="flex min-w-0 items-start gap-2">
                          {p.imageUrl ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={p.imageUrl}
                              alt={p.title || "Post visual"}
                              className="h-9 w-12 shrink-0 rounded border border-[#dddbda] object-cover"
                            />
                          ) : null}
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-xs text-[#444444]">{p.content || "—"}</p>
                            {p.rejectionReason ? (
                              <p className="mt-0.5 truncate text-[10px] font-medium text-[#ba0517]">
                                Reason: {p.rejectionReason}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap">
                        <span className="rounded bg-[#eef4ff] px-2 py-0.5 text-[11px] font-semibold text-[#0176d3]">
                          {p.platform || "LinkedIn"}{p.accountName && " · " + p.accountName}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-xs text-[#181818]">
                        {p.requestedByName || p.createdBy || "—"}
                      </td>
                      <td className="whitespace-nowrap text-xs text-[#444444]">
                        {p.requestedAction === "schedule" ? (
                          <div>
                            <span className="font-semibold text-purple-700">Schedule</span>
                            {p.scheduledAt ? (
                              <span className="block text-[10px] text-[#706e6b]">
                                {formatDateTimeIST(p.scheduledAt)}
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          <span className="font-semibold text-[#032d60]">Publish Now</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            STATUS_BADGE[p.status] || "border-[#dddbda] bg-[#fafaf9] text-[#444444]"
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {canApprove ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                p.status === "Rejected"
                                  ? setReapproveModalPost(p)
                                  : handleDecision(p.id, "approve")
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#2e844a] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1f6235] disabled:opacity-50"
                            >
                              {isBusy ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
                              {p.status === "Rejected" ? "Re-Approve" : "Approve"}
                            </button>
                          ) : null}
                          {canReject ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setRejectModalPost(p);
                                setRejectReason("");
                              }}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-red-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#ba0517] hover:bg-red-50 disabled:opacity-50"
                            >
                              <X size={11} />
                              {p.status === "Scheduled" ? "Cancel & Reject" : "Reject"}
                            </button>
                          ) : null}
                          {!canApprove && !canReject ? (
                            <Link
                              href={detailHref}
                              className="rounded-full border border-[#dddbda] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0176d3] hover:bg-[#eef4ff]"
                            >
                              View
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
        )}
      </section>

      {rejectModalPost ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          onClick={() => !reviewingId && setRejectModalPost(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#fafaf9] px-4 py-2.5">
              <h3 className="text-sm font-bold text-[#032d60]">Reject Post</h3>
              <button
                type="button"
                onClick={() => setRejectModalPost(null)}
                className="text-[#706e6b] hover:text-[#181818]"
              >
                <X size={15} />
              </button>
            </div>
            <div className="space-y-3 p-4">
              <p className="text-xs text-[#444444]">
                Rejecting <span className="font-semibold text-[#181818]">{rejectModalPost.title}</span> ensures it can never be published to social media.
              </p>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#706e6b]">
                  Rejection Reason (Optional)
                </label>
                <textarea
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Share why this post is rejected..."
                  className="w-full rounded-md border border-[#c9c9c9] px-3 py-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#f3f3f3] pt-3">
                <button
                  type="button"
                  onClick={() => setRejectModalPost(null)}
                  className="rounded-full border border-[#747474] bg-white px-3.5 py-1 text-xs font-semibold text-[#444444]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={reviewingId === rejectModalPost.id}
                  onClick={() => handleDecision(rejectModalPost.id, "reject", rejectReason)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#ba0517] px-4 py-1 text-xs font-semibold text-white hover:bg-[#8e0311] disabled:opacity-50"
                >
                  {reviewingId === rejectModalPost.id ? <Loader2 size={12} className="animate-spin" /> : null}
                  Confirm Reject
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <ReapprovePostModal
        open={Boolean(reapproveModalPost)}
        post={reapproveModalPost}
        busy={Boolean(reapproveModalPost && reviewingId === reapproveModalPost.id)}
        onClose={() => setReapproveModalPost(null)}
        onConfirm={({ overrideAction, scheduledAt }) => {
          if (!reapproveModalPost) return;
          handleDecision(reapproveModalPost.id, "approve", "", { overrideAction, scheduledAt });
        }}
      />
    </main>
  );
}
