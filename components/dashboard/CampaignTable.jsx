"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, FileWarning, Plus } from "lucide-react";
import Link from "next/link";

function SortableHeader({ label, sortKey, currentSort, sortDir, onSort, align = "left" }) {
  const isActive = currentSort === sortKey;
  const isAsc = isActive && sortDir === "asc";
  const isDesc = isActive && sortDir === "desc";

  return (
    <th
      className={`sticky top-0 z-10 cursor-pointer select-none border-b border-[#dddbda] bg-[#fafaf9] px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-[#5c5a58] transition-colors group hover:bg-[#f3f3f3] ${
        align === "center" ? "text-center" : align === "right" ? "text-right" : "text-left"
      }`}
      onClick={() => onSort(sortKey)}
    >
      <div className={`flex items-center gap-1 ${align === "center" ? "justify-center" : align === "right" ? "justify-end" : "justify-start"}`}>
        <span className={isActive ? "font-bold text-[#0176d3]" : ""}>{label}</span>
        {isAsc ? (
          <ArrowUp size={12} className="text-[#0176d3]" />
        ) : isDesc ? (
          <ArrowDown size={12} className="text-[#0176d3]" />
        ) : (
          <ArrowUpDown size={12} className="text-[#706e6b] opacity-0 transition-opacity group-hover:opacity-100" />
        )}
      </div>
    </th>
  );
}

export default function CampaignTable({ rows, campaigns = [], loading }) {
  const [sortBy, setSortBy] = useState("created_at");
  const [sortDir, setSortDir] = useState("desc");

  // Merge campaign data with log data (rows)
  const tableRows = useMemo(() => {
    return campaigns.map((campaign) => {
      // Find matching logs for this campaign to calculate open/click rates
      const campaignLogs = rows.filter(r => r.campaign_id === campaign.id);
      
      let totalRecipients = 0;
      let totalOpens = 0;
      let totalClicks = 0;

      if (campaignLogs.length > 0) {
        totalRecipients = campaignLogs.length;
        totalOpens = campaignLogs.filter(r => r.opens > 0 || r.status === "opened").length;
        totalClicks = campaignLogs.filter(r => r.clicks > 0).length;
      } else {
        // Fallback to checking recipient string if no direct logs but we have recipients field
        const recList = String(campaign.recipients || campaign.company || "").split(",").filter(Boolean);
        totalRecipients = recList.length;
      }

      const openRate = totalRecipients ? ((totalOpens / totalRecipients) * 100) : 0;
      const clickRate = totalRecipients ? ((totalClicks / totalRecipients) * 100) : 0;

      return {
        id: campaign.id,
        auto_number: campaign.auto_number || "",
        campaign_name: campaign.name || "Untitled Campaign",
        status: campaign.status || "Open",
        recipients: campaign.company || campaign.recipients || "-",
        opens: openRate,
        clicks: clickRate,
        created_at: campaign.created_at || new Date().toISOString(),
      };
    });
  }, [rows, campaigns]);

  const sortedRows = useMemo(() => {
    const list = [...tableRows];
    list.sort((a, b) => {
      const av = a?.[sortBy] ?? "";
      const bv = b?.[sortBy] ?? "";
      if (sortBy === "created_at") {
        const ta = Date.parse(av) || 0;
        const tb = Date.parse(bv) || 0;
        return sortDir === "asc" ? ta - tb : tb - ta;
      }
      if (typeof av === "number" && typeof bv === "number") {
        return sortDir === "asc" ? av - bv : bv - av;
      }
      const comp = String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: "base" });
      return sortDir === "asc" ? comp : -comp;
    });
    return list;
  }, [tableRows, sortBy, sortDir]);

  const onSort = (key) => {
    if (sortBy === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortBy(key);
      setSortDir("desc");
    }
  };

  return (
      <div className="flex w-full flex-col overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs dark:border-slate-700 dark:bg-slate-800">
      <div className="flex items-center justify-between border-b border-[#dddbda] bg-[#fafaf9] px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60] dark:text-slate-300">Recent Campaigns</h3>
        </div>
        {tableRows.length > 0 && (
          <Link href="/campaigns" className="text-xs font-semibold text-[#0176d3] dark:text-blue-400 hover:underline">
            View All
          </Link>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        {loading ? (
          <div className="space-y-2.5 p-3">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="h-8 animate-pulse rounded bg-slate-100 dark:bg-slate-700 w-full" />
            ))}
          </div>
        ) : sortedRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-6 text-center">
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full border border-[#dddbda] bg-[#fafaf9] text-[#706e6b] dark:border-slate-700 dark:bg-slate-700">
              <FileWarning size={20} />
            </div>
            <h4 className="text-xs font-semibold text-[#181818] dark:text-white">No campaigns found</h4>
            <p className="mt-0.5 text-[11px] text-[#706e6b]">You haven&apos;t created any campaigns in this period.</p>
            <Link 
              href="/create-post" 
              className="btn-primary mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
            >
              <Plus size={13} />
              Create Campaign
            </Link>
          </div>
        ) : (
          <table className="salesforce-table w-full min-w-[700px] border-collapse text-left text-xs">
            <thead>
              <tr>
                <SortableHeader label="Campaign No." sortKey="auto_number" currentSort={sortBy} sortDir={sortDir} onSort={onSort} />
                <SortableHeader label="Campaign Name" sortKey="campaign_name" currentSort={sortBy} sortDir={sortDir} onSort={onSort} />
                <SortableHeader label="Recipients / Target" sortKey="recipients" currentSort={sortBy} sortDir={sortDir} onSort={onSort} />
                <SortableHeader label="Open Rate" sortKey="opens" currentSort={sortBy} sortDir={sortDir} onSort={onSort} align="right" />
                <SortableHeader label="Click Rate" sortKey="clicks" currentSort={sortBy} sortDir={sortDir} onSort={onSort} align="right" />
              </tr>
            </thead>
            <tbody>
              {sortedRows.slice(0, 10).map((row) => (
                <tr key={row.id} className="group">
                  <td className="whitespace-nowrap">
                    {row.auto_number ? (
                      <Link
                        href={`/campaigns/${row.id}`}
                        className="inline-block rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                      >
                        {row.auto_number}
                      </Link>
                    ) : (
                      <Link
                        href={`/campaigns/${row.id}`}
                        className="text-xs font-semibold text-[#0176d3] hover:underline"
                      >
                        -
                      </Link>
                    )}
                  </td>
                  <td className="max-w-[240px] truncate font-semibold text-[#0176d3]" title={row.campaign_name}>
                    <Link href={`/campaigns/${row.id}`} className="hover:underline">
                      {row.campaign_name}
                    </Link>
                  </td>
                  <td className="max-w-[220px] truncate text-[#444444]" title={row.recipients}>
                    {row.recipients}
                  </td>
                  <td className="text-right font-semibold text-[#181818]">
                    {row.opens.toFixed(1)}%
                  </td>
                  <td className="text-right font-semibold text-[#181818]">
                    {row.clicks.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
