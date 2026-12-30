import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

export default function SortableHeader({
  label,
  sortKey,
  sortBy,
  sortOrder,
  onSort,
  align = "left",
  className = "",
}) {
  const isActive = sortBy === sortKey;
  const isAsc = isActive && sortOrder === "asc";
  const isDesc = isActive && sortOrder === "desc";

  return (
    <th
      className={`cursor-pointer select-none whitespace-nowrap px-2.5 py-2 text-[11px] font-bold transition-colors group hover:bg-[#f3f3f3] ${
        align === "center" ? "text-center" : align === "right" ? "text-right" : "text-left"
      } ${className}`}
      onClick={() => onSort(sortKey)}
    >
      <div
        className={`inline-flex items-center gap-1 ${
          align === "center" ? "justify-center" : align === "right" ? "justify-end" : "justify-start"
        }`}
      >
        <span className={isActive ? "font-bold text-[#0176d3]" : ""}>{label}</span>
        {isAsc ? (
          <ArrowUp size={12} className="shrink-0 text-[#0176d3]" />
        ) : isDesc ? (
          <ArrowDown size={12} className="shrink-0 text-[#0176d3]" />
        ) : (
          <ArrowUpDown size={12} className="shrink-0 text-[#706e6b] opacity-0 transition-opacity group-hover:opacity-100" />
        )}
      </div>
    </th>
  );
}
