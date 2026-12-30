"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Link2Off,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

function LinkedInBrandIcon({ className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
    </svg>
  );
}

function formatDateIST(iso) {
  if (!iso) return "—";
  try {
    return (
      new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }).format(new Date(iso)) + " IST"
    );
  } catch {
    return String(iso);
  }
}

export default function LinkedInIntegrationPage() {
  const [loading, setLoading] = useState(true);
  const [disconnecting, setDisconnecting] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [connection, setConnection] = useState({
    connected: false,
    displayName: "",
    emailAddress: "",
    connectedAt: null,
  });
  const [banner, setBanner] = useState(null);
  const [taskPosts, setTaskPosts] = useState([]);
  const [publishingPostId, setPublishingPostId] = useState(null);

  const loadTaskPosts = useCallback(async () => {
    try {
      const res = await fetch("/api/task-posts");
      const data = await res.json();
      if (res.ok && Array.isArray(data?.posts)) {
        setTaskPosts(data.posts);
      }
    } catch {}
  }, []);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/integrations/status", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || data?.error) {
        throw new Error(data?.error || "Failed to load LinkedIn integration status.");
      }
      setConfigured(data?.configured?.linkedin !== false);
      setConnection({
        connected: !!data?.connections?.linkedin?.connected,
        displayName: data?.connections?.linkedin?.displayName || "",
        emailAddress: data?.connections?.linkedin?.emailAddress || "",
        connectedAt: data?.connections?.linkedin?.connectedAt || null,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Could not check LinkedIn status.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
    loadTaskPosts();

    const onPublished = () => loadTaskPosts();
    window.addEventListener("task-post-published", onPublished);

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const connected = params.get("connected");
      const err = params.get("error");

      if (connected === "linkedin") {
        setBanner({
          type: "success",
          text: "LinkedIn account connected successfully. You can now publish posts directly from Create & Post.",
        });
      } else if (err) {
        const messageMap = {
          not_configured: "LinkedIn OAuth credentials are not configured in environment variables.",
          state_error: "LinkedIn OAuth state verification failed. Please try connecting again.",
        };
        setBanner({
          type: "error",
          text: messageMap[err] || decodeURIComponent(err),
        });
      }

      if (connected || err) {
        window.history.replaceState({}, "", "/linkedin-integration");
      }
    }

    return () => window.removeEventListener("task-post-published", onPublished);
  }, [loadStatus, loadTaskPosts]);

  const handleConnect = () => {
    if (!configured) {
      setBanner({
        type: "error",
        text: "LinkedIn integration is not configured. Check LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET in .env.local.",
      });
      return;
    }
    setRedirecting(true);
    window.location.href = "/api/integrations/connect?provider=linkedin&returnTo=/linkedin-integration";
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    setBanner(null);
    try {
      const res = await fetch("/api/integrations/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "linkedin" }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Failed to disconnect LinkedIn account.");
      }
      await loadStatus();
      setBanner({
        type: "success",
        text: "LinkedIn account disconnected successfully.",
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to disconnect LinkedIn account.",
      });
    } finally {
      setDisconnecting(false);
    }
  };

  const callbackUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/integrations/callback`
      : "http://localhost:3000/api/integrations/callback";

  return (
    <main className="min-h-full space-y-2.5 bg-[#f3f3f3] p-2.5 sm:p-3">
      {/* Salesforce Record Highlights Panel */}
      <section className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0A66C2] text-white">
              <LinkedInBrandIcon className="h-4 w-4" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-sm font-bold tracking-tight text-[#032d60] dark:text-white">
                LinkedIn Account
              </h1>
              {loading ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#f3f3f3] px-2 py-0.5 text-[10px] font-medium text-[#444444]">
                  <Loader2 size={10} className="animate-spin" />
                  Checking...
                </span>
              ) : connection.connected ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#2e844a]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#2e844a]" />
                  Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-[#dd7a01]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#dd7a01]" />
                  Not Connected
                </span>
              )}
            </div>
          </div>

          {/* Salesforce Joined Pill Action Group */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex overflow-hidden rounded-full border border-[#747474] bg-white dark:border-slate-600 dark:bg-slate-800">
              <button
                type="button"
                onClick={loadStatus}
                disabled={loading}
                className="inline-flex h-7 items-center gap-1.5 border-r border-[#dddbda] px-3 text-xs font-semibold text-[#0176d3] transition hover:bg-[#f3f3f3] disabled:opacity-50 dark:border-slate-700"
              >
                <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
                Refresh Status
              </button>
              {connection.connected ? (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  disabled={disconnecting || loading}
                  className="inline-flex h-7 items-center gap-1.5 px-3 text-xs font-semibold text-[#ba0517] transition hover:bg-red-50 disabled:opacity-50"
                >
                  {disconnecting ? <Loader2 size={12} className="animate-spin" /> : <Link2Off size={12} />}
                  Disconnect
                </button>
              ) : null}
            </div>

            <button
              type="button"
              onClick={handleConnect}
              disabled={loading || redirecting || !configured}
              className="inline-flex h-7 items-center gap-1.5 rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white transition hover:bg-[#014486] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {redirecting ? (
                <>
                  <Loader2 size={12} className="animate-spin" />
                  Redirecting...
                </>
              ) : (
                <>
                  <ExternalLink size={12} />
                  {connection.connected ? "Reconnect LinkedIn" : "Connect LinkedIn Account"}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Salesforce Compact Metadata Bar */}
        <div className="mt-2 grid grid-cols-2 gap-2.5 border-t border-[#f3f3f3] pt-2 text-xs sm:grid-cols-4 dark:border-slate-800">
          <div>
            <span className="block text-[11px] font-medium text-[#706e6b]">Status</span>
            <span className="font-semibold text-[#181818] dark:text-slate-200">
              {loading ? "Checking..." : connection.connected ? "Connected" : "Not Connected"}
            </span>
          </div>
          <div>
            <span className="block text-[11px] font-medium text-[#706e6b]">Profile</span>
            <span className="block truncate font-semibold text-[#0176d3]">
              {connection.displayName || "—"}
            </span>
          </div>
          <div>
            <span className="block text-[11px] font-medium text-[#706e6b]">Email</span>
            <span className="block truncate font-medium text-[#181818] dark:text-slate-200">
              {connection.emailAddress || "—"}
            </span>
          </div>
          <div>
            <span className="block text-[11px] font-medium text-[#706e6b]">Connected At</span>
            <span className="block truncate font-medium text-[#181818] dark:text-slate-200">
              {connection.connectedAt ? formatDateIST(connection.connectedAt) : "—"}
            </span>
          </div>
        </div>

        {!configured ? (
          <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-[#dd7a01]">
            Missing <code className="font-semibold">LINKEDIN_CLIENT_ID</code> or{" "}
            <code className="font-semibold">LINKEDIN_CLIENT_SECRET</code> in your environment configuration.
          </div>
        ) : null}
      </section>

      {banner ? (
        <div
          className={`flex items-center gap-2.5 rounded-lg border px-4 py-2.5 text-xs ${
            banner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-[#2e844a]"
              : "border-red-200 bg-red-50 text-[#ba0517]"
          }`}
        >
          {banner.type === "success" ? (
            <CheckCircle2 size={15} className="shrink-0" />
          ) : (
            <AlertCircle size={15} className="shrink-0" />
          )}
          <div className="flex-1 font-medium">{banner.text}</div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-semibold underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Salesforce 2-Column Workspace Grid */}
      <div className="grid gap-3 lg:grid-cols-12">
        <div className="rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs lg:col-span-7 dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-[#f3f3f3] pb-2 text-sm font-semibold text-[#181818] dark:border-slate-800 dark:text-white">
            <Sparkles size={15} className="text-[#0176d3]" />
            Connected LinkedIn Capabilities
          </div>
          <ul className="mt-3 space-y-1.5 text-xs text-[#444444] dark:text-slate-300">
            <li>• Authorize Marketing AI with OpenID &amp; <code className="rounded bg-[#f3f3f3] px-1 py-0.5 text-[11px]">w_member_social</code> to publish posts directly from Create &amp; Post.</li>
            <li>• Sync your connected LinkedIn account status automatically across your workspace.</li>
            <li>• Reconnect or disconnect your LinkedIn account anytime without affecting campaigns.</li>
          </ul>
          <div className="mt-3 pt-2">
            <Link
              href="/create-post"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#747474] bg-white px-3.5 py-1 text-xs font-semibold text-[#0176d3] hover:bg-[#f3f3f3]"
            >
              Open Create &amp; Post
              <ArrowRight size={12} />
            </Link>
          </div>
        </div>

        <div className="rounded-lg border border-[#dddbda] bg-white p-4 shadow-2xs lg:col-span-5 dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-[#f3f3f3] pb-2 text-sm font-semibold text-[#181818] dark:border-slate-800 dark:text-white">
            <ShieldCheck size={15} className="text-[#2e844a]" />
            OAuth Callback Configuration
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-[#444444] dark:text-slate-400">
            Register this exact URL under <span className="font-semibold text-[#181818]">Auth → Authorized redirect URLs</span> and enable{" "}
            <code className="rounded bg-[#f3f3f3] px-1 py-0.5 text-[11px]">Share on LinkedIn</code> &amp;{" "}
            <code className="rounded bg-[#f3f3f3] px-1 py-0.5 text-[11px]">Sign In with LinkedIn using OpenID Connect</code>:
          </p>
          <div className="mt-2.5 break-all rounded-md border border-[#dddbda] bg-[#fafaf9] px-3 py-2 font-mono text-[11px] text-[#181818] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {callbackUrl}
          </div>
        </div>
      </div>

      {/* Scheduled & Task LinkedIn Posts Queue */}
      <section className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dddbda] bg-[#fafaf9] px-4 py-2.5 dark:border-slate-700 dark:bg-slate-800">
          <div className="flex items-center gap-2">
            <CalendarClock size={15} className="text-[#0176d3]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#032d60] dark:text-white">
              Task LinkedIn Drafts &amp; Scheduled Queue ({taskPosts.length})
            </h2>
          </div>
          <Link
            href="/my-tasks"
            className="text-xs font-semibold text-[#0176d3] hover:underline"
          >
            Open Tasks to Draft Posts →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="salesforce-table">
            <thead>
              <tr>
                <th>Post &amp; Task</th>
                <th>Status</th>
                <th>Scheduled / Published Time</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {taskPosts.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-xs text-[#706e6b]">
                    No task LinkedIn posts yet. Open any Task record and switch to the <strong>Post &amp; Schedule</strong> tab to draft, finalize, and schedule posts.
                  </td>
                </tr>
              ) : (
                taskPosts.slice(0, 12).map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="flex items-start gap-2.5">
                        {p.imageUrl ? (
                          <a href={p.imageUrl} target="_blank" rel="noreferrer" className="shrink-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={p.imageUrl}
                              alt={p.title || "Post visual"}
                              className="h-11 w-14 rounded border border-[#dddbda] object-cover hover:border-[#0176d3]"
                            />
                          </a>
                        ) : null}
                        <div className="min-w-0">
                          <Link
                            href={`/tasks/${encodeURIComponent(p.taskId)}?tab=post&postId=${encodeURIComponent(p.id)}`}
                            className="font-semibold text-[#0176d3] hover:underline"
                          >
                            {p.title || "Untitled LinkedIn Post"}
                          </Link>
                          {p.content ? (
                            <p className="mt-0.5 line-clamp-2 max-w-md text-[11px] text-[#444444]">
                              {p.content}
                            </p>
                          ) : null}
                          <p className="text-[11px] text-[#706e6b]">
                            Task: {p.taskAutoNumber ? `${p.taskAutoNumber} · ` : ""}
                            {p.taskTitle || p.taskId}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span
                        className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          p.status === "Published"
                            ? "border-emerald-200 bg-emerald-50 text-[#2e844a]"
                            : p.status === "Scheduled"
                            ? "border-purple-200 bg-purple-50 text-purple-700"
                            : p.status === "Finalized"
                            ? "border-blue-200 bg-[#eef4ff] text-[#0176d3]"
                            : p.status === "Failed"
                            ? "border-red-200 bg-red-50 text-[#ba0517]"
                            : "border-[#dddbda] bg-[#fafaf9] text-[#444444]"
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap text-xs text-[#444444]">
                      {p.status === "Published" && p.publishedAt
                        ? formatDateIST(p.publishedAt)
                        : p.status === "Scheduled" && p.scheduledAt
                        ? formatDateIST(p.scheduledAt)
                        : "—"}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/tasks/${encodeURIComponent(p.taskId)}?tab=post&postId=${encodeURIComponent(p.id)}`}
                          className="rounded border border-[#dddbda] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0176d3] hover:bg-[#eef4ff]"
                        >
                          Open Post
                        </Link>
                        {(p.status === "Finalized" || p.status === "Scheduled" || p.status === "Failed") && connection.connected ? (
                          <button
                            type="button"
                            disabled={publishingPostId === p.id}
                            onClick={async () => {
                              setPublishingPostId(p.id);
                              setBanner(null);
                              try {
                                const res = await fetch(`/api/task-posts/${encodeURIComponent(p.id)}`, {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ action: "publish_now" }),
                                });
                                const data = await res.json();
                                if (!res.ok || data?.error) throw new Error(data?.error || "Failed to publish.");
                                setBanner({ type: "success", text: "Published task post to LinkedIn." });
                                await loadTaskPosts();
                              } catch (err) {
                                setBanner({ type: "error", text: err instanceof Error ? err.message : "Failed to publish." });
                              } finally {
                                setPublishingPostId(null);
                              }
                            }}
                            className="cursor-pointer rounded border border-[#0A66C2] bg-[#0A66C2] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[#004182] disabled:opacity-50"
                          >
                            {publishingPostId === p.id ? "Publishing..." : "Publish Now"}
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
