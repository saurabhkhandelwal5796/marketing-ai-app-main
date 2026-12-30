"use client";

import { useState } from "react";
import Link from "next/link";
import { Columns3, Download, ExternalLink, Link2, List } from "lucide-react";
import { formatDateTimeIST } from "../../lib/objectUtils";

export function ViewModeToggle({ view, onChange }) {
  return (
    <div className="inline-flex overflow-hidden rounded-full border border-[#747474] bg-white dark:border-slate-600 dark:bg-slate-800">
      <button
        type="button"
        onClick={() => onChange("list")}
        className={`no-hover-lift inline-flex h-8 items-center gap-1.5 border-r border-[#dddbda] px-3 text-xs font-semibold transition dark:border-slate-700 ${
          view === "list"
            ? "bg-[#0176d3] text-white"
            : "bg-white text-[#444444] hover:bg-[#f3f3f3] dark:bg-slate-800 dark:text-slate-200"
        }`}
      >
        <List size={13} />
        List
      </button>
      <button
        type="button"
        onClick={() => onChange("kanban")}
        className={`no-hover-lift inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold transition ${
          view === "kanban"
            ? "bg-[#0176d3] text-white"
            : "bg-white text-[#444444] hover:bg-[#f3f3f3] dark:bg-slate-800 dark:text-slate-200"
        }`}
      >
        <Columns3 size={13} />
        Kanban
      </button>
    </div>
  );
}

export function ObjectDetailLayout({ header, left, right }) {
  const hasRight = Boolean(right);
  return (
    <main className="min-h-full space-y-2.5 bg-[#f3f3f3] p-2.5 sm:p-3">
      {header}
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12">
        <section className={`min-w-0 space-y-2.5 ${hasRight ? "lg:col-span-9" : "lg:col-span-12"}`}>{left}</section>
        {hasRight ? <aside className="min-w-0 space-y-2.5 lg:col-span-3">{right}</aside> : null}
      </div>
    </main>
  );
}

export function ParentLookupCard({ label = "Parent Record", title, sublabel, href, emptyText = "None" }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-md border border-[#dddbda] bg-[#fafaf9] px-3 py-2 dark:border-slate-700 dark:bg-slate-800/60">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">{label}</p>
      {title ? (
        href ? (
          <Link
            href={href}
            title={title}
            className="no-hover-lift mt-1 flex w-full min-w-0 items-center gap-1.5 text-xs font-semibold text-[#0176d3] hover:underline"
          >
            <Link2 size={12} className="shrink-0" />
            <span className="min-w-0 flex-1 truncate">{title}</span>
            <ExternalLink size={11} className="shrink-0 opacity-75" />
          </Link>
        ) : (
          <p className="mt-1 truncate text-xs font-semibold text-[#181818] dark:text-white" title={title}>{title}</p>
        )
      ) : (
        <p className="mt-1 text-xs text-[#706e6b]">{emptyText}</p>
      )}
      {sublabel ? <p className="mt-0.5 truncate text-[11px] text-[#706e6b]">{sublabel}</p> : null}
    </div>
  );
}

export function MiscInfoCard({
  title = "Record Information",
  autoNumber,
  autoNumberLabel = "Auto Number",
  createdAt,
  updatedAt,
  createdBy,
  updatedBy,
  children,
}) {
  return (
    <div className="min-w-0 overflow-hidden rounded-lg border border-[#dddbda] bg-white p-3 shadow-2xs dark:border-slate-700 dark:bg-slate-900">
      <div className="border-b border-[#f3f3f3] pb-1.5 dark:border-slate-800">
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#032d60] dark:text-slate-200">
          {title}
        </h3>
      </div>
      <div className="mt-2 space-y-1.5 text-[11px]">
        {autoNumber ? (
          <div className="flex items-center justify-between gap-2 border-b border-[#f3f3f3] pb-2 dark:border-slate-800">
            <span className="font-medium text-[#706e6b]">{autoNumberLabel}</span>
            <span className="rounded bg-[#eef4ff] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0176d3]">
              {autoNumber}
            </span>
          </div>
        ) : null}
        {createdAt !== undefined ? (
          <div className="flex items-center justify-between gap-2 border-b border-[#f3f3f3] pb-2 dark:border-slate-800">
            <span className="font-medium text-[#706e6b]">Created Date</span>
            <span className="font-medium text-[#181818] dark:text-slate-200">
              {createdAt ? formatDateTimeIST(createdAt) : "—"}
            </span>
          </div>
        ) : null}
        {updatedAt !== undefined ? (
          <div className="flex items-center justify-between gap-2 border-b border-[#f3f3f3] pb-2 dark:border-slate-800">
            <span className="font-medium text-[#706e6b]">Last Modified</span>
            <span className="font-medium text-[#181818] dark:text-slate-200">
              {updatedAt ? formatDateTimeIST(updatedAt) : "—"}
            </span>
          </div>
        ) : null}
        {createdBy ? (
          <div className="flex items-center justify-between gap-2 border-b border-[#f3f3f3] pb-2 dark:border-slate-800">
            <span className="font-medium text-[#706e6b]">Created By</span>
            <span className="truncate font-medium text-[#181818] dark:text-slate-200">{createdBy}</span>
          </div>
        ) : null}
        {updatedBy ? (
          <div className="flex items-center justify-between gap-2 border-b border-[#f3f3f3] pb-2 dark:border-slate-800">
            <span className="font-medium text-[#706e6b]">Last Modified By</span>
            <span className="truncate font-medium text-[#181818] dark:text-slate-200">{updatedBy}</span>
          </div>
        ) : null}
        {children}
      </div>
    </div>
  );
}

