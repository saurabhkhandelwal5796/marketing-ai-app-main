"use client";

import { useMemo, useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { getCurrentSessionId, getCurrentUserId } from "../../lib/getCurrentUserId";
import { getClientSession } from "../../lib/sessionClient";
import DashboardHeader from "../../components/dashboard/DashboardHeader";
import PrimaryKPIs from "../../components/dashboard/PrimaryKPIs";
import CampaignTable from "../../components/dashboard/CampaignTable";
import ObjectReportsPanel, { DashboardObjectNav } from "../../components/dashboard/ObjectReportsPanel";

const DashboardCharts = dynamic(() => import("../../components/dashboard/DashboardCharts"), { ssr: false });

const withinDays = (dateStr, days) => {
  if (days === "all") return true;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - Number(days));
  return new Date(dateStr) >= cutoff;
};

export default function DashboardPage() {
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
              page_name: "Dashboard",
              time_spent_ms: timeSpent,
              details: `Spent ${Math.round(timeSpent / 1000)} seconds on Dashboard page`,
              session_id: getCurrentSessionId(),
            }),
          }).catch(() => {});
        })();
      }
    };
  }, []);
  const [rows, setRows] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [milestones, setMilestones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState("30");
  const [activeObjectTab, setActiveObjectTab] = useState("overview");
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [sessionUser, setSessionUser] = useState(null);
  const [sessionReady, setSessionReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const user = await getClientSession();
        if (!mounted) return;
        setSessionUser(user || null);
      } catch {
        if (mounted) setSessionUser(null);
      } finally {
        if (mounted) setSessionReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const refresh = async () => {
    setLoading(true);
    setRefreshNonce((n) => n + 1);
    try {
      // const [logsRes, campRes, tasksRes] = await Promise.all([
      //   fetch("/api/campaign-logs?limit=500"),
      //   fetch("/api/campaigns?limit=500"),
      //   fetch("/api/tasks?limit=500"),
      // ]);
      // const dataLogs = await logsRes.json();
      // const dataCamp = await campRes.json();
      // const dataTasks = await tasksRes.json();

      // if (logsRes.ok && !dataLogs?.error) setRows(dataLogs.rows || []);
      // if (campRes.ok && !dataCamp?.error) setCampaigns(dataCamp.campaigns || []);
      // if (tasksRes.ok && !dataTasks?.error) setTasks(dataTasks.tasks || []);
      const [logsRes, campRes, tasksRes, milestonesRes] = await Promise.all([
          fetch("/api/campaign-logs?limit=500"),
          // fetch("/api/campaigns?limit=500"),
          fetch("/api/campaigns?all=true"),
          fetch("/api/tasks?limit=500"),
          fetch("/api/milestones?limit=500"),
        ]);
        const dataLogs = await logsRes.json();
        const dataCamp = await campRes.json();
        const dataTasks = await tasksRes.json();
        const dataMilestones = await milestonesRes.json();

        if (logsRes.ok && !dataLogs?.error) setRows(dataLogs.rows || []);
        if (campRes.ok && !dataCamp?.error) setCampaigns(dataCamp.campaigns || []);
        if (tasksRes.ok && !dataTasks?.error) setTasks(dataTasks.tasks || []);
        if (milestonesRes.ok && !dataMilestones?.error) setMilestones(dataMilestones.milestones || []);

    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!sessionReady) return;
    refresh();
  }, [sessionReady, sessionUser?.id, sessionUser?.is_admin]);

  const filteredRows = useMemo(() => rows.filter((row) => withinDays(row.sent_at, days)), [rows, days]);
  const filteredCampaigns = useMemo(() => {
    const dateFiltered = campaigns.filter((c) => withinDays(c.created_at, days));
    if (!sessionUser || sessionUser.is_admin) return dateFiltered;
    const allowed = new Set(
      [sessionUser.id, sessionUser.email, sessionUser.name]
        .map((v) => String(v || "").trim())
        .filter(Boolean)
    );
    return dateFiltered.filter((c) => allowed.has(String(c.created_by || "").trim()));
  }, [campaigns, days, sessionUser]);
  const filteredTasks = useMemo(() => {
    const dateFiltered = tasks.filter((t) => withinDays(t.created_at, days));
    if (!sessionUser || sessionUser.is_admin) return dateFiltered;
    return dateFiltered.filter((t) => String(t.assignee_id || "") === String(sessionUser.id || ""));
  }, [tasks, days, sessionUser]);
  const filteredMilestones = useMemo(() => {
  return milestones.filter((m) => withinDays(m.created_at, days));
}, [milestones, days]);

  const campaignIdSet = useMemo(
    () => new Set(filteredCampaigns.map((c) => c.id).filter(Boolean)),
    [filteredCampaigns]
  );
  const scopedRows = useMemo(() => {
    if (!sessionUser || sessionUser.is_admin) return filteredRows;
    return filteredRows.filter((r) => campaignIdSet.has(r.campaign_id));
  }, [filteredRows, campaignIdSet, sessionUser]);

  const unifiedMetrics = useMemo(() => {
    const totalCampaigns = filteredCampaigns.length;
    const closedCampaigns = filteredCampaigns.filter(c => String(c.status).toLowerCase() === "closed").length;
    const openCampaigns = filteredCampaigns.filter(c => String(c.status).toLowerCase() === "open").length;

   const totalTasks = filteredTasks.length;
   const openTasks = filteredTasks.filter(t => String(t.status).toLowerCase() === "to do").length;
   const closedTasks = filteredTasks.filter(t => String(t.status).toLowerCase() === "completed" || String(t.status).toLowerCase() === "done").length;


    // const totalMilestones = filteredTasks.filter(t => t.task_type === "Milestone").length;
    // const closedMilestones = 0; 
    // const openMilestones = totalMilestones - closedMilestones;
    const totalMilestones = filteredMilestones.length;
    const openMilestones = filteredMilestones.filter(m => m.status === "Not Started").length;
    const inProgressMilestones = filteredMilestones.filter(m => m.status === "In Progress").length;
    const overdueMilestones = filteredMilestones.filter(m => m.status === "Overdue").length;
    const closedMilestones = filteredMilestones.filter(m => m.status === "Completed").length;


    let totalEmails = 0, totalLinkedIn = 0, totalWhatsApp = 0;
    let emailOpens = 0, emailClicks = 0;

    scopedRows.forEach((r) => {
      const ch = (r.channel || "").toLowerCase();
      if (ch === "email") {
        totalEmails++;
        emailOpens += Number(r.opens || 0);
        emailClicks += Number(r.clicks || 0);
      }
      if (ch === "linkedin") totalLinkedIn++;
      if (ch === "whatsapp") totalWhatsApp++;
    });

    const emailOpenRate = totalEmails ? ((emailOpens / totalEmails) * 100).toFixed(1) : "0.0";
    const emailClickRate = totalEmails ? ((emailClicks / totalEmails) * 100).toFixed(1) : "0.0";

    return {
      totalCampaigns, openCampaigns, closedCampaigns,
      totalTasks, openTasks, closedTasks,
      totalMilestones, openMilestones, inProgressMilestones, overdueMilestones, closedMilestones,
      totalEmails, totalLinkedIn, totalWhatsApp,
      emailOpenRate, emailClickRate,
      linkedinEngagementRate: "5.4",
      linkedinClickRate: "1.2",
      whatsappReadRate: "92.5",
      whatsappReplyRate: "14.2",
    };
  }, [scopedRows, filteredCampaigns, filteredTasks, filteredMilestones]);

  return (
    <main className="min-h-full space-y-2.5 bg-[#f3f3f3] p-2.5 sm:p-3">
      <DashboardHeader days={days} setDays={setDays} refresh={refresh} loading={loading} />
      <DashboardObjectNav
        activeTab={activeObjectTab}
        onChange={setActiveObjectTab}
        isAdmin={!!sessionUser?.is_admin}
        isManager={!!sessionUser?.is_manager}
      />
      {activeObjectTab === "overview" ? (
        <>
          {!loading &&
          sessionUser &&
          !sessionUser.is_admin &&
          scopedRows.length === 0 &&
          filteredCampaigns.length === 0 &&
          filteredTasks.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#dddbda] bg-white p-4 text-center shadow-2xs">
              <p className="text-xs font-semibold text-[#181818]">No data available for your account</p>
              <p className="mt-0.5 text-[11px] text-[#706e6b]">Once you create campaigns or get tasks assigned, your analytics will appear here.</p>
            </div>
          ) : null}
          <PrimaryKPIs metrics={unifiedMetrics} loading={loading} />
          <DashboardCharts rows={scopedRows} campaigns={filteredCampaigns} loading={loading} />
          <div>
            <CampaignTable rows={scopedRows} campaigns={filteredCampaigns} loading={loading} />
          </div>
        </>
      ) : (
        <ObjectReportsPanel
          activeTab={activeObjectTab}
          campaigns={filteredCampaigns}
          milestones={filteredMilestones}
          tasks={filteredTasks}
          rows={scopedRows}
          metrics={unifiedMetrics}
          loading={loading}
          isAdmin={!!sessionUser?.is_admin}
          isManager={!!sessionUser?.is_manager}
          refreshNonce={refreshNonce}
        />
      )}
    </main>
  );
}
