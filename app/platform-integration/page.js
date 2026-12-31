"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Camera,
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

export default function PlatformIntegrationPage() {
  const [provider, setProvider] = useState("linkedin");
  const [accounts, setAccounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [disconnecting, setDisconnecting] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [banner, setBanner] = useState(null);
  const [queue, setQueue] = useState([]);
  const isInstagram = provider === "instagram";
  const label = isInstagram ? "Instagram" : "LinkedIn";
  const configured = accounts.configured?.[provider] !== false;
  const connection = accounts.connections?.[provider] || {};
  const taskPosts = queue.filter(p => p.platform === label);
  const [publishingPostId, setPublishingPostId] = useState(null);

  const loadTaskPosts = useCallback(async () => {
    try {
      const res = await fetch("/api/task-posts?includeStandalone=1", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && Array.isArray(data?.posts)) {
        setQueue(data.posts);
      } else throw new Error(data.error || "Could not load posts.");
    } catch (err) {
      setBanner({ type: "error", text: err.message });
    }
  }, []);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/integrations/status", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || data?.error) {
        throw new Error(data?.error || "Failed to load platform status.");
      }
      setAccounts(data);
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Could not check platform status.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
    loadTaskPosts();

    const onPublished = () => loadTaskPosts();
    window.addEventListener("focus", onPublished);
    window.addEventListener("task-post-published", onPublished);

    const params = new URLSearchParams(window.location.search);
    const channel = params.get("connected") || params.get("provider");
    setProvider(channel === "instagram" ? "instagram" : "linkedin");
    if (params.has("connected")) setBanner({ type: "success", text: "Account connected successfully." });
    if (params.has("error")) setBanner({ type: "error", text: params.get("error") === "state_error"
      ? "Authorization expired. Please connect again." : params.get("error") });
    if (params.has("connected") || params.has("error")) {
      window.history.replaceState({}, "", "/platform-integration?provider=" + (channel === "instagram" ? "instagram" : "linkedin"));
    }
    return () => {
      window.removeEventListener("focus", onPublished);
      window.removeEventListener("task-post-published", onPublished);
    };
  }, [loadStatus, loadTaskPosts]);

  useEffect(() => {
    const target = document.getElementById(window.location.hash.slice(1));
    if (target) {
      target.scrollIntoView({ block: "center" });
      const details = target.querySelector("details");
      if (details) details.open = true;
    }
  }, [queue, provider]);

  function handleConnect() {
    setRedirecting(true);
    window.location.href = "/api/integrations/connect?provider=" + provider + "&returnTo=/platform-integration";
  }

  async function handleDisconnect() {
    setDisconnecting(true);
    try {
      const res = await fetch("/api/integrations/disconnect", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
      });
      if (!res.ok) throw new Error("Could not disconnect " + label);
      await loadStatus();
      setBanner({ type: "success", text: label + " disconnected. Scheduled posts still require the original account." });
    } catch (err) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setDisconnecting(false);
    }
  }

  const callbackUrl = accounts.callbackUrl;
  const unified = accounts.instagramLogin?.unified;
  return (
    <main className="min-h-full space-y-2.5 bg-[#f3f3f3] p-2.5 sm:p-3 dark:bg-slate-950">
      <header className="rounded-lg border border-[#dddbda] bg-white px-4 pt-4 dark:border-slate-700 dark:bg-slate-900">
        <h1 className="text-lg font-bold text-[#032d60] dark:text-white">Platform Integration</h1>
        <nav aria-label="Social platforms" className="mt-2 flex gap-5">
          {["linkedin", "instagram"].map(key => (
            <button key={key} type="button" aria-pressed={provider === key} disabled={disconnecting || redirecting}
              onClick={() => {
                setProvider(key);
                setBanner(null);
                window.history.replaceState({}, "", "/platform-integration?provider=" + key);
              }}
              className={"inline-flex items-center gap-2 border-b-[3px] py-2.5 text-sm font-semibold " +
                (provider === key ? "border-[#0176d3] text-[#0176d3]" : "border-transparent text-slate-500")}>
              {key === "instagram" ? <Camera size={16} className="text-pink-600" /> : <LinkedInBrandIcon className="h-4 w-4 text-blue-700" />}
              {key === "instagram" ? "Instagram" : "LinkedIn"}
              <span title={accounts.connections?.[key]?.connected ? "Connected" : "Disconnected"}
                className={"h-2 w-2 rounded-full " + (accounts.connections?.[key]?.connected ? "bg-emerald-500" : "bg-slate-300")} />
            </button>
          ))}
        </nav>
      </header>
      <section className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0A66C2] text-white">
              {isInstagram ? <Camera size={16} /> : <LinkedInBrandIcon className="h-4 w-4" />}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold tracking-tight text-[#032d60] dark:text-white">
                {label} Account
              </h2>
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
                onClick={() => { setBanner(null); loadStatus(); loadTaskPosts(); }}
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
                  {connection.connected ? "Reconnect " + label : "Connect " + label + " Account"}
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
            <span className="block text-[11px] font-medium text-[#706e6b]">{isInstagram ? "Access expires" : "Email"}</span>
            <span className="block truncate font-medium text-[#181818] dark:text-slate-200">
              {isInstagram ? formatDateIST(connection.expiresAt) : connection.emailAddress || "-"}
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
            Missing <code className="font-semibold">{provider.toUpperCase()}_CLIENT_ID</code> or{" "}
            <code className="font-semibold">{provider.toUpperCase()}_CLIENT_SECRET</code> in your environment configuration.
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
            {label} publishing
          </div>
          <div className="mt-3 space-y-2 text-xs text-[#444444] dark:text-slate-300">
            <p>{isInstagram ? "Connect a Business or Creator account. Upload a single feed photo and add a caption of up to 2,200 characters including hashtags."
              : "Connect a member profile to publish text posts or posts with an image."}</p>
            <p>Submit each post for manager approval. Approved posts use the original account and publish immediately or at the scheduled time.</p>
          </div>
          <div className="mt-3 pt-2">
            <Link
              href={"/create-post?compose=" + provider}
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
            {isInstagram ? (unified
              ? "Unified Login uses your Meta App ID. Register this callback in the configuration with instagram_basic and instagram_content_publish."
              : "Direct Instagram Login needs the Instagram App ID under API setup with Instagram login. If Meta shows Unified Login, set INSTAGRAM_CONFIG_ID and use your Meta app credentials.")
              : "Register this redirect URL in LinkedIn Developer settings. Enable Share on LinkedIn and Sign In with LinkedIn using OpenID Connect."}
          </p>
          <div className="mt-2.5 break-all rounded-md border border-[#dddbda] bg-[#fafaf9] px-3 py-2 font-mono text-[11px] text-[#181818] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {callbackUrl}
          </div>
          {isInstagram && accounts.instagramLogin && (
            <div className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <p>Configured app ID · <code>{accounts.instagramLogin.clientId || "Missing"}</code></p>
              {callbackUrl && !callbackUrl.startsWith("https://") && (
                <p className="text-amber-700">For Unified Login, set NEXT_PUBLIC_APP_URL to the registered HTTPS origin and open the app there.</p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Task and standalone posts for this platform */}
      <section className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dddbda] bg-[#fafaf9] px-4 py-2.5 dark:border-slate-700 dark:bg-slate-800">
          <div className="flex items-center gap-2">
            <CalendarClock size={15} className="text-[#0176d3]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#032d60] dark:text-white">
              {label} posts ({taskPosts.length})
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
                    No {label} posts yet. Open any Task record and switch to the <strong>Post &amp; Schedule</strong> tab to draft, finalize, and schedule posts.
                  </td>
                </tr>
              ) : (
                taskPosts.map((p) => (
                  <tr id={"post-" + p.id} key={p.id}>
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
                            href={p.taskId ? `/tasks/${encodeURIComponent(p.taskId)}?tab=post&postId=${encodeURIComponent(p.id)}` : "#post-" + p.id}
                            className="font-semibold text-[#0176d3] hover:underline"
                          >
                            {p.title || "Untitled " + label + " Post"}
                          </Link>
                          {p.content ? (
                            <p className="mt-0.5 line-clamp-2 max-w-md text-[11px] text-[#444444]">
                              {p.content}
                            </p>
                          ) : null}
                          <p className="text-[11px] text-[#706e6b]">
                            {p.taskId ? [p.taskAutoNumber, p.taskTitle || p.taskId].filter(Boolean).join(" · ") : "Create & Post"}
                            {p.accountName && " · " + p.accountName}
                            {p.externalId && " · " + p.externalId}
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
                            : p.status === "Pending Approval"
                            ? "border-amber-200 bg-amber-50 text-amber-800"
                            : p.status === "Rejected"
                            ? "border-red-300 bg-red-50 text-[#ba0517]"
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
                        : p.scheduledAt
                        ? formatDateIST(p.scheduledAt)
                        : "—"}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {p.taskId ? <Link
                          href={`/tasks/${encodeURIComponent(p.taskId)}?tab=post&postId=${encodeURIComponent(p.id)}`}
                          className="rounded border border-[#dddbda] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0176d3] hover:bg-[#eef4ff]"
                        >
                          Open Post
                        </Link> : <details className="max-w-xs text-left text-xs">
                          <summary className="cursor-pointer font-semibold text-[#0176d3]">View post</summary>
                          <p className="whitespace-pre-wrap break-words py-2">{p.content}</p>
                        </details>}
                        {(p.errorMessage || p.rejectionReason) && <span className="max-w-xs whitespace-normal text-xs text-red-700">{p.errorMessage || p.rejectionReason}</span>}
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
                                setBanner({
                                  type: "success",
                                  text: data?.message || "Submitted post for manager approval.",
                                });
                                await loadTaskPosts();
                              } catch (err) {
                                setBanner({ type: "error", text: err instanceof Error ? err.message : "Failed to publish." });
                              } finally {
                                setPublishingPostId(null);
                              }
                            }}
                            className="cursor-pointer rounded border border-[#0A66C2] bg-[#0A66C2] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[#004182] disabled:opacity-50"
                          >
                            {publishingPostId === p.id ? "Submitting..." : "Submit for approval"}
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
