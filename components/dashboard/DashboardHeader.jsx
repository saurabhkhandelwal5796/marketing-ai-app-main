"use client";

import { BarChart3, Download, RefreshCw } from "lucide-react";

export default function DashboardHeader({ days, setDays, refresh, loading }) {
  return (
    <div className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0176d3] text-white">
            <BarChart3 size={15} />
          </div>
          <h1 className="text-sm font-bold tracking-tight text-[#032d60]">
            Marketing Analytics Dashboard
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className="h-7 cursor-pointer rounded-full border border-[#747474] bg-white px-3 pr-6 text-xs font-semibold text-[#0176d3] outline-none transition hover:bg-[#f3f3f3] focus:border-[#0176d3]"
          >
            <option value="7">Last 7 Days</option>
            <option value="30">Last 30 Days</option>
            <option value="90">Last 90 Days</option>
            <option value="all">Yearly / All Time</option>
          </select>

          <div className="inline-flex overflow-hidden rounded-full border border-[#747474] bg-white">
            <button
              onClick={() => window.print()}
              className="flex h-7 cursor-pointer items-center gap-1.5 border-r border-[#dddbda] px-3 text-xs font-semibold text-[#0176d3] transition hover:bg-[#f3f3f3]"
            >
              <Download size={12} />
              Export PDF
            </button>
            <button
              onClick={refresh}
              disabled={loading}
              className="flex h-7 cursor-pointer items-center justify-center px-2.5 text-xs font-semibold text-[#0176d3] transition hover:bg-[#f3f3f3] disabled:cursor-not-allowed disabled:opacity-50"
              title="Refresh Data"
              aria-label="Refresh Data"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
