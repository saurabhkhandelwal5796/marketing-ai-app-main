"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { loadWorkspace } from "../../lib/workspaceClient";
import {
  BarChart,
  Bar,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  BarChart3,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileText,
  Flag,
  LayoutDashboard,
  Mail,
  Megaphone,
  ScrollText,
  ShieldCheck,
  Users,
  UsersRound,
  XCircle,
} from "lucide-react";
import CampaignTable from "./CampaignTable";
import DashboardCharts from "./DashboardCharts";
import { formatDateOnlyIST, formatDateTimeIST } from "../../lib/objectUtils";

function StatCard({ title, value, subText, tone = "blue", icon: Icon, loading }) {
  const toneColor =
    tone === "green"
      ? "text-[#2e844a]"
      : tone === "amber"
      ? "text-[#dd7a01]"
      : tone === "red"
      ? "text-[#ba0517]"
      : "text-[#181818]";

  return (
    <div className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
      {loading ? (
        <div className="animate-pulse space-y-1.5">
          <div className="h-3 w-20 rounded bg-slate-100" />
          <div className="h-5 w-12 rounded bg-slate-100" />
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">
              {title}
            </span>
            {Icon ? (
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#eef4ff] text-[#0176d3]">
                <Icon size={12} />
              </span>
            ) : null}
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className={`truncate text-base font-bold ${toneColor}`}>{value}</span>
            {subText ? <span className="text-[10px] text-[#706e6b]">{subText}</span> : null}
          </div>
        </>
      )}
    </div>
  );
}

function ChartCard({ title, subtitle, children, emptyText, hasData = true }) {
  return (
    <div className="rounded-lg border border-[#dddbda] bg-white p-3 shadow-2xs">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">{title}</h3>
        {subtitle ? <span className="text-[11px] text-[#706e6b]">{subtitle}</span> : null}
      </div>
      <div className="h-[210px] min-w-0 w-full">
        {hasData ? (
          children
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-[#706e6b]">
            {emptyText || "No data available"}
          </div>
        )}
      </div>
    </div>
  );
}

export function DashboardObjectNav({ activeTab, onChange, isAdmin, isManager = false }) {
  const tabs = useMemo(
    () => [
      { id: "overview", label: "Overview", icon: LayoutDashboard },
      { id: "campaigns", label: "Campaign", icon: Megaphone },
      { id: "milestones", label: "Milestones", icon: Flag },
      { id: "tasks", label: "Task", icon: ClipboardList },
      { id: "social-media-post", label: "Social Media Post", icon: CalendarCheck },
      ...(isManager ? [{ id: "post-approvals", label: "Post for Approval", icon: ShieldCheck }] : []),
      { id: "target-audience", label: "Target Audience", icon: Users },
      { id: "email-templates", label: "Email Templates", icon: Mail },
      ...(isAdmin ? [{ id: "users", label: "Users", icon: UsersRound }] : []),
      { id: "audit-trail", label: "Audit Trail", icon: ScrollText },
    ],
    [isAdmin, isManager]
  );

  return (
    <nav
      aria-label="Dashboard object reports"
      className="flex h-10 items-center gap-0.5 overflow-x-auto rounded-lg border border-[#dddbda] bg-white px-2 shadow-2xs custom-sidebar-scroll"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`no-hover-lift relative flex h-full shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-xs transition ${
              active
                ? "bg-[#eef4ff] font-semibold text-[#0176d3]"
                : "font-medium text-[#444444] hover:bg-[#f3f3f3] hover:text-[#0176d3]"
            }`}
          >
            <Icon size={13} className={active ? "text-[#0176d3]" : "text-[#706e6b]"} />
            <span>{tab.label}</span>
            {active ? (
              <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#0176d3]" aria-hidden="true" />
            ) : null}
          </button>
        );
      })}
    </nav>
  );
}

