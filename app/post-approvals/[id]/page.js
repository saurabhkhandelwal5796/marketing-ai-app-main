"use client";

import { composeSocialCaption } from "../../../lib/socialCaption";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Check, ClipboardList, FileText, Image as ImageIcon, Loader2, ShieldCheck, X } from "lucide-react";
import { getClientSession } from "../../../lib/sessionClient";
import {
  LightningRecordTabs,
  MiscInfoCard,
  ObjectDetailLayout,
  ParentLookupCard,
  TableSkeleton,
} from "../../../components/salesforce/ObjectPrimitives";
import ReapprovePostModal from "../../../components/post-approvals/ReapprovePostModal";
import { formatDateTimeIST } from "../../../lib/objectUtils";

export default function PostApprovalDetailPage() {
  const params = useParams();
  const postId = String(params?.id || "");

  const [sessionUser, setSessionUser] = useState(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");
  const [activeTab, setActiveTab] = useState("details");
  const [reviewing, setReviewing] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [reapproveOpen, setReapproveOpen] = useState(false);

  const loadPost = useCallback(async () => {
    if (!postId) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/post-approvals/${encodeURIComponent(postId)}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Failed to load approval record.");
      setPost(data?.post || null);
    } catch (e) {
      setError(e?.message || "Failed to load approval record.");
    } finally {
      setLoading(false);
    }
  }, [postId]);

  useEffect(() => {
    let active = true;
    (async () => {
      const user = await getClientSession({ force: true });
      if (!active) return;
      setSessionUser(user || null);
      setSessionReady(true);
      if (user?.is_manager) {
        await loadPost();
      } else {
        setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadPost]);

  const handleDecision = async (decision, reason = "", extra = {}) => {
    setError("");
    setBanner("");
    setReviewing(true);
    try {
      const res = await fetch(`/api/post-approvals/${encodeURIComponent(postId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, reason, ...extra, expectedUpdatedAt: post?.updatedAt }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Failed to ${decision} post.`);
      setPost(data?.post || post);
      setBanner(data?.message || `Post ${decision}d.`);
      setRejectOpen(false);
      setRejectReason("");
      setReapproveOpen(false);
      await loadPost();
      window.dispatchEvent(new CustomEvent("task-post-published"));
    } catch (e) {
      setError(e?.message || `Failed to ${decision} post.`);
      await loadPost();
    } finally {
      setReviewing(false);
    }
  };

  if (sessionReady && !sessionUser?.is_manager) {
    return (
      <main className="min-h-full bg-[#f3f3f3] p-3">
        <div className="mx-auto max-w-lg rounded-lg border border-[#dddbda] bg-white p-6 text-center shadow-2xs">
          <ShieldCheck size={24} className="mx-auto mb-2 text-amber-700" />
          <h1 className="text-sm font-bold text-[#032d60]">Manager Access Only</h1>
          <Link
            href="/dashboard"
            className="mt-4 inline-flex rounded-full bg-[#0176d3] px-4 py-1.5 text-xs font-semibold text-white"
          >
            Back to Dashboard
          </Link>
        </div>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="min-h-full bg-[#f3f3f3] p-3">
        <div className="rounded-lg border border-[#dddbda] bg-white p-4">
          <TableSkeleton rows={6} cols={4} />
        </div>
      </main>
    );
  }

  if (!post) {
    return (
      <main className="min-h-full bg-[#f3f3f3] p-3">
        <div className="rounded-lg border border-[#dddbda] bg-white p-4">
          <p className="text-xs font-semibold text-[#ba0517]">{error || "Approval record not found."}</p>
          <Link
            href="/post-approvals"
            className="mt-3 inline-flex rounded-full border border-[#747474] bg-white px-3 py-1 text-xs font-semibold text-[#0176d3]"
          >
            ← Back to Post for Approval
          </Link>
        </div>
      </main>
    );
  }

  const canApprove =
    post.status === "Pending Approval" || post.status === "Failed" || post.status === "Rejected";
  const canReject =
    post.status === "Pending Approval" || post.status === "Failed" || post.status === "Scheduled";
  const isPastSchedule =
    post.requestedAction === "schedule" &&
    post.scheduledAt &&
    Number.isFinite(Date.parse(post.scheduledAt)) &&
    Date.parse(post.scheduledAt) <= Date.now();

  return (
    <>
      <ObjectDetailLayout
        header={
          <section className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
                    Post for Approval
                  </span>
                  <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3]">
                    {post.autoNumber || "APR-001"}
                  </span>
                  <span className="rounded-full border border-[#dddbda] bg-[#fafaf9] px-2 py-0.5 text-[10px] font-semibold text-[#181818]">
                    {post.status}
                  </span>
                  <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 text-[10px] font-semibold text-[#0176d3]">
                    {post.platform || "LinkedIn"}{post.accountName ? " · " + post.accountName : ""}{post.externalId ? " · " + post.externalId : ""}
                  </span>
                </div>
                <h1 className="mt-0.5 truncate text-sm font-bold text-[#032d60]">{post.title || "Untitled Post"}</h1>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                {canApprove ? (
                  <button
                    type="button"
                    disabled={reviewing}
                    onClick={() =>
                      post.status === "Rejected" ? setReapproveOpen(true) : handleDecision("approve")
                    }
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-[#2e844a] px-3.5 text-xs font-semibold text-white hover:bg-[#1f6235] disabled:opacity-50"
                  >
                    {reviewing ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                    {post.status === "Rejected"
                      ? "Re-Approve"
                      : post.requestedAction === "schedule" && !isPastSchedule
                      ? "Approve & Schedule"
                      : "Approve & Publish Now"}
                  </button>
                ) : null}
                {canReject ? (
                  <button
                    type="button"
                    disabled={reviewing}
                    onClick={() => setRejectOpen(true)}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-red-300 bg-white px-3.5 text-xs font-semibold text-[#ba0517] hover:bg-red-50 disabled:opacity-50"
                  >
                    <X size={12} />
                    {post.status === "Scheduled" ? "Cancel Schedule & Reject" : "Reject"}
                  </button>
                ) : null}
                <Link
                  href="/post-approvals"
                  className="inline-flex h-8 items-center rounded-full border border-[#747474] bg-white px-3 text-xs font-semibold text-[#0176d3] hover:bg-[#f3f3f3]"
                >
                  ← Back to Approvals
                </Link>
              </div>
            </div>

            {error ? (
              <div className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-[#ba0517]">
                {error}
              </div>
            ) : null}
            {banner ? (
              <div className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-[#2e844a]">
                {banner}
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
                id: "details",
                label: "Post Content & Visual",
                icon: FileText,
                content: (
                  <div className="space-y-3">
                    {post.status === "Rejected" ? (
                      <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#ba0517]">
                        <span className="font-bold">Rejected by {post.reviewedByName || "Manager"}:</span>{" "}
                        {post.rejectionReason || "Rejected"} — Blocked from publishing. If rejected by mistake, click{" "}
                        <strong>Re-Approve</strong> above.
                      </div>
                    ) : null}

                    {post.status === "Scheduled" ? (
                      <div className="rounded-md border border-purple-200 bg-purple-50 px-3 py-2 text-xs text-purple-800">
                        Approved &amp; Scheduled for{" "}
                        <strong>{post.scheduledAt ? formatDateTimeIST(post.scheduledAt) : "—"}</strong>. You can still{" "}
                        <strong>Cancel Schedule &amp; Reject</strong> above before it publishes.
                      </div>
                    ) : null}

                    {isPastSchedule && canApprove ? (
                      <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                        Scheduled time ({formatDateTimeIST(post.scheduledAt)}) is already in the past — clicking{" "}
                        <strong>{post.status === "Rejected" ? "Re-Approve & Publish Now" : "Approve & Publish Now"}</strong> will publish this post immediately.
                      </div>
                    ) : null}

                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">
                        Post Caption
                      </p>
                      <div className="mt-1 whitespace-pre-wrap rounded-md border border-[#dddbda] bg-[#fafaf9] p-3 text-xs leading-relaxed text-[#181818]">
                        {composeSocialCaption(post)}
                      </div>
                    </div>

                    {post.imageUrl ? (
                      <div className="overflow-hidden rounded-md border border-[#dddbda] bg-[#fafaf9]">
                        <div className="flex items-center justify-between border-b border-[#ecebea] bg-white px-3 py-1.5">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#032d60]">
                            <ImageIcon size={12} className="text-[#0176d3]" />
                            Attached Social Media Image
                          </span>
                          <a
                            href={post.imageUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] font-semibold text-[#0176d3] hover:underline"
                          >
                            Open Full Image ↗
                          </a>
                        </div>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={post.imageUrl}
                          alt={post.title || "Post visual"}
                          className="max-h-80 w-full object-contain p-3"
                        />
                      </div>
                    ) : null}
                  </div>
                ),
              },
              {
                id: "audit",
                label: "Approval Audit",
                icon: ClipboardList,
                content: (
                  <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                    <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Requested By</p>
                      <p className="mt-1 font-semibold text-[#181818]">
                        {post.requestedByName || post.createdBy || "—"}
                      </p>
                    </div>
                    <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Requested At</p>
                      <p className="mt-1 font-semibold text-[#181818]">
                        {formatDateTimeIST(post.requestedAt || post.updatedAt)}
                      </p>
                    </div>
                    <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Requested Action</p>
                      <p className="mt-1 font-semibold text-[#032d60]">
                        {post.requestedAction === "schedule"
                          ? `Schedule (${post.scheduledAt ? formatDateTimeIST(post.scheduledAt) : "—"})`
                          : "Immediate Publish"}
                      </p>
                    </div>
                    <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Approval Status</p>
                      <p className="mt-1 font-semibold text-[#181818]">{post.approvalStatus || "Pending"}</p>
                    </div>
                    {post.reviewedByName ? (
                      <>
                        <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-3">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Reviewed By</p>
                          <p className="mt-1 font-semibold text-[#181818]">{post.reviewedByName}</p>
                        </div>
                        <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-3">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Reviewed At</p>
                          <p className="mt-1 font-semibold text-[#181818]">{formatDateTimeIST(post.reviewedAt)}</p>
                        </div>
                      </>
                    ) : null}
                  </div>
                ),
              },
            ]}
          />
        }
        right={
          <MiscInfoCard
            title="Record Information"
            autoNumber={post.autoNumber || "APR-001"}
            autoNumberLabel="Approval Number"
            createdAt={post.requestedAt || post.createdAt}
          >
            {post.taskId ? (
              <ParentLookupCard
                label="Parent Task"
                title={`${post.taskAutoNumber ? `${post.taskAutoNumber} · ` : ""}${post.taskTitle || "Open Task"}`}
                href={`/tasks/${encodeURIComponent(post.taskId)}?tab=post&postId=${encodeURIComponent(post.id)}`}
              />
            ) : (
              <ParentLookupCard
                label="Source"
                title="Create & Post (Standalone)"
                href="/create-post"
              />
            )}
          </MiscInfoCard>
        }
      />

      {rejectOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          onClick={() => !reviewing && setRejectOpen(false)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#fafaf9] px-4 py-2.5">
              <h3 className="text-sm font-bold text-[#032d60]">Reject Post</h3>
              <button type="button" onClick={() => setRejectOpen(false)} className="text-[#706e6b]">
                <X size={15} />
              </button>
            </div>
            <div className="space-y-3 p-4">
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Reason for rejection (optional)..."
                className="w-full rounded-md border border-[#c9c9c9] px-3 py-2 text-xs outline-none focus:border-[#0176d3]"
              />
              <div className="flex justify-end gap-2 border-t border-[#f3f3f3] pt-3">
                <button
                  type="button"
                  onClick={() => setRejectOpen(false)}
                  className="rounded-full border border-[#747474] bg-white px-3.5 py-1 text-xs font-semibold text-[#444444]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={reviewing}
                  onClick={() => handleDecision("reject", rejectReason)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#ba0517] px-4 py-1 text-xs font-semibold text-white hover:bg-[#8e0311] disabled:opacity-50"
                >
                  {reviewing ? <Loader2 size={12} className="animate-spin" /> : null}
                  Confirm Reject
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <ReapprovePostModal
        open={reapproveOpen}
        post={post}
        busy={reviewing}
        onClose={() => setReapproveOpen(false)}
        onConfirm={({ overrideAction, scheduledAt }) =>
          handleDecision("approve", "", { overrideAction, scheduledAt })
        }
      />
    </>
  );
}
