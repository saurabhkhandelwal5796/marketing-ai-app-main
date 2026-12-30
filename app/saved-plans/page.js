"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import SortableHeader from "../../components/SortableHeader";
import { downloadCsvFile } from "../../lib/objectUtils";
import { ExportButton } from "../../components/salesforce/ObjectPrimitives";

function formatDate(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** Saved marketing plan snapshots (formerly /history). */
export default function SavedPlansPage() {
  const router = useRouter();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");

  const onSort = (key) => {
    if (sortBy === key) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortOrder(key === "created_at" ? "desc" : "asc");
    }
  };

  const sortedRecords = useMemo(() => {
    return [...records].sort((a, b) => {
      let cmp = 0;
      if (sortBy === "company") {
        cmp = String(a.company || "").localeCompare(String(b.company || ""), undefined, { sensitivity: "base" });
      } else if (sortBy === "goal") {
        cmp = String(a.goal || "").localeCompare(String(b.goal || ""), undefined, { sensitivity: "base" });
      } else {
        const ta = Date.parse(a.created_at || "") || 0;
        const tb = Date.parse(b.created_at || "") || 0;
        cmp = ta - tb;
      }
      return sortOrder === "asc" ? cmp : -cmp;
    });
  }, [records, sortBy, sortOrder]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await fetch("/api/campaign-history");
        const data = await res.json();
        if (!res.ok || data?.error) throw new Error(data?.error || "Failed to load saved plans.");
        if (!mounted) return;
        setRecords(Array.isArray(data.records) ? data.records : []);
      } catch (e) {
        if (!mounted) return;
        setError(e?.message || "Failed to load saved plans.");
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <main className="min-h-full space-y-2.5 bg-[#f3f3f3] p-2.5 sm:p-3">
      <div className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h1 className="text-sm font-bold text-[#032d60]">Saved Campaign Plans</h1>
            <span className="text-[11px] text-[#706e6b]">
              ({loading ? "Loading..." : `${records.length} snapshot${records.length === 1 ? "" : "s"}`})
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <ExportButton
              onClick={() => {
                if (!sortedRecords.length) return;
                downloadCsvFile({
                  filename: `saved-plans-${new Date().toISOString().slice(0, 10)}.csv`,
                  headers: ["Company", "Generated Date", "Campaign Goal"],
                  rows: sortedRecords.map((r) => [
                    r.company || "-",
                    formatDate(r.created_at),
                    r.goal || "-",
                  ]),
                });
              }}
              disabled={sortedRecords.length === 0}
            />
            <button
              type="button"
              onClick={() => router.push("/campaigns")}
              className="h-8 rounded-full border border-[#dddbda] bg-white px-3 text-xs font-semibold text-[#0176d3] transition hover:bg-[#f3f3f3]"
            >
              Back to Campaigns
            </button>
          </div>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-[#c23934]/30 bg-[#fff5f5] px-4 py-2.5 text-xs font-medium text-[#c23934]">{error}</div>
      ) : null}

      <div className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs">
        {loading ? (
          <div className="p-4 text-xs text-[#706e6b]">Loading saved plans...</div>
        ) : records.length === 0 ? (
          <div className="m-3 rounded-md border border-dashed border-[#dddbda] bg-[#fafaf9] px-4 py-6 text-center text-xs text-[#706e6b]">
            No saved plans yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="salesforce-table w-full text-left text-xs">
              <thead>
                <tr>
                  <SortableHeader label="Company" sortKey="company" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Generated Date" sortKey="created_at" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Campaign Goal" sortKey="goal" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <th className="w-28 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {sortedRecords.map((r) => (
                  <tr key={r.id}>
                    <td className="font-semibold text-[#0176d3]">
                      <button
                        type="button"
                        onClick={() => router.push(`/campaigns/${r.campaign_id}?historyId=${encodeURIComponent(r.id)}`)}
                        className="text-left hover:underline"
                      >
                        {r.company || "—"}
                      </button>
                    </td>
                    <td className="whitespace-nowrap text-[#706e6b]">{formatDate(r.created_at)}</td>
                    <td className="max-w-xl truncate text-[#181818]" title={r.goal || ""}>{r.goal || "—"}</td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => router.push(`/campaigns/${r.campaign_id}?historyId=${encodeURIComponent(r.id)}`)}
                        className="rounded-md bg-[#0176d3] px-3 py-1 text-xs font-semibold text-white transition hover:bg-[#014486]"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
