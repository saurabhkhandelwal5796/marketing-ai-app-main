"use client";

import { Megaphone, Mail, Globe, MessageCircle, TrendingUp, TrendingDown, ClipboardList, Flag, CheckCircle2 } from "lucide-react";

function KPICard({ title, value, growth, subText, icon: Icon, loading }) {
  const isPositive = growth >= 0;
  return (
    <div className="group relative flex flex-col justify-between overflow-hidden rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs transition-colors hover:border-[#0176d3] dark:border-slate-700 dark:bg-slate-800">
      <div className="absolute top-0 left-0 h-[2px] w-full bg-[#0176d3] opacity-0 transition-opacity group-hover:opacity-100" />
      {loading ? (
        <div className="animate-pulse space-y-1.5">
          <div className="flex justify-between">
            <div className="h-3 w-20 rounded bg-slate-100 dark:bg-slate-700" />
            <div className="h-5 w-5 rounded bg-slate-100 dark:bg-slate-700" />
          </div>
          <div className="h-5 w-10 rounded bg-slate-100 dark:bg-slate-700" />
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate text-[10px] font-bold uppercase tracking-wider text-[#706e6b] dark:text-slate-400">
              {title}
            </h3>
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#eef4ff] text-[#0176d3] dark:bg-blue-950/40 dark:text-blue-400">
              <Icon size={12} strokeWidth={2} />
            </div>
          </div>

          <div className="mt-1 flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-1.5">
              <span className="text-base font-bold tracking-tight text-[#181818] dark:text-white">
                {value}
              </span>
              {growth !== undefined && (
                <span className={`flex items-center gap-0.5 text-[10px] font-bold ${isPositive ? "text-[#2e844a]" : "text-[#ba0517]"}`}>
                  {isPositive ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                  {Math.abs(growth)}%
                </span>
              )}
            </div>
            {subText ? (
              <span className="text-[10px] font-medium text-[#706e6b] dark:text-slate-500">
                {subText}
              </span>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

export default function PrimaryKPIs({ metrics, loading }) {
  return (
    <div className="space-y-2.5">
      {/* ROW 1: Campaign + Tasks */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <KPICard loading={loading} title="Open Campaigns" value={metrics.openCampaigns || 0} subText="Overall" icon={Megaphone} />
        <KPICard loading={loading} title="Closed Campaigns" value={metrics.closedCampaigns || 0} subText="Overall" icon={CheckCircle2} />
        <KPICard loading={loading} title="Open Tasks" value={metrics.openTasks || 0} subText="Overall" icon={ClipboardList} />
        <KPICard loading={loading} title="Closed Tasks" value={metrics.closedTasks || 0} subText="Overall" icon={CheckCircle2} />
      </div>

      {/* ROW 2: Milestones (Total + Completed + In Progress + Not Started + Overdue) */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 lg:grid-cols-5">
        <KPICard loading={loading} title="Total Milestones" value={metrics.totalMilestones || 0} subText="Overall" icon={Flag} />
        <KPICard loading={loading} title="Completed Milestones" value={metrics.closedMilestones || 0} subText="Overall" icon={CheckCircle2} />
        <KPICard loading={loading} title="In Progress Milestones" value={metrics.inProgressMilestones || 0} subText="Overall" icon={Flag} />
        <KPICard loading={loading} title="Not Started Milestones" value={metrics.openMilestones || 0} subText="Overall" icon={Flag} />
        <KPICard loading={loading} title="Overdue Milestones" value={metrics.overdueMilestones || 0} subText="Overall" icon={Flag} />
      </div>

      {/* ROW 3: Channels */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <KPICard loading={loading} title="Emails Sent" value={metrics.totalEmails || 0} subText="All time" icon={Mail} />
        <KPICard loading={loading} title="LinkedIn Posts" value={metrics.totalLinkedIn || 0} subText="All time" icon={Globe} />
        <KPICard loading={loading} title="WhatsApp Msgs" value={metrics.totalWhatsApp || 0} subText="All time" icon={MessageCircle} />
      </div>
    </div>
  );
}