export default function ObjectReportsPanel({
  activeTab,
  campaigns = [],
  milestones = [],
  tasks = [],
  rows = [],
  metrics = {},
  loading = false,
  isAdmin = false,
  isManager = false,
  refreshNonce = 0,
}) {
  const [mounted, setMounted] = useState(false);
  const [taHistory, setTaHistory] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [templatesLoaded, setTemplatesLoaded] = useState(false);
  const [usersList, setUsersList] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersLoaded, setUsersLoaded] = useState(false);
  const [auditSummary, setAuditSummary] = useState(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditLoaded, setAuditLoaded] = useState(false);
  const [socialYears, setSocialYears] = useState([]);
  const [socialMonths, setSocialMonths] = useState([]);
  const [socialTodayIST, setSocialTodayIST] = useState("");
  const [socialLoading, setSocialLoading] = useState(false);
  const [socialLoaded, setSocialLoaded] = useState(false);
  const [approvalsList, setApprovalsList] = useState([]);
  const [approvalsLoading, setApprovalsLoading] = useState(false);
  const [approvalsLoaded, setApprovalsLoaded] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (activeTab !== "target-audience") return;
    let live = true;
    loadWorkspace("audience").then(({ payload }) => {
      if (live) setTaHistory(payload.target_audience_history || []);
    }).catch(() => { if (live) setTaHistory([]); });
    return () => { live = false; };
  }, [activeTab, refreshNonce]);

  useEffect(() => {
    if (refreshNonce > 0) {
      setTemplatesLoaded(false);
      setUsersLoaded(false);
      setAuditLoaded(false);
      setSocialLoaded(false);
      setApprovalsLoaded(false);
    }
  }, [refreshNonce]);

  useEffect(() => {
    if (activeTab !== "email-templates" || templatesLoaded) return;
    let cancelled = false;
    setTemplatesLoading(true);
    fetch("/api/email-templates?pageSize=50")
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && Array.isArray(d?.templates)) setTemplates(d.templates);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          setTemplatesLoading(false);
          setTemplatesLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, templatesLoaded]);

  useEffect(() => {
    if (activeTab !== "users" || !isAdmin || usersLoaded) return;
    let cancelled = false;
    setUsersLoading(true);
    fetch("/api/users?pageSize=50")
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && Array.isArray(d?.users)) setUsersList(d.users);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          setUsersLoading(false);
          setUsersLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, isAdmin, usersLoaded]);

  useEffect(() => {
    if (activeTab !== "audit-trail" || auditLoaded) return;
    let cancelled = false;
    setAuditLoading(true);
    const todayStr = new Date().toISOString().slice(0, 10);
    fetch(`/api/audit?summary=1&date=${todayStr}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && d && !d.error) setAuditSummary(d);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          setAuditLoading(false);
          setAuditLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, auditLoaded]);

  useEffect(() => {
    if (activeTab !== "social-media-post" || socialLoaded) return;
    let cancelled = false;
    setSocialLoading(true);
    const fallbackYear = new Date().getFullYear();
    fetch("/api/post-schedule", { cache: "no-store" })
      .then((r) => r.json())
      .then(async (yData) => {
        if (cancelled) return;
        const yearsList = Array.isArray(yData?.years) ? yData.years : [];
        setSocialYears(yearsList);
        const today = String(yData?.todayIST || "");
        setSocialTodayIST(today);
        const targetYear = Number(today.slice(0, 4)) || yearsList[0]?.year || fallbackYear;
        const mRes = await fetch(`/api/post-schedule?year=${encodeURIComponent(targetYear)}`, { cache: "no-store" });
        const mData = await mRes.json().catch(() => ({}));
        if (!cancelled && Array.isArray(mData?.months)) {
          setSocialMonths(mData.months);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          setSocialLoading(false);
          setSocialLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, socialLoaded]);

  useEffect(() => {
    if (activeTab !== "post-approvals" || !isManager || approvalsLoaded) return;
    let cancelled = false;
    setApprovalsLoading(true);
    fetch("/api/post-approvals", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && Array.isArray(d?.posts)) {
          setApprovalsList(d.posts);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          setApprovalsLoading(false);
          setApprovalsLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, isManager, approvalsLoaded]);

  const campaignStats = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let closed = 0;
    campaigns.forEach((c) => {
      const s = String(c.status || "Open").toLowerCase();
      if (s === "closed") closed++;
      else if (s === "in progress") inProgress++;
      else open++;
    });
    const statusData = [
      { name: "Open", count: open, color: "#0176d3" },
      { name: "In progress", count: inProgress, color: "#dd7a01" },
      { name: "Closed", count: closed, color: "#2e844a" },
    ];
    return { total: campaigns.length, open, inProgress, closed, statusData };
  }, [campaigns]);

  const milestoneStats = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    let notStarted = 0;
    let overdue = 0;
    let progressSum = 0;
    milestones.forEach((m) => {
      progressSum += Number(m.progress || 0);
      if (m.status === "Completed") completed++;
      else if (m.status === "In Progress") inProgress++;
      else if (m.status === "Overdue") overdue++;
      else notStarted++;
    });
    const avgProgress = milestones.length ? Math.round(progressSum / milestones.length) : 0;
    const statusChart = [
      { name: "Completed", count: completed, color: "#2e844a" },
      { name: "In Progress", count: inProgress, color: "#0176d3" },
      { name: "Not Started", count: notStarted, color: "#706e6b" },
      { name: "Overdue", count: overdue, color: "#ba0517" },
    ];
    return {
      total: milestones.length,
      completed,
      inProgress,
      notStarted,
      overdue,
      avgProgress,
      statusChart,
      pieChart: statusChart.filter((x) => x.count > 0),
    };
  }, [milestones]);

  const taskStats = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    let todo = 0;
    let inProgress = 0;
    let done = 0;
    let overdue = 0;
    const priorities = { Low: 0, Medium: 0, High: 0, Urgent: 0 };
    tasks.forEach((t) => {
      const s = String(t.status || "To Do");
      if (s === "Done" || s === "Completed") done++;
      else if (s === "In Progress") inProgress++;
      else todo++;

      const p = priorities[t.priority] !== undefined ? t.priority : "Medium";
      priorities[p]++;

      if (t.due_date && s !== "Done" && s !== "Completed") {
        const d = new Date(`${t.due_date}T00:00:00`);
        if (!Number.isNaN(d.getTime()) && d < now) overdue++;
      }
    });
    const statusChart = [
      { name: "To Do", count: todo, color: "#706e6b" },
      { name: "In Progress", count: inProgress, color: "#0176d3" },
      { name: "Done", count: done, color: "#2e844a" },
    ];
    const priorityChart = [
      { name: "Low", value: priorities.Low, color: "#706e6b" },
      { name: "Medium", value: priorities.Medium, color: "#0176d3" },
      { name: "High", value: priorities.High, color: "#dd7a01" },
      { name: "Urgent", value: priorities.Urgent, color: "#ba0517" },
    ].filter((x) => x.value > 0);
    return {
      total: tasks.length,
      todo,
      inProgress,
      done,
      overdue,
      highUrgent: priorities.High + priorities.Urgent,
      statusChart,
      priorityChart,
    };
  }, [tasks]);

  const taStats = useMemo(() => {
    const totalSessions = taHistory.length;
    const totalCompanies = taHistory.reduce((acc, s) => acc + (s.results?.companies?.length || 0), 0);
    const totalEmployees = taHistory.reduce((acc, s) => acc + (s.results?.employees?.length || 0), 0);
    const totalExports = taHistory.reduce((acc, s) => acc + (s.exportCount || 0), 0);
    const totalFavorites = taHistory.filter((s) => s.favorite).length;
    const sessionBars = taHistory.slice(0, 8).map((s) => ({
      name: String(s.sessionName || "Session").slice(0, 14),
      Companies: s.results?.companies?.length || 0,
      Employees: s.results?.employees?.length || 0,
    }));
    const exportPie = [
      { name: "Exported", value: taHistory.filter((s) => (s.exportCount || 0) > 0).length, color: "#2e844a" },
      { name: "Not Exported", value: taHistory.filter((s) => !(s.exportCount || 0)).length, color: "#0176d3" },
    ].filter((x) => x.value > 0);
    return {
      totalSessions,
      totalCompanies,
      totalEmployees,
      totalExports,
      totalFavorites,
      sessionBars,
      exportPie,
    };
  }, [taHistory]);

  const templateStats = useMemo(() => {
    const withAtt = templates.filter((t) => Array.isArray(t.case_studies) && t.case_studies.length > 0).length;
    const active = templates.length - withAtt;
    const chart = [
      { name: "Active (Text)", value: active, color: "#2e844a" },
      { name: "With Attachments", value: withAtt, color: "#0176d3" },
    ].filter((x) => x.value > 0);
    return { total: templates.length, withAtt, active, chart };
  }, [templates]);

  const userStats = useMemo(() => {
    const admins = usersList.filter((u) => u.is_admin).length;
    const regular = usersList.length - admins;
    const active = usersList.filter((u) => (u.status || "Active") === "Active").length;
    const inactive = usersList.length - active;
    return {
      total: usersList.length,
      admins,
      regular,
      active,
      inactive,
      rolePie: [
        { name: "Admin", value: admins, color: "#0176d3" },
        { name: "User", value: regular, color: "#2e844a" },
      ].filter((x) => x.value > 0),
      statusBar: [
        { name: "Active", count: active, color: "#2e844a" },
        { name: "Other", count: inactive, color: "#dd7a01" },
      ],
    };
  }, [usersList]);

  if (activeTab === "campaigns") {
    return (
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          <StatCard loading={loading} title="Total Campaigns" value={campaignStats.total} icon={Megaphone} />
          <StatCard loading={loading} title="Open" value={campaignStats.open} icon={Megaphone} />
          <StatCard loading={loading} title="In Progress" value={campaignStats.inProgress} tone="amber" icon={Flag} />
          <StatCard loading={loading} title="Closed" value={campaignStats.closed} tone="green" icon={CheckCircle2} />
          <StatCard loading={loading} title="Email Open Rate" value={`${metrics.emailOpenRate || "0.0"}%`} icon={Mail} />
          <StatCard loading={loading} title="Email Click Rate" value={`${metrics.emailClickRate || "0.0"}%`} icon={BarChart3} />
        </div>

        <ChartCard
          title="Campaigns by Status"
          subtitle="Distribution across open, in progress, and closed"
          hasData={mounted && campaignStats.total > 0}
        >
          <ResponsiveContainer width="100%" height={210} minWidth={0}>
            <BarChart data={campaignStats.statusData} barSize={44} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.1)", fontSize: "12px" }} />
              <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                {campaignStats.statusData.map((entry, idx) => (
                  <Cell key={idx} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <DashboardCharts rows={rows} campaigns={campaigns} loading={loading} />
        <CampaignTable rows={rows} campaigns={campaigns} loading={loading} />
      </div>
    );
  }

  if (activeTab === "milestones") {
    return (
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          <StatCard loading={loading} title="Total Milestones" value={milestoneStats.total} icon={Flag} />
          <StatCard loading={loading} title="Completed" value={milestoneStats.completed} tone="green" icon={CheckCircle2} />
          <StatCard loading={loading} title="In Progress" value={milestoneStats.inProgress} icon={Flag} />
          <StatCard loading={loading} title="Not Started" value={milestoneStats.notStarted} icon={Flag} />
          <StatCard loading={loading} title="Overdue" value={milestoneStats.overdue} tone="red" icon={Flag} />
          <StatCard loading={loading} title="Avg Progress" value={`${milestoneStats.avgProgress}%`} tone="green" icon={BarChart3} />
        </div>

        <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ChartCard title="Milestones by Status" subtitle="Total count per status" hasData={mounted && milestoneStats.total > 0}>
              <ResponsiveContainer width="100%" height={210} minWidth={0}>
                <BarChart data={milestoneStats.statusChart} barSize={40} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.1)", fontSize: "12px" }} />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {milestoneStats.statusChart.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
          <div className="lg:col-span-5">
            <ChartCard title="Status Share" subtitle="Completion mix" hasData={mounted && milestoneStats.pieChart.length > 0}>
              <ResponsiveContainer width="100%" height={210} minWidth={0}>
                <PieChart>
                  <Pie data={milestoneStats.pieChart} dataKey="count" nameKey="name" cx="50%" cy="50%" innerRadius={52} outerRadius={80} paddingAngle={4} stroke="none">
                    {milestoneStats.pieChart.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.1)", fontSize: "12px" }} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: "12px" }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#fafaf9] px-3 py-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">Recent Milestones Report</h3>
            <Link href="/milestones" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0176d3] hover:underline">
              Open Milestones <ArrowRight size={12} />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="salesforce-table">
              <thead>
                <tr>
                  <th>Milestone No.</th>
                  <th>Title</th>
                  <th>Status</th>
                  <th>Progress</th>
                  <th>Due Date</th>
                </tr>
              </thead>
              <tbody>
                {milestones.slice(0, 8).map((m) => (
                  <tr key={m.id}>
                    <td>
                      <Link href={m.campaign_id ? `/milestones/${m.campaign_id}/${m.id}` : "/milestones"} className="rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline">
                        {m.auto_number || "MS-001"}
                      </Link>
                    </td>
                    <td className="font-semibold text-[#181818]">{m.title || "-"}</td>
                    <td>{m.status || "Not Started"}</td>
                    <td className="font-semibold text-[#0176d3]">{m.progress || 0}%</td>
                    <td>{formatDateOnlyIST(m.end_date || m.created_at)}</td>
                  </tr>
                ))}
                {milestones.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs text-[#706e6b]">No milestones found.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === "tasks") {
    return (
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          <StatCard loading={loading} title="Total Tasks" value={taskStats.total} icon={ClipboardList} />
          <StatCard loading={loading} title="To Do" value={taskStats.todo} icon={ClipboardList} />
          <StatCard loading={loading} title="In Progress" value={taskStats.inProgress} icon={ClipboardList} />
          <StatCard loading={loading} title="Done" value={taskStats.done} tone="green" icon={CheckCircle2} />
          <StatCard loading={loading} title="Overdue" value={taskStats.overdue} tone="red" icon={ClipboardList} />
          <StatCard loading={loading} title="High / Urgent" value={taskStats.highUrgent} tone="amber" icon={Flag} />
        </div>

        <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ChartCard title="Tasks by Status" subtitle="Workflow breakdown" hasData={mounted && taskStats.total > 0}>
              <ResponsiveContainer width="100%" height={210} minWidth={0}>
                <BarChart data={taskStats.statusChart} barSize={44} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.1)", fontSize: "12px" }} />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {taskStats.statusChart.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
          <div className="lg:col-span-5">
            <ChartCard title="Tasks by Priority" subtitle="Urgency split" hasData={mounted && taskStats.priorityChart.length > 0}>
              <ResponsiveContainer width="100%" height={210} minWidth={0}>
                <PieChart>
                  <Pie data={taskStats.priorityChart} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={52} outerRadius={80} paddingAngle={4} stroke="none">
                    {taskStats.priorityChart.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.1)", fontSize: "12px" }} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: "12px" }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#fafaf9] px-3 py-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">Recent Tasks Report</h3>
            <Link href="/my-tasks" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0176d3] hover:underline">
              Open Tasks <ArrowRight size={12} />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="salesforce-table">
              <thead>
                <tr>
                  <th>Task No.</th>
                  <th>Task Title</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Due Date</th>
                </tr>
              </thead>
              <tbody>
                {tasks.slice(0, 8).map((t) => (
                  <tr key={t.id}>
                    <td>
                      <Link href={`/tasks/${encodeURIComponent(t.id)}`} className="rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline">
                        {t.auto_number || "TSK-001"}
                      </Link>
                    </td>
                    <td className="font-semibold text-[#181818]">{t.title || "-"}</td>
                    <td>{t.status || "To Do"}</td>
                    <td>{t.priority || "Medium"}</td>
                    <td>{formatDateOnlyIST(t.due_date)}</td>
                  </tr>
                ))}
                {tasks.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs text-[#706e6b]">No tasks found.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === "target-audience") {
    return (
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <StatCard title="Total Sessions" value={taStats.totalSessions} icon={Users} />
          <StatCard title="Companies Generated" value={taStats.totalCompanies} icon={BarChart3} />
          <StatCard title="Employees Generated" value={taStats.totalEmployees} icon={Users} />
          <StatCard title="CSV Exports" value={taStats.totalExports} tone="green" icon={CheckCircle2} />
          <StatCard title="Favorites" value={taStats.totalFavorites} tone="amber" icon={Flag} />
        </div>

        <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ChartCard title="Companies & Employees per Session" subtitle="Latest sessions" hasData={mounted && taStats.sessionBars.length > 0}>
              <ResponsiveContainer width="100%" height={210} minWidth={0}>
                <BarChart data={taStats.sessionBars} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.1)", fontSize: "12px" }} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="Companies" fill="#0176d3" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Employees" fill="#2e844a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
          <div className="lg:col-span-5">
            <ChartCard title="Session Export Status" subtitle="Exported vs pending" hasData={mounted && taStats.exportPie.length > 0}>
              <ResponsiveContainer width="100%" height={210} minWidth={0}>
                <PieChart>
                  <Pie data={taStats.exportPie} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={52} outerRadius={80} paddingAngle={4} stroke="none">
                    {taStats.exportPie.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.1)", fontSize: "12px" }} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: "12px" }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#fafaf9] px-3 py-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">Recent Target Audience Sessions</h3>
            <Link href="/target-audience" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0176d3] hover:underline">
              Open Target Audience <ArrowRight size={12} />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="salesforce-table">
              <thead>
                <tr>
                  <th>Session Name</th>
                  <th>Companies</th>
                  <th>Employees</th>
                  <th>Exports</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {taHistory.slice(0, 8).map((s) => (
                  <tr key={s.id}>
                    <td>
                      <Link href={`/target-audience?session=${encodeURIComponent(s.id)}`} className="font-semibold text-[#0176d3] hover:underline">
                        {s.sessionName || "Untitled Session"}
                      </Link>
                    </td>
                    <td>{s.results?.companies?.length || 0}</td>
                    <td>{s.results?.employees?.length || 0}</td>
                    <td>{s.exportCount || 0}</td>
                    <td>{formatDateTimeIST(s.createdAt)}</td>
                  </tr>
                ))}
                {taHistory.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs text-[#706e6b]">No target audience sessions found.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === "email-templates") {
    return (
      <div className="space-y-2.5">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <StatCard loading={templatesLoading} title="Total Templates" value={templateStats.total} icon={Mail} />
          <StatCard loading={templatesLoading} title="Active (Text)" value={templateStats.active} tone="green" icon={CheckCircle2} />
          <StatCard loading={templatesLoading} title="With Attachments" value={templateStats.withAtt} icon={Mail} />
        </div>

        <ChartCard title="Email Template Breakdown" subtitle="Active vs With Attachments" hasData={mounted && templateStats.chart.length > 0}>
          <ResponsiveContainer width="100%" height={210} minWidth={0}>
            <PieChart>
              <Pie data={templateStats.chart} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={52} outerRadius={80} paddingAngle={4} stroke="none">
                {templateStats.chart.map((entry, idx) => (
                  <Cell key={idx} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.1)", fontSize: "12px" }} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: "12px" }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <div className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#fafaf9] px-3 py-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">Recent Email Templates</h3>
            <Link href="/email-templates" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0176d3] hover:underline">
              Open Email Templates <ArrowRight size={12} />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="salesforce-table">
              <thead>
                <tr>
                  <th>Template No.</th>
                  <th>Template Name</th>
                  <th>Status</th>
                  <th>Created Date</th>
                </tr>
              </thead>
              <tbody>
                {templates.slice(0, 8).map((et) => (
                  <tr key={et.id}>
                    <td>
                      <Link href={`/email-templates/${et.id}`} className="rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline">
                        {et.auto_number || "ET-001"}
                      </Link>
                    </td>
                    <td className="font-semibold text-[#181818]">{et.name || "-"}</td>
                    <td>{et.status || "Active"}</td>
                    <td>{formatDateTimeIST(et.created_at)}</td>
                  </tr>
                ))}
                {!templatesLoading && templates.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-xs text-[#706e6b]">No email templates found.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === "users" && isAdmin) {
    return (
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <StatCard loading={usersLoading} title="Total Users" value={userStats.total} icon={UsersRound} />
          <StatCard loading={usersLoading} title="Active Users" value={userStats.active} tone="green" icon={CheckCircle2} />
          <StatCard loading={usersLoading} title="Admins" value={userStats.admins} icon={Users} />
          <StatCard loading={usersLoading} title="Standard Users" value={userStats.regular} icon={Users} />
        </div>

        <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <ChartCard title="Users by Role" subtitle="Admins vs Users" hasData={mounted && userStats.rolePie.length > 0}>
              <ResponsiveContainer width="100%" height={210} minWidth={0}>
                <PieChart>
                  <Pie data={userStats.rolePie} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={52} outerRadius={80} paddingAngle={4} stroke="none">
                    {userStats.rolePie.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.1)", fontSize: "12px" }} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: "12px" }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
          <div className="lg:col-span-6">
            <ChartCard title="Users by Status" subtitle="Account state" hasData={mounted && userStats.total > 0}>
              <ResponsiveContainer width="100%" height={210} minWidth={0}>
                <BarChart data={userStats.statusBar} barSize={48} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.1)", fontSize: "12px" }} />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {userStats.statusBar.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === "audit-trail") {
    const cards = auditSummary?.stats;
    const pageAnalytics = auditSummary?.pageAnalytics || [];
    const userSummaries = auditSummary?.userSummaries || [];
    const pageRows = pageAnalytics.slice(0, 8).map((r) => ({
      name: r.pageName?.length > 16 ? `${r.pageName.slice(0, 14)}…` : r.pageName,
      full: r.pageName,
      visits: r.totalVisits,
    }));
    const fmtMs = (ms) => {
      if (ms == null || !Number.isFinite(ms) || ms <= 0) return "—";
      const s = Math.round(ms / 1000);
      if (s < 60) return `${s}s`;
      const m = Math.floor(s / 60);
      const r = s % 60;
      if (m < 60) return r ? `${m}m ${r}s` : `${m}m`;
      const h = Math.floor(m / 60);
      const rem = m % 60;
      return rem ? `${h}h ${rem}m` : `${h}h`;
    };
    return (
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
          <StatCard loading={auditLoading} title="Sessions Today" value={cards?.totalSessionsToday ?? 0} icon={ScrollText} />
          <StatCard loading={auditLoading} title="Most Active User" value={cards?.mostActiveUser?.name || "—"} subText={cards?.mostActiveUser?.role || undefined} icon={Users} />
          <StatCard loading={auditLoading} title="Most Visited Page" value={cards?.mostVisitedPage || "—"} subText={cards?.mostVisitedCount != null ? `${cards.mostVisitedCount} visits` : undefined} icon={BarChart3} />
          <StatCard loading={auditLoading} title="Actions Today" value={cards?.totalActionsToday ?? 0} tone="blue" icon={CheckCircle2} />
        </div>

        <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ChartCard title="Page Visits Today" subtitle="Top visited pages" hasData={mounted && pageRows.length > 0}>
              <ResponsiveContainer width="100%" height={210} minWidth={0}>
                <BarChart data={pageRows} barSize={36} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.full || ""}
                    contentStyle={{ borderRadius: "8px", border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.1)", fontSize: "12px" }}
                  />
                  <Bar dataKey="visits" fill="#0176d3" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <div className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs lg:col-span-5">
            <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#fafaf9] px-3 py-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">Page Analytics Breakdown</h3>
              <span className="text-[11px] text-[#706e6b]">{pageAnalytics.length} pages</span>
            </div>
            <div className="max-h-[224px] overflow-auto">
              <table className="salesforce-table">
                <thead>
                  <tr>
                    <th>Page</th>
                    <th>Visits</th>
                    <th>Avg Time</th>
                    <th>Top User</th>
                  </tr>
                </thead>
                <tbody>
                  {pageAnalytics.slice(0, 10).map((r) => (
                    <tr key={r.pageName}>
                      <td className="font-semibold text-[#181818]">{r.pageName}</td>
                      <td>{r.totalVisits}</td>
                      <td>{fmtMs(r.avgTimeSpentMs)}</td>
                      <td className="text-[#444444]">{r.topUser?.name || "—"}</td>
                    </tr>
                  ))}
                  {!auditLoading && pageAnalytics.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-xs text-[#706e6b]">
                        No page analytics for today.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#fafaf9] px-3 py-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">User Activity Summary</h3>
            <Link href="/audit-trail" className="inline-flex items-center gap-1 text-xs font-semibold text-[#0176d3] hover:underline">
              Open Audit Trail List <ArrowRight size={12} />
            </Link>
          </div>
          {auditLoading ? (
            <div className="p-3 text-xs text-[#706e6b]">Loading user summary...</div>
          ) : userSummaries.length === 0 ? (
            <div className="p-4 text-center text-xs text-[#706e6b]">No user activity recorded for today.</div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 p-3 md:grid-cols-2 xl:grid-cols-3">
              {userSummaries.slice(0, 9).map((row) => (
                <div key={row.user?.id} className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/audit-trail?userId=${encodeURIComponent(row.user?.id || "")}`}
                      className="truncate text-xs font-bold text-[#0176d3] hover:underline"
                    >
                      {row.user?.name || "User"}
                    </Link>
                    <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 text-[10px] font-semibold text-[#0176d3]">
                      {row.user?.role || "User"}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 border-t border-[#dddbda]/60 pt-1.5 text-[11px]">
                    <div>
                      <span className="block text-[9px] font-bold uppercase text-[#706e6b]">Time</span>
                      <span className="font-semibold text-[#181818]">{fmtMs(row.timeSpentMsToday)}</span>
                    </div>
                    <div>
                      <span className="block text-[9px] font-bold uppercase text-[#706e6b]">Top Page</span>
                      <span className="block truncate font-semibold text-[#0176d3]" title={row.mostUsedPage}>{row.mostUsedPage || "—"}</span>
                    </div>
                    <div>
                      <span className="block text-[9px] font-bold uppercase text-[#706e6b]">Actions</span>
                      <span className="font-semibold text-[#181818]">{row.actionsToday ?? 0}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeTab === "social-media-post") {
    const totals = socialYears.reduce(
      (acc, y) => ({
        published: acc.published + (y.publishedCount || 0),
        scheduled: acc.scheduled + (y.scheduledCount || 0),
        drafts: acc.drafts + (y.draftCount || 0),
        tasks: acc.tasks + (y.tasksCount || 0),
        covered: acc.covered + (y.coveredDays || 0),
      }),
      { published: 0, scheduled: 0, drafts: 0, tasks: 0, covered: 0 }
    );
    const activeYear = Number(socialTodayIST.slice(0, 4)) || socialYears[0]?.year || new Date().getFullYear();

    const monthlyChartData = socialMonths.map((m) => ({
      name: m.shortName || m.name?.slice(0, 3) || m.monthPadded,
      Published: m.publishedCount || 0,
      Scheduled: m.scheduledCount || 0,
      Tasks: m.tasksCount || 0,
      MissingPast: m.missingPastDays || 0,
    }));

    const pipelinePieData = [
      { name: "Published Posts", value: totals.published, color: "#2e844a" },
      { name: "Scheduled Posts", value: totals.scheduled, color: "#6b4fbb" },
      { name: "Draft Posts", value: totals.drafts, color: "#0176d3" },
    ].filter((item) => item.value > 0);

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <StatCard
            title="Published Posts"
            value={totals.published}
            tone="green"
            icon={CheckCircle2}
            loading={socialLoading}
            subText="Published on social media"
          />
          <StatCard
            title="Scheduled Posts"
            value={totals.scheduled}
            tone="blue"
            icon={Clock3}
            loading={socialLoading}
            subText={`${totals.drafts} drafts`}
          />
          <StatCard
            title="Linked Content Tasks"
            value={totals.tasks}
            icon={ClipboardList}
            loading={socialLoading}
            subText="Tasks & milestone tasks"
          />
          <StatCard
            title="Total Days Covered"
            value={totals.covered}
            tone="green"
            icon={CalendarCheck}
            loading={socialLoading}
            subText={`${socialYears.length} tracked years`}
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ChartCard
              title={`${activeYear} Monthly Social Media Posts & Tasks`}
              subtitle="Published vs Scheduled vs Tasks"
              hasData={mounted && monthlyChartData.length > 0}
              emptyText="No monthly social media post activity recorded yet."
            >
              <ResponsiveContainer width="100%" height={210} minWidth={0}>
                <BarChart data={monthlyChartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "8px",
                      border: "none",
                      boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="Published" fill="#2e844a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Scheduled" fill="#6b4fbb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Tasks" fill="#0176d3" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <div className="lg:col-span-5">
            <ChartCard
              title="Post Status Breakdown"
              subtitle={`${totals.published + totals.scheduled + totals.drafts} total posts`}
              hasData={mounted && pipelinePieData.length > 0}
              emptyText="No published, scheduled, or draft posts yet."
            >
              <ResponsiveContainer width="100%" height={210} minWidth={0}>
                <PieChart>
                  <Pie
                    data={pipelinePieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={72}
                    paddingAngle={3}
                  >
                    {pipelinePieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: "8px",
                      border: "none",
                      boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#fafaf9] px-3 py-2">
            <div className="flex items-center gap-1.5">
              <FileText size={13} className="text-[#0176d3]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">
                {activeYear} Monthly Coverage & Gap Report
              </h3>
            </div>
            <Link
              href="/post-schedule"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0176d3] hover:underline"
            >
              Open Social Media Post <ArrowRight size={12} />
            </Link>
          </div>
          <div className="max-h-[260px] overflow-auto">
            <table className="salesforce-table">
              <thead>
                <tr>
                  <th>Month No.</th>
                  <th>Month</th>
                  <th>Published</th>
                  <th>Scheduled</th>
                  <th>Tasks</th>
                  <th>No Post (Past)</th>
                  <th>Unscheduled (Future)</th>
                  <th>Covered Days</th>
                </tr>
              </thead>
              <tbody>
                {socialLoading ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-xs text-[#706e6b]">
                      Loading social media post report...
                    </td>
                  </tr>
                ) : socialMonths.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-xs text-[#706e6b]">
                      No monthly coverage data found.
                    </td>
                  </tr>
                ) : (
                  socialMonths.map((m) => (
                    <tr key={m.autoNumber}>
                      <td>
                        <Link
                          href={`/post-schedule/${m.year}/${m.monthPadded}`}
                          className="rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                        >
                          {m.autoNumber}
                        </Link>
                      </td>
                      <td>
                        <Link
                          href={`/post-schedule/${m.year}/${m.monthPadded}`}
                          className="font-semibold text-[#0176d3] hover:underline"
                        >
                          {m.name}
                        </Link>
                      </td>
                      <td className="font-semibold text-[#2e844a]">{m.publishedCount}</td>
                      <td className="font-semibold text-[#5c2d91]">{m.scheduledCount}</td>
                      <td className="font-semibold text-[#032d60]">{m.tasksCount}</td>
                      <td className="text-[#9a5514]">{m.missingPastDays}d</td>
                      <td className="text-[#0176d3]">{m.unscheduledFutureDays}d</td>
                      <td>
                        {m.coveredDays}/{m.totalDays}d ({m.coveragePct}%)
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === "post-approvals" && isManager) {
    let pendingCount = 0;
    let scheduledCount = 0;
    let publishedCount = 0;
    let rejectedCount = 0;
    let failedCount = 0;
    let publishNowReq = 0;
    let scheduleReq = 0;

    approvalsList.forEach((p) => {
      if (p.status === "Pending Approval") pendingCount++;
      else if (p.status === "Scheduled") scheduledCount++;
      else if (p.status === "Published") publishedCount++;
      else if (p.status === "Rejected") rejectedCount++;
      else if (p.status === "Failed") failedCount++;

      if (p.requestedAction === "schedule") scheduleReq++;
      else publishNowReq++;
    });

    const statusBarData = [
      { name: "Pending", count: pendingCount, color: "#dd7a01" },
      { name: "Scheduled", count: scheduledCount, color: "#6b4fbb" },
      { name: "Published", count: publishedCount, color: "#2e844a" },
      { name: "Rejected", count: rejectedCount, color: "#ba0517" },
      { name: "Failed", count: failedCount, color: "#64748b" },
    ];

    const requestMixData = [
      { name: "Publish Now", value: publishNowReq, color: "#0176d3" },
      { name: "Scheduled", value: scheduleReq, color: "#6b4fbb" },
    ].filter((d) => d.value > 0);

    const statusBadgeClass = (s) => {
      if (s === "Pending Approval") return "border-amber-300 bg-amber-50 text-amber-800";
      if (s === "Scheduled") return "border-purple-200 bg-purple-50 text-purple-700";
      if (s === "Published") return "border-emerald-200 bg-emerald-50 text-[#2e844a]";
      return "border-red-300 bg-red-50 text-[#ba0517]";
    };

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <StatCard
            title="Pending Approval"
            value={pendingCount}
            tone="amber"
            icon={Clock3}
            loading={approvalsLoading}
            subText="Awaiting manager review"
          />
          <StatCard
            title="Scheduled Posts"
            value={scheduledCount}
            tone="blue"
            icon={CalendarCheck}
            loading={approvalsLoading}
            subText="Approved & queued"
          />
          <StatCard
            title="Published Posts"
            value={publishedCount}
            tone="green"
            icon={CheckCircle2}
            loading={approvalsLoading}
            subText="Approved & posted live"
          />
          <StatCard
            title="Rejected / Failed"
            value={rejectedCount + failedCount}
            tone="red"
            icon={XCircle}
            loading={approvalsLoading}
            subText={`${rejectedCount} rejected · ${failedCount} failed`}
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <ChartCard
              title="Approval Status Breakdown"
              subtitle={`${approvalsList.length} total approval records`}
              hasData={mounted && approvalsList.length > 0}
              emptyText="No posts in the approval queue yet."
            >
              <ResponsiveContainer width="100%" height={210} minWidth={0}>
                <BarChart data={statusBarData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "8px",
                      border: "none",
                      boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" name="Posts" radius={[4, 4, 0, 0]}>
                    {statusBarData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          <div className="lg:col-span-5">
            <ChartCard
              title="Request Type Mix"
              subtitle="Immediate Publish vs Scheduled"
              hasData={mounted && requestMixData.length > 0}
              emptyText="No approval requests yet."
            >
              <ResponsiveContainer width="100%" height={210} minWidth={0}>
                <PieChart>
                  <Pie
                    data={requestMixData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={72}
                    paddingAngle={3}
                  >
                    {requestMixData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: "8px",
                      border: "none",
                      boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs">
          <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#fafaf9] px-3 py-2">
            <div className="flex items-center gap-1.5">
              <ShieldCheck size={13} className="text-[#0176d3]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60]">
                Recent Post Approval Queue
              </h3>
            </div>
            <Link
              href="/post-approvals"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0176d3] hover:underline"
            >
              Open Post for Approval <ArrowRight size={12} />
            </Link>
          </div>
          <div className="max-h-[260px] overflow-auto">
            <table className="salesforce-table">
              <thead>
                <tr>
                  <th>Approval No.</th>
                  <th>Post Title</th>
                  <th>Platform</th>
                  <th>Requested By</th>
                  <th>Request</th>
                  <th>Status</th>
                  <th>Submitted</th>
                </tr>
              </thead>
              <tbody>
                {approvalsLoading ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-xs text-[#706e6b]">
                      Loading post approval queue...
                    </td>
                  </tr>
                ) : approvalsList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-xs text-[#706e6b]">
                      No posts in the approval queue yet.
                    </td>
                  </tr>
                ) : (
                  approvalsList.slice(0, 12).map((p) => (
                    <tr key={p.id}>
                      <td className="whitespace-nowrap">
                        <Link
                          href={`/post-approvals/${encodeURIComponent(p.id)}`}
                          className="rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                        >
                          {p.autoNumber || "APR-001"}
                        </Link>
                      </td>
                      <td className="max-w-[220px]">
                        <Link
                          href={`/post-approvals/${encodeURIComponent(p.id)}`}
                          className="line-clamp-1 font-semibold text-[#0176d3] hover:underline"
                        >
                          {p.title || "Untitled Post"}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap text-xs font-medium text-[#032d60]">
                        {p.platform || "LinkedIn"}
                      </td>
                      <td className="whitespace-nowrap text-xs text-[#181818]">
                        {p.requestedByName || p.createdBy || "—"}
                      </td>
                      <td className="whitespace-nowrap text-xs">
                        {p.requestedAction === "schedule" ? (
                          <span className="font-semibold text-purple-700">
                            Schedule{p.scheduledAt ? ` (${formatDateTimeIST(p.scheduledAt)})` : ""}
                          </span>
                        ) : (
                          <span className="font-semibold text-[#032d60]">Publish Now</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusBadgeClass(
                            p.status
                          )}`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-xs text-[#706e6b]">
                        {formatDateTimeIST(p.requestedAt || p.updatedAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