export function ChildRecordsTable({
  title,
  count,
  columns = [],
  rows = [],
  emptyText = "No records found.",
  headerAction = null,
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dddbda] bg-[#fafaf9] px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#032d60] dark:text-slate-200">
            {title}
          </h3>
          <span className="rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-bold text-[#0176d3]">
            {typeof count === "number" ? count : rows.length}
          </span>
        </div>
        {headerAction}
      </div>
      <div className="overflow-x-auto">
        <table className="salesforce-table">
          <thead>
            <tr>
              {columns.map((col, idx) => (
                <th key={col.key || idx} className={col.className || ""}>
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={Math.max(columns.length, 1)} className="py-6 text-center text-xs text-[#706e6b]">
                  {emptyText}
                </td>
              </tr>
            ) : (
              rows.map((row, rIdx) => (
                <tr key={row.key || rIdx}>
                  {columns.map((col, cIdx) => (
                    <td key={col.key || cIdx} className={col.cellClassName || ""}>
                      {col.render ? col.render(row) : row[col.key]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function KanbanBoard({ columns = [], renderCard, emptyText = "No records" }) {
  return (
    <div
      className={`grid grid-cols-1 gap-3 ${
        columns.length >= 4
          ? "md:grid-cols-2 xl:grid-cols-4"
          : columns.length === 3
          ? "lg:grid-cols-3"
          : "md:grid-cols-2"
      }`}
    >
      {columns.map((col) => (
        <div
          key={col.key}
          className="flex flex-col rounded-lg border border-[#dddbda] bg-[#f3f3f3] p-2.5 dark:border-slate-700 dark:bg-slate-800/50"
        >
          <div className="mb-2 flex items-center justify-between border-b border-[#dddbda] pb-2 px-1 dark:border-slate-700">
            <span className="text-xs font-bold uppercase tracking-wider text-[#032d60] dark:text-slate-200">
              {col.label}
            </span>
            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#0176d3] border border-[#dddbda]">
              {col.items.length}
            </span>
          </div>
          <div className="space-y-2">
            {col.items.length === 0 ? (
              <div className="rounded-md border border-dashed border-[#dddbda] bg-white/80 p-3 text-center text-xs text-[#706e6b]">
                {emptyText}
              </div>
            ) : (
              col.items.map((item, idx) => renderCard(item, idx))
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title = "Confirm Action",
  message = "Are you sure you want to proceed?",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  loading = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;
  const isDanger = tone === "danger";
  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel?.();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="slds-confirm-title"
    >
      <div className="w-full max-w-sm overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <div className="border-b border-[#dddbda] bg-[#fafaf9] px-4 py-2.5 dark:border-slate-700 dark:bg-slate-800">
          <h3 id="slds-confirm-title" className="text-sm font-bold text-[#032d60] dark:text-white">
            {title}
          </h3>
        </div>
        <div className="px-4 py-3.5 text-xs leading-relaxed text-[#444444] dark:text-slate-300">
          {message}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-[#f3f3f3] bg-[#fafaf9] px-4 py-2.5 dark:border-slate-800 dark:bg-slate-800/60">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="no-hover-lift rounded-full border border-[#747474] bg-white px-3.5 py-1 text-xs font-semibold text-[#444444] hover:bg-[#f3f3f3] disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`no-hover-lift rounded-full px-3.5 py-1 text-xs font-semibold text-white disabled:opacity-50 ${
              isDanger ? "bg-[#ba0517] hover:bg-[#8e030f]" : "bg-[#0176d3] hover:bg-[#014486]"
            }`}
          >
            {loading ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 7 }) {
  return (
    <div className="overflow-hidden rounded-md border border-[#dddbda] bg-white">
      <div className="border-b border-[#dddbda] bg-[#fafaf9] px-3 py-2.5">
        <div className="h-3 w-48 animate-pulse rounded bg-[#e5e5e5]" />
      </div>
      <div className="divide-y divide-[#f3f3f3]">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} className="grid gap-3 px-3 py-2.5" style={{ gridTemplateColumns: `repeat(${Math.min(cols, 8)}, minmax(0, 1fr))` }}>
            {Array.from({ length: Math.min(cols, 8) }).map((__, cIdx) => (
              <div
                key={cIdx}
                className={`h-3 animate-pulse rounded bg-[#ecebea] ${cIdx === 0 ? "w-4" : cIdx === 1 ? "w-14" : "w-full"}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ExportButton({ onClick, disabled = false, label = "Export", title }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title || label}
      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#747474] bg-white px-3 text-xs font-semibold text-[#0176d3] transition hover:bg-[#f3f3f3] disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Download size={12} />
      {label}
    </button>
  );
}

export function SelectionActionBar({
  count = 0,
  onDeleteSelected,
  deleting = false,
  children,
}) {
  if (!count) return null;
  return (
    <div className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full border border-[#dddbda] bg-white px-4 py-2 shadow-xl">
      <span className="text-xs font-semibold text-[#181818]">{count} selected</span>
      {children}
      <button
        type="button"
        disabled={deleting}
        onClick={onDeleteSelected}
        className="rounded-full border border-red-300 bg-red-50 px-3 py-1 text-xs font-semibold text-[#ba0517] hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {deleting ? "Deleting..." : "Delete Selected"}
      </button>
    </div>
  );
}

/** Salesforce Lightning Record Page horizontal tab bar and active tab workspace. */
export function LightningRecordTabs({
  tabs = [],
  activeTab: controlledTab,
  defaultTab,
  onChange,
  rightSlot = null,
}) {
  const firstId = tabs[0]?.id || "";
  const [internalTab, setInternalTab] = useState(defaultTab || firstId);
  const currentId = controlledTab !== undefined ? controlledTab : internalTab;
  const activeItem = tabs.find((t) => t.id === currentId) || tabs[0] || null;

  const handleSelect = (id) => {
    if (controlledTab === undefined) setInternalTab(id);
    onChange?.(id);
  };

  if (!tabs.length) return null;

  return (
    <div className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs dark:border-slate-700 dark:bg-slate-900">
      <div className="flex h-10 items-center justify-between gap-2 border-b border-[#dddbda] bg-[#fafaf9] px-2 dark:border-slate-700 dark:bg-slate-800">
        <div role="tablist" className="flex h-full min-w-0 flex-1 items-center gap-0.5 overflow-x-auto custom-sidebar-scroll">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeItem?.id === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelect(tab.id)}
                className={`no-hover-lift relative flex h-full shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-xs transition ${
                  isActive
                    ? "bg-white font-semibold text-[#0176d3] dark:bg-slate-900 dark:text-blue-400"
                    : "font-medium text-[#444444] hover:bg-[#f3f3f3] hover:text-[#0176d3] dark:text-slate-300 dark:hover:bg-slate-700"
                }`}
              >
                {Icon ? (
                  <Icon size={13} className={isActive ? "text-[#0176d3]" : "text-[#706e6b]"} />
                ) : null}
                <span>{tab.label}</span>
                {typeof tab.count === "number" ? (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                      isActive
                        ? "bg-[#eef4ff] text-[#0176d3]"
                        : "bg-[#ecebea] text-[#444444] dark:bg-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {tab.count}
                  </span>
                ) : null}
                {isActive ? (
                  <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#0176d3]" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>
        {rightSlot ? <div className="flex shrink-0 items-center gap-1.5 pr-1">{rightSlot}</div> : null}
      </div>
      {activeItem?.content !== undefined ? <div className="p-3">{activeItem.content}</div> : null}
    </div>
  );
}
