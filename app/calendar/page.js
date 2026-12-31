"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, ArrowRight, BarChart3, CheckCircle2, Clock } from "lucide-react";
import CalendarHeader from "../../components/calendar/CalendarHeader";
import CalendarGrid from "../../components/calendar/CalendarGrid";
import MeetingFormModal from "../../components/calendar/MeetingFormModal";
import MeetingDetailsModal from "../../components/calendar/MeetingDetailsModal";
import { addDays, addMonths, CALENDAR_VIEWS, getRangeForView } from "../../lib/calendarUtils";
import { getCurrentSessionId, getCurrentUserId } from "../../lib/getCurrentUserId";
import { getClientSession } from "../../lib/sessionClient";

function shiftDateByView(date, view, direction) {
  if (view === CALENDAR_VIEWS.DAY) return addDays(date, direction);
  if (view === CALENDAR_VIEWS.WEEK) return addDays(date, direction * 7);
  return addMonths(date, direction);
}

function formatDateLabel(date) {
  if (!date) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function CalendarPage() {
  const router = useRouter();
  const [activeDate, setActiveDate] = useState(new Date());
  const [view, setView] = useState(CALENDAR_VIEWS.MONTH);
  const [meetings, setMeetings] = useState([]);
  const [scheduledPosts, setScheduledPosts] = useState([]);
  const [users, setUsers] = useState([]);
  const [sessionUser, setSessionUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const [formOpen, setFormOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState(null);
  const [selectedMeeting, setSelectedMeeting] = useState(null);

  const userMap = useMemo(() => new Map(users.map((user) => [user.id, user])), [users]);

  const trackCalendarAction = async (actionName, details) => {
    try {
      const currentUserId = await getCurrentUserId();
      await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: currentUserId || "anonymous",
          event_type: "action",
          page_name: "Calendar",
          action_name: actionName,
          details,
          session_id: getCurrentSessionId(),
        }),
      });
    } catch {
      // ignore tracking failures
    }
  };

  // Audit tracking - page visit
  useEffect(() => {
    const startTime = Date.now();
    return () => {
      const timeSpent = Date.now() - startTime;
      if (timeSpent > 10000) {
        (async () => {
          const currentUserId = await getCurrentUserId();
          fetch("/api/audit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              user_id: currentUserId || "anonymous",
              event_type: "page_visit",
              page_name: "Calendar",
              time_spent_ms: timeSpent,
              details: `Spent ${Math.round(timeSpent / 1000)} seconds on Calendar page`,
              session_id: getCurrentSessionId(),
            }),
          }).catch(() => {});
        })();
      }
    };
  }, []);

  const loadMeetings = async (date = activeDate, mode = view) => {
    setLoading(true);
    try {
      const range = getRangeForView(date, mode);
      const params = new URLSearchParams({
        from: range.from.toISOString(),
        to: range.to.toISOString(),
      });
      const [meetingsRes, usersRes, sessionUserResult, postsRes] = await Promise.all([
        fetch(`/api/meetings?${params.toString()}`),
        fetch("/api/meetings/users"),
        getClientSession(),
        fetch("/api/task-posts?status=Scheduled&includeStandalone=1").catch(() => null),
      ]);

      const meetingsData = await meetingsRes.json();
      const usersData = await usersRes.json();
      const postsData = postsRes && postsRes.ok ? await postsRes.json().catch(() => ({})) : {};

      if (!meetingsRes.ok || meetingsData?.error) throw new Error(meetingsData?.error || "Failed to fetch meetings.");
      if (!usersRes.ok || usersData?.error) throw new Error(usersData?.error || "Failed to load users.");
      if (!sessionUserResult) throw new Error("Failed to load session.");

      setMeetings(Array.isArray(meetingsData.meetings) ? meetingsData.meetings : []);
      setScheduledPosts(Array.isArray(postsData?.posts) ? postsData.posts : []);
      setUsers(Array.isArray(usersData.users) ? usersData.users : []);
      setSessionUser(sessionUserResult);
    } catch (e) {
      showToast("error", e?.message || "Failed to load calendar.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMeetings(activeDate, view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDate, view]);

  useEffect(() => {
    const onPublished = () => loadMeetings(activeDate, view);
    window.addEventListener("task-post-published", onPublished);
    return () => window.removeEventListener("task-post-published", onPublished);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDate, view]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  const showToast = (type, message) => {
    setToast({ type, message });
  };

  const openCreateModal = (date = null) => {
    const baseDate = date ? new Date(date) : new Date();
    if (date) {
      baseDate.setHours(9, 0, 0, 0); // Default to 9 AM if a specific day is clicked
    }
    
    setEditingMeeting({
      start_time: baseDate.toISOString(),
      end_time: new Date(baseDate.getTime() + 60 * 60 * 1000).toISOString(),
      attendees: sessionUser?.id ? [sessionUser.id] : [],
      external_attendees: [],
      meeting_type: "Online",
    });
    setFormOpen(true);
  };

  const openEditModal = (meeting) => {
    setEditingMeeting(meeting);
    setDetailsOpen(false);
    setFormOpen(true);
  };

  const applyAiInsight = () => {
    const nextTue = new Date();
    const diff = (2 - nextTue.getDay() + 7) % 7 || 7;
    nextTue.setDate(nextTue.getDate() + diff);
    nextTue.setHours(10, 0, 0, 0);
    setEditingMeeting({
      title: "LinkedIn Peak-Engagement Post",
      description: "Scheduled during the historical Tuesday 10:00 AM LinkedIn engagement window.",
      start_time: nextTue.toISOString(),
      end_time: new Date(nextTue.getTime() + 60 * 60 * 1000).toISOString(),
      attendees: sessionUser?.id ? [sessionUser.id] : [],
      external_attendees: [],
      meeting_type: "Online",
    });
    setFormOpen(true);
  };

  const calendarEvents = useMemo(() => {
    const mappedPosts = (scheduledPosts || [])
      .filter((p) => p?.scheduledAt)
      .map((p) => {
        const startMs = Date.parse(p.scheduledAt);
        return {
          id: `taskpost-${p.id}`,
          title: `${p.platform}: ${p.title || p.taskTitle || "Scheduled Post"}`,
          start_time: new Date(startMs).toISOString(),
          end_time: new Date(startMs + 30 * 60 * 1000).toISOString(),
          meeting_type: "Scheduled " + p.platform + " Post",
          isTaskPost: true,
          taskPost: p,
        };
      });
    return [...meetings, ...mappedPosts];
  }, [meetings, scheduledPosts]);

  const upcomingMeetings = useMemo(() => {
    const now = Date.now();
    return [...calendarEvents]
      .filter((m) => m?.start_time && Date.parse(m.start_time) >= now - 60 * 60 * 1000)
      .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time))
      .slice(0, 4);
  }, [calendarEvents]);

  const canManageMeeting = (meeting) => !!(sessionUser?.is_admin || meeting?.created_by === sessionUser?.id);

  const saveMeeting = async (payload) => {
    if (!String(payload?.description || "").trim()) {
      showToast("error", "Description is required.");
      return;
    }
    setSaving(true);
    try {
      const formatted = {
        ...payload,
        start_time: new Date(payload.start_time).toISOString(),
        end_time: new Date(payload.end_time).toISOString(),
      };
      const res = editingMeeting?.id
        ? await fetch(`/api/meetings/${editingMeeting.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(formatted),
          })
        : await fetch("/api/meetings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(formatted),
          });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to save meeting.");
      const savedMeeting = data?.meeting || null;
      
      // Track action
      if (editingMeeting?.id) {
        await trackCalendarAction("Updated Calendar Event", `Updated event: ${payload.title}`);
      } else {
        const eventDate = formatDateLabel(new Date(payload.start_time));
        await trackCalendarAction("Created Calendar Event", `Created event: ${payload.title} on ${eventDate}`);
      }
      
      setFormOpen(false);
      setEditingMeeting(null);
      setSelectedMeeting(null);
      setDetailsOpen(false);
      showToast("success", editingMeeting?.id ? "Meeting updated successfully." : "Meeting is scheduled");
      if (savedMeeting?.id) {
        setMeetings((prev) => {
          if (editingMeeting?.id) {
            return prev.map((item) => (item.id === savedMeeting.id ? savedMeeting : item));
          }
          return [...prev, savedMeeting].sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());
        });
      } else {
        await loadMeetings(activeDate, view);
      }
    } catch (e) {
      showToast("error", e?.message || "Failed to save meeting.");
    } finally {
      setSaving(false);
    }
  };

  const deleteMeeting = async (meeting) => {
    if (!meeting?.id) return;
    const confirmDelete = window.confirm(`Delete "${meeting.title}"?`);
    if (!confirmDelete) return;
    try {
      const res = await fetch(`/api/meetings/${meeting.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to delete meeting.");
      setDetailsOpen(false);
      setSelectedMeeting(null);
      showToast("success", "Meeting deleted successfully.");
      setMeetings((prev) => prev.filter((item) => item.id !== meeting.id));
    } catch (e) {
      showToast("error", e?.message || "Failed to delete meeting.");
    }
  };

  return (
    <main className="min-h-full space-y-2.5 bg-[#f3f3f3] p-2.5 sm:p-3">
      <CalendarHeader
        activeDate={activeDate}
        view={view}
        onViewChange={setView}
        onPrevious={() => setActiveDate((prev) => shiftDateByView(prev, view, -1))}
        onNext={() => setActiveDate((prev) => shiftDateByView(prev, view, 1))}
        onToday={() => setActiveDate(new Date())}
        onCreateMeeting={() => openCreateModal()}
        totalEvents={calendarEvents.length}
      />

      {toast ? (
        <div
          className={`fixed left-1/2 top-6 z-[120] -translate-x-1/2 rounded-lg px-4 py-2 text-xs font-semibold shadow-md ${
            toast?.type === "error"
              ? "border border-red-200 bg-red-50 text-red-700"
              : "border border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          {toast?.message}
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-lg border border-[#dddbda] bg-white p-4 text-xs text-[#706e6b] shadow-2xs">
          Loading calendar...
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-12">
          {/* LEFT: Compact Interactive Calendar Grid */}
          <div className="min-w-0 lg:col-span-9">
            <CalendarGrid
              view={view}
              activeDate={activeDate}
              meetings={calendarEvents}
              onMeetingClick={(meeting) => {
                if (meeting?.isTaskPost && !meeting.taskPost?.taskId) {
                  router.push("/platform-integration?provider=" + meeting.taskPost.platform.toLowerCase() + "#post-" + meeting.taskPost.id);
                  return;
                }
                if (meeting?.isTaskPost && meeting?.taskPost?.taskId) {
                  router.push(
                    `/tasks/${encodeURIComponent(meeting.taskPost.taskId)}?tab=post${
                      meeting.taskPost.id ? `&postId=${encodeURIComponent(meeting.taskPost.id)}` : ""
                    }`
                  );
                  return;
                }
                setSelectedMeeting(meeting);
                setDetailsOpen(true);
              }}
              onCreateMeeting={(date) => openCreateModal(date)}
            />
          </div>

          {/* RIGHT: Compact Salesforce Side Panel (3 Enhanced Cards) */}
          <aside className="space-y-2.5 lg:col-span-3">
            {/* 1. AI Insight Card */}
            <div className="rounded-lg border border-[#dddbda] border-l-4 border-l-[#0176d3] bg-white p-3 shadow-2xs">
              <div className="mb-1.5 flex items-center gap-2">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#eef4ff] text-[#0176d3]">
                  <Sparkles size={13} />
                </div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#032d60]">AI Insight</h3>
              </div>
              <p className="text-xs leading-relaxed text-[#181818]">
                Post engagement for <span className="font-bold text-[#0176d3]">LinkedIn</span> is historically highest on Tuesdays at 10:00 AM.
              </p>
              <button
                type="button"
                onClick={applyAiInsight}
                className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-[#0176d3] px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-[#014486]"
              >
                Apply Suggestion <ArrowRight size={11} />
              </button>
            </div>

            {/* 2. Campaign Mix Card */}
            <div className="rounded-lg border border-[#dddbda] bg-white p-3 shadow-2xs">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#eef4ff] text-[#0176d3]">
                    <BarChart3 size={13} />
                  </div>
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#032d60]">Campaign Mix</h3>
                </div>
                <span className="rounded-full bg-[#f3f3f3] px-2 py-0.5 text-[10px] font-semibold text-[#706e6b]">
                  Channels
                </span>
              </div>

              <div className="space-y-2">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] font-semibold">
                    <span className="text-[#181818]">Email</span>
                    <span className="text-[#0176d3]">65%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5e5e5]">
                    <div className="h-full rounded-full bg-[#0176d3]" style={{ width: "65%" }} />
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[11px] font-semibold">
                    <span className="text-[#181818]">Social Media</span>
                    <span className="text-[#032d60]">35%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5e5e5]">
                    <div className="h-full rounded-full bg-[#032d60]" style={{ width: "35%" }} />
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Upcoming Tasks / Schedule Card */}
            <div className="rounded-lg border border-[#dddbda] bg-white p-3 shadow-2xs">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#e6f4ea] text-[#2e844a]">
                    <CheckCircle2 size={13} />
                  </div>
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#032d60]">Upcoming</h3>
                </div>
                <span className="rounded-full bg-[#f3f3f3] px-2 py-0.5 text-[10px] font-semibold text-[#032d60]">
                  {upcomingMeetings.length || 2}
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                {upcomingMeetings.length > 0 ? (
                  upcomingMeetings.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item?.isTaskPost && !item.taskPost?.taskId) {
                          router.push("/platform-integration?provider=" + item.taskPost.platform.toLowerCase() + "#post-" + item.taskPost.id);
                          return;
                        }
                        if (item?.isTaskPost && item?.taskPost?.taskId) {
                          router.push(
                            `/tasks/${encodeURIComponent(item.taskPost.taskId)}?tab=post${
                              item.taskPost.id ? `&postId=${encodeURIComponent(item.taskPost.id)}` : ""
                            }`
                          );
                          return;
                        }
                        setSelectedMeeting(item);
                        setDetailsOpen(true);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-md border border-[#dddbda] bg-[#fafaf9] px-2.5 py-1.5 text-left transition hover:border-[#0176d3] hover:bg-[#eef4ff]/40"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-[#181818]">{item.title}</p>
                        <p className="flex items-center gap-1 text-[10px] font-medium text-[#706e6b]">
                          <Clock size={10} />
                          {new Date(item.start_time).toLocaleString("en-US", {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full border border-[#dddbda] bg-white px-1.5 py-0.5 text-[9px] font-semibold text-[#0176d3]">
                        {item.meeting_type || "Event"}
                      </span>
                    </button>
                  ))
                ) : (
                  <>
                    <div className="flex items-center justify-between rounded-md border border-[#dddbda] bg-[#fafaf9] px-2.5 py-1.5">
                      <div className="min-w-0">
                        <span className="block truncate text-xs font-semibold text-[#181818]">Finalize Ad Copy</span>
                        <span className="flex items-center gap-1 text-[10px] font-medium text-[#706e6b]">
                          <Clock size={10} /> Today, 2:00 PM
                        </span>
                      </div>
                      <div className="flex -space-x-1.5">
                        <div className="flex h-5 w-5 items-center justify-center rounded-full border border-white bg-[#eef4ff] text-[8px] font-bold text-[#0176d3]">
                          JD
                        </div>
                        <div className="flex h-5 w-5 items-center justify-center rounded-full border border-white bg-[#f3f3f3] text-[8px] font-bold text-[#032d60]">
                          AM
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-md border border-[#dddbda] bg-[#fafaf9] px-2.5 py-1.5">
                      <div className="min-w-0">
                        <span className="block truncate text-xs font-semibold text-[#181818]">Review Email Draft</span>
                        <span className="flex items-center gap-1 text-[10px] font-medium text-[#706e6b]">
                          <Clock size={10} /> Tomorrow, 10:00 AM
                        </span>
                      </div>
                      <div className="flex -space-x-1.5">
                        <div className="flex h-5 w-5 items-center justify-center rounded-full border border-white bg-[#e6f4ea] text-[8px] font-bold text-[#2e844a]">
                          SJ
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {formOpen ? (
        <MeetingFormModal
          key={editingMeeting?.id || editingMeeting?.start_time || "new-meeting"}
          isOpen={formOpen}
          onClose={() => {
            setFormOpen(false);
            setEditingMeeting(null);
          }}
          onSubmit={saveMeeting}
          users={users}
          initialData={editingMeeting}
          submitting={saving}
        />
      ) : null}

      <MeetingDetailsModal
        isOpen={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        meeting={selectedMeeting}
        userMap={userMap}
        canManage={canManageMeeting(selectedMeeting)}
        onEdit={() => openEditModal(selectedMeeting)}
        onDelete={() => deleteMeeting(selectedMeeting)}
      />
    </main>
  );
}
