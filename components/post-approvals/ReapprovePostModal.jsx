"use client";

import { useState } from "react";
import { CalendarClock, Check, Loader2, Send, X } from "lucide-react";
import { formatDateTimeIST } from "../../lib/objectUtils";

function toLocalDateTimeParts(dateObj) {
  const d =
    dateObj instanceof Date && !Number.isNaN(dateObj.getTime())
      ? dateObj
      : new Date(Date.now() + 30 * 60000);
  return {
    date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
    time: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
  };
}

function ReapprovePostModalBody({ post, busy = false, onClose, onConfirm }) {
  const [openedAtMs] = useState(() => Date.now());
  const [initialParts] = useState(() => {
    const origMs = post?.scheduledAt ? Date.parse(post.scheduledAt) : NaN;
    const base =
      Number.isFinite(origMs) && origMs > Date.now()
        ? new Date(origMs)
        : new Date(Date.now() + 30 * 60000);
    return toLocalDateTimeParts(base);
  });
  const [schedDate, setSchedDate] = useState(initialParts.date);
  const [schedTime, setSchedTime] = useState(initialParts.time);
  const [localError, setLocalError] = useState("");

  const origMs = post.scheduledAt ? Date.parse(post.scheduledAt) : NaN;
  const isOriginalSchedule = post.requestedAction === "schedule" && Number.isFinite(origMs);
  const isFutureOriginal = isOriginalSchedule && origMs > openedAtMs;
  const isPastOriginal = isOriginalSchedule && origMs <= openedAtMs;

  const applyPreset = (preset) => {
    const now = new Date();
    let target = new Date(now.getTime() + 30 * 60000);
    if (preset === "15m") target = new Date(now.getTime() + 15 * 60000);
    else if (preset === "1h") target = new Date(now.getTime() + 60 * 60000);
    else if (preset === "tomorrow") {
      target = new Date(now);
      target.setDate(target.getDate() + 1);
      target.setHours(10, 0, 0, 0);
    }
    const parts = toLocalDateTimeParts(target);
    setSchedDate(parts.date);
    setSchedTime(parts.time);
    setLocalError("");
  };

  const handleCustomSchedule = () => {
    if (!schedDate || !schedTime) {
      setLocalError("Please choose both date and time to schedule.");
      return;
    }
    const dt = new Date(`${schedDate}T${schedTime}:00`);
    if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) {
      setLocalError("Scheduled date and time must be in the future.");
      return;
    }
    setLocalError("");
    onConfirm?.({ overrideAction: "schedule", scheduledAt: dt.toISOString() });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      onClick={() => !busy && onClose?.()}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#fafaf9] px-4 py-2.5">
          <div>
            <h3 className="text-sm font-bold text-[#032d60]">Re-Approve Rejected Post</h3>
            <p className="text-[11px] text-[#706e6b] line-clamp-1">{post.title || "Untitled Post"}</p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => onClose?.()}
            className="cursor-pointer text-[#706e6b] hover:text-[#181818] disabled:opacity-50"
          >
            <X size={15} />
          </button>
        </div>

        <div className="space-y-3.5 p-4">
          {localError ? (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-[#ba0517]">
              {localError}
            </div>
          ) : null}

          {isPastOriginal ? (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Original scheduled time (<strong>{formatDateTimeIST(post.scheduledAt)}</strong>) has already passed.
              Choose either to <strong>Publish Immediately</strong> or set a new future schedule below.
            </div>
          ) : null}

          {isFutureOriginal ? (
            <div className="rounded-md border border-purple-200 bg-purple-50/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-purple-900">Keep Original Schedule</p>
                  <p className="text-[11px] text-purple-700">
                    Scheduled for <strong>{formatDateTimeIST(post.scheduledAt)}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onConfirm?.({ overrideAction: "", scheduledAt: null })}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-purple-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-purple-800 disabled:opacity-50"
                >
                  {busy ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                  Approve Same Schedule
                </button>
              </div>
            </div>
          ) : null}

          <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#032d60]">
                <CalendarClock size={13} className="text-purple-700" />
                {isFutureOriginal ? "Or Set a New Schedule Time" : "Option 1: Schedule for Future"}
              </span>
              <div className="flex flex-wrap gap-1">
                {[
                  { id: "15m", label: "+15m" },
                  { id: "1h", label: "+1h" },
                  { id: "tomorrow", label: "Tomorrow 10 AM" },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className="cursor-pointer rounded-full border border-[#dddbda] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#444444] hover:border-[#0176d3] hover:text-[#0176d3]"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={schedDate}
                onChange={(e) => setSchedDate(e.target.value)}
                className="h-8 rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
              />
              <input
                type="time"
                value={schedTime}
                onChange={(e) => setSchedTime(e.target.value)}
                className="h-8 rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
              />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleCustomSchedule}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-purple-700 bg-white px-3.5 py-1.5 text-xs font-semibold text-purple-700 hover:bg-purple-50 disabled:opacity-50"
            >
              {busy ? <Loader2 size={12} className="animate-spin" /> : <CalendarClock size={12} />}
              Approve &amp; Schedule
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50/60 p-3">
            <div>
              <p className="text-xs font-bold text-[#1f6235]">
                {isFutureOriginal ? "Or Publish Right Now" : "Option 2: Publish Immediately"}
              </p>
              <p className="text-[11px] text-[#2e844a]">
                Posts immediately on the submitter&apos;s connected {post.platform || "social"} account.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => onConfirm?.({ overrideAction: "publish_now", scheduledAt: null })}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#2e844a] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1f6235] disabled:opacity-50"
            >
              {busy ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
              Publish Immediately
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ReapprovePostModal({ open, post, busy = false, onClose, onConfirm }) {
  if (!open || !post) return null;
  return (
    <ReapprovePostModalBody
      key={`${post.id}-${post.scheduledAt || ""}-${post.status || ""}`}
      post={post}
      busy={busy}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}
