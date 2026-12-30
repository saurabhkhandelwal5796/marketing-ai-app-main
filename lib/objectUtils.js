export function formatAutoNumber(prefix, index, pad = 3) {
  const num = Math.max(1, Number(index) || 1);
  return `${prefix}-${String(num).padStart(pad, "0")}`;
}

export function computeAutoNumberMap(rows = [], prefix = "REC", pad = 3) {
  const list = Array.isArray(rows) ? [...rows] : [];
  list.sort((a, b) => {
    const ta = a?.created_at ? new Date(a.created_at).getTime() : 0;
    const tb = b?.created_at ? new Date(b.created_at).getTime() : 0;
    if (ta !== tb) return ta - tb;
    return String(a?.id || "").localeCompare(String(b?.id || ""));
  });
  const map = new Map();
  list.forEach((item, idx) => {
    if (item?.id) {
      map.set(String(item.id), formatAutoNumber(prefix, idx + 1, pad));
    }
  });
  return map;
}

export function formatDateTimeIST(value) {
  if (!value) return "-";
  const d = new Date(
    typeof value === "string" && !value.includes("T") && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? `${value}T00:00:00`
      : value
  );
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
}

export function formatDateOnlyIST(value) {
  if (!value) return "-";
  const d = new Date(
    typeof value === "string" && !value.includes("T") && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? `${value}T00:00:00`
      : value
  );
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export function fallbackAutoNumberFromId(prefix, id) {
  const raw = String(id || "").replace(/^milestone:/, "").replace(/[^a-zA-Z0-9]/g, "");
  if (!raw) return `${prefix}-001`;
  const numeric = parseInt(raw.slice(0, 6), 16);
  if (Number.isFinite(numeric)) {
    return `${prefix}-${String((numeric % 999) + 1).padStart(3, "0")}`;
  }
  return `${prefix}-${raw.slice(0, 4).toUpperCase()}`;
}

function escapeCsvCell(value) {
  if (value === null || value === undefined) return "";
  const str = String(value).replace(/\r?\n/g, " ");
  return `"${str.replaceAll('"', '""')}"`;
}

export function downloadCsvFile({ filename = "export.csv", headers = [], rows = [] }) {
  if (typeof window === "undefined" || !Array.isArray(rows) || rows.length === 0) return false;
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) =>
      (Array.isArray(row) ? row : headers.map((h) => row?.[h])).map(escapeCsvCell).join(",")
    ),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return true;
}
