"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Eye, Mail, Pencil, Search, Trash2 } from "lucide-react";
import { getCurrentSessionId, getCurrentUserId } from "../../lib/getCurrentUserId";
import SortableHeader from "../../components/SortableHeader";
import { ConfirmDialog, ExportButton, KanbanBoard, SelectionActionBar, TableSkeleton, ViewModeToggle } from "../../components/salesforce/ObjectPrimitives";
import { downloadCsvFile, formatDateTimeIST } from "../../lib/objectUtils";

function previewBody(text) {
  const value = String(text || "").replace(/\s+/g, " ").trim();
  if (value.length <= 90) return value;
  return `${value.slice(0, 90)}...`;
}

const MAX_ATTACHMENT_SIZE = 5 * 1024 * 1024;

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Failed to read file: ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export default function EmailTemplatesPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [templates, setTemplates] = useState([]);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");
  const [openActionMenu, setOpenActionMenu] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [deletingSelected, setDeletingSelected] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const selectAllRef = useRef(null);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 10, total: 0 });
  const [showForm, setShowForm] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [form, setForm] = useState({ name: "", subject: "", body: "", case_studies: [] });
  const [viewMode, setViewMode] = useState("list"); // list | kanban

  useEffect(() => {
    if (!openActionMenu) return undefined;
    const close = () => setOpenActionMenu(null);
    document.addEventListener("mousedown", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [openActionMenu]);

  useEffect(() => {
    const visibleSet = new Set(templates.map((t) => t.id));
    setSelectedIds((prev) => prev.filter((id) => visibleSet.has(id)));
  }, [templates]);

  const allSelected = useMemo(
    () => templates.length > 0 && templates.every((t) => selectedIds.includes(t.id)),
    [templates, selectedIds]
  );

  const someSelected = useMemo(
    () => templates.some((t) => selectedIds.includes(t.id)) && !allSelected,
    [templates, selectedIds, allSelected]
  );

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
      return;
    }
    setSelectedIds(templates.map((t) => t.id));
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
              page_name: "Email Templates",
              time_spent_ms: timeSpent,
              details: `Spent ${Math.round(timeSpent / 1000)} seconds on Email Templates page`,
              session_id: getCurrentSessionId(),
            }),
          }).catch(() => {});
        })();
      }
    };
  }, []);

  const load = async (overrides = {}) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        search: overrides.search ?? debouncedSearch,
        page: String(overrides.page ?? page),
        pageSize: String(overrides.pageSize ?? pageSize),
        sortBy: overrides.sortBy ?? sortBy,
        sortOrder: overrides.sortOrder ?? sortOrder,
      });
      const res = await fetch(`/api/email-templates?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to load templates.");
      setTemplates(Array.isArray(data.templates) ? data.templates : []);
      setPagination(data.pagination || { page: 1, pageSize: overrides.pageSize ?? pageSize, total: 0 });
    } catch (e) {
      setError(e?.message || "Failed to load templates.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, pageSize, sortBy, sortOrder]);

  useEffect(() => {
    load({ page, search: debouncedSearch, pageSize, sortBy, sortOrder });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, debouncedSearch, pageSize, sortBy, sortOrder]);

  const trackAction = async (actionName, details) => {
    try {
      const currentUserId = await getCurrentUserId();
      await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: currentUserId || "anonymous",
          event_type: "action",
          page_name: "Email Templates",
          action_name: actionName,
          details: details,
          session_id: getCurrentSessionId(),
        }),
      });
    } catch {
      // Ignore tracking errors
    }
  };

  const saveTemplate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      const res = editingTemplate
        ? await fetch(`/api/email-templates/${editingTemplate.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(form),
          })
        : await fetch("/api/email-templates", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(form),
          });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to save template.");
      
      // Track action
      if (editingTemplate) {
        await trackAction("Edited Email Template", `Edited template: ${form.name}`);
      } else {
        await trackAction("Created Email Template", `Created template: ${form.name}`);
      }
      
      setShowForm(false);
      setEditingTemplate(null);
      setForm({ name: "", subject: "", body: "", case_studies: [] });
      setSuccess(editingTemplate ? "Template updated." : "Template saved.");
      setPage(1);
      load({ page: 1 });
      if (!editingTemplate && data?.template?.id) {
        router.push(`/email-templates/${data.template.id}`);
      }
    } catch (e2) {
      setError(e2?.message || "Failed to save template.");
    } finally {
      setSubmitting(false);
    }
  };

  const openCreateForm = () => {
    setEditingTemplate(null);
    setForm({ name: "", subject: "", body: "", case_studies: [] });
    setShowForm(true);
  };

  const openEditForm = (item) => {
    setEditingTemplate(item);
    setForm({
      name: item.name || "",
      subject: item.subject || "",
      body: item.body || "",
      case_studies: Array.isArray(item.case_studies) ? item.case_studies : [],
    });
    setShowForm(true);
  };

  const onAttachmentFiles = async (event) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    setError("");
    try {
      for (const file of files) {
        if (file.size > MAX_ATTACHMENT_SIZE) {
          throw new Error(`"${file.name}" exceeds 5MB limit.`);
        }
      }
      const uploads = await Promise.all(
        files.map(async (file) => ({
          name: file.name,
          type: file.type || "application/octet-stream",
          size: file.size,
          dataUrl: await readFileAsDataUrl(file),
        }))
      );
      setForm((prev) => ({ ...prev, case_studies: [...(prev.case_studies || []), ...uploads] }));
    } catch (err) {
      setError(err?.message || "Failed to upload attachments.");
    }
  };

  const removeAttachment = (index) => {
    setForm((prev) => ({
      ...prev,
      case_studies: (prev.case_studies || []).filter((_, i) => i !== index),
    }));
  };

  const onDelete = (item) => {
    if (!item?.id) return;
    setConfirmState({
      mode: "single",
      item,
      title: "Delete Email Template",
      message: `Delete "${item.name}"? This action cannot be undone.`,
    });
  };

  const handleExport = () => {
    const source = selectedIds.length ? templates.filter((t) => selectedIds.includes(t.id)) : templates;
    if (!source.length) return;
    downloadCsvFile({
      filename: `email-templates-${new Date().toISOString().slice(0, 10)}.csv`,
      headers: ["Template No.", "Template Name", "Created Date", "Status", "Subject", "Email Body"],
      rows: source.map((item, idx) => [
        item.auto_number || `ET-${String(idx + 1).padStart(3, "0")}`,
        item.name || "",
        formatDateTimeIST(item.created_at),
        item.status || (Array.isArray(item.case_studies) && item.case_studies.length > 0 ? "With Attachments" : "Active"),
        item.subject || "-",
        item.body || "",
      ]),
    });
  };

  const onDeleteSelected = () => {
    if (!selectedIds.length) return;
    setConfirmState({
      mode: "bulk",
      ids: [...selectedIds],
      title: "Delete Selected Templates",
      message: `Delete ${selectedIds.length} selected template${selectedIds.length === 1 ? "" : "s"}? This action cannot be undone.`,
    });
  };

  const handleConfirmDelete = async () => {
    if (!confirmState) return;
    setDeletingSelected(true);
    setError("");
    try {
      if (confirmState.mode === "single" && confirmState.item) {
        const item = confirmState.item;
        const res = await fetch(`/api/email-templates/${item.id}`, { method: "DELETE" });
        const data = await res.json();
        if (!res.ok || data?.error) throw new Error(data?.error || "Failed to delete template.");
        await trackAction("Deleted Email Template", `Deleted template: ${item.name}`);
        setSuccess("Template deleted.");
      } else if (confirmState.mode === "bulk" && confirmState.ids?.length) {
        for (const id of confirmState.ids) {
          const res = await fetch(`/api/email-templates/${id}`, { method: "DELETE" });
          const data = await res.json();
          if (!res.ok || data?.error) throw new Error(data?.error || "Failed to delete selected templates.");
        }
        await trackAction(
          "Deleted Email Templates",
          `Bulk deleted ${confirmState.ids.length} email template(s)`
        );
        setSelectedIds([]);
        setSuccess(`${confirmState.ids.length} template(s) deleted.`);
      }
      setConfirmState(null);
      load({ page, search: debouncedSearch });
    } catch (e) {
      setError(e?.message || "Failed to delete template.");
      setConfirmState(null);
    } finally {
      setDeletingSelected(false);
    }
  };

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil((pagination.total || 0) / (pagination.pageSize || pageSize))),
    [pagination.total, pagination.pageSize, pageSize]
  );

  const onSort = (key) => {
    setOpenActionMenu(null);
    if (sortBy === key) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortBy(key);
    setSortOrder("asc");
  };

  return (
    <main className="min-h-full space-y-2.5 bg-[#f3f3f3] p-2.5 sm:p-3">
      <section className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0176d3] text-white">
              <Mail size={15} />
            </div>
            <h1 className="text-sm font-bold text-[#032d60]">Email Templates</h1>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative w-full sm:w-56">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#706e6b]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search templates..."
                className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white pl-8 pr-2.5 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
              />
            </div>
            <ViewModeToggle view={viewMode} onChange={setViewMode} />
            <ExportButton
              onClick={handleExport}
              disabled={templates.length === 0}
              label={selectedIds.length ? `Export (${selectedIds.length})` : "Export"}
            />
            <button
              onClick={openCreateForm}
              className="inline-flex h-8 items-center rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white transition hover:bg-[#014486]"
            >
              New
            </button>
          </div>
        </div>

        {error ? (
          <div className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-[#ba0517]">{error}</div>
        ) : null}
        {success ? (
          <div className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-[#2e844a]">
            {success}
          </div>
        ) : null}
      </section>

      <section className="rounded-lg border border-[#dddbda] bg-white p-3 shadow-2xs">
        <div>
        {!loading ? (
          viewMode === "list" ? (
            <div className="overflow-x-auto rounded-md border border-[#dddbda]">
              <table className="salesforce-table min-w-full">
                <thead>
                  <tr>
                    <th className="w-10 text-center">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleSelectAll}
                        aria-label="Select all templates"
                        className="h-3.5 w-3.5 cursor-pointer accent-[#0176d3]"
                      />
                    </th>
                    <SortableHeader label="Template No." sortKey="auto_number" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                    <SortableHeader label="Template Name" sortKey="name" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                    <SortableHeader label="Created Date" sortKey="created_at" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                    <SortableHeader label="Status" sortKey="status" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                    <SortableHeader label="Subject" sortKey="subject" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                    <SortableHeader label="Email Body" sortKey="body" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                {templates.map((item, idx) => {
                  const statusLabel = item.status || (Array.isArray(item.case_studies) && item.case_studies.length > 0 ? "With Attachments" : "Active");
                  const isSelected = selectedIds.includes(item.id);
                  return (
                    <tr
                      key={item.id}
                      className={isSelected ? "bg-[#eef4ff]/60" : ""}
                    >
                      <td className="w-10 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(item.id)}
                          aria-label={`Select ${item.name}`}
                          className="h-3.5 w-3.5 cursor-pointer accent-[#0176d3]"
                        />
                      </td>
                      <td onClick={(e) => e.stopPropagation()} className="whitespace-nowrap">
                        <Link
                          href={`/email-templates/${item.id}`}
                          className="inline-block rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                        >
                          {item.auto_number || `ET-${String(idx + 1).padStart(3, "0")}`}
                        </Link>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <Link
                          href={`/email-templates/${item.id}`}
                          className="font-semibold text-[#0176d3] hover:underline"
                        >
                          {item.name}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap text-xs text-[#444444]">
                        {formatDateTimeIST(item.created_at)}
                      </td>
                      <td>
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            statusLabel === "With Attachments"
                              ? "border-blue-200 bg-[#eef4ff] text-[#0176d3]"
                              : "border-emerald-200 bg-emerald-50 text-[#2e844a]"
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td className="text-xs text-[#181818]">{item.subject || "-"}</td>
                      <td className="max-w-[260px] truncate text-xs text-[#444444]">{previewBody(item.body)}</td>
                      <td className="text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (openActionMenu?.item?.id === item.id) {
                              setOpenActionMenu(null);
                              return;
                            }
                            const rect = e.currentTarget.getBoundingClientRect();
                            setOpenActionMenu({
                              item,
                              top: rect.bottom + 4,
                              right: Math.max(8, window.innerWidth - rect.right),
                            });
                          }}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition ${
                            openActionMenu?.item?.id === item.id
                              ? "border-[#0176d3] bg-[#eef4ff] text-[#0176d3]"
                              : "border-[#dddbda] bg-white text-[#181818] hover:bg-[#f3f3f3]"
                          }`}
                        >
                          Action
                          <ChevronDown size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {templates.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-xs text-[#706e6b]">
                      No templates found.
                    </td>
                  </tr>
                ) : null}
                </tbody>
              </table>
            </div>
          ) : (
            <KanbanBoard
              columns={["Active", "With Attachments"].map((st) => ({
                key: st,
                label: st,
                items: templates.filter((t) => (t.status || (Array.isArray(t.case_studies) && t.case_studies.length > 0 ? "With Attachments" : "Active")) === st),
              }))}
              emptyText="No templates"
              renderCard={(item, idx) => (
                <article
                  key={item.id}
                  onClick={() => router.push(`/email-templates/${item.id}`)}
                  className="cursor-pointer rounded-md border border-[#dddbda] bg-white p-3 shadow-2xs transition hover:border-[#0176d3]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/email-templates/${item.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs font-semibold text-[#0176d3] hover:underline"
                    >
                      {item.name}
                    </Link>
                    <Link
                      href={`/email-templates/${item.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="shrink-0 rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3] hover:underline"
                    >
                      {item.auto_number || `ET-${String(idx + 1).padStart(3, "0")}`}
                    </Link>
                  </div>
                  <p className="mt-1 text-[11px] text-[#706e6b]">Created: {formatDateTimeIST(item.created_at)}</p>
                  <p className="mt-1 truncate text-xs font-medium text-[#181818]">{item.subject || "-"}</p>
                  <p className="mt-1 line-clamp-2 text-[11px] text-[#444444]">{previewBody(item.body)}</p>
                </article>
              )}
            />
          )
        ) : (
          <TableSkeleton rows={5} cols={8} />
        )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#f3f3f3] pt-3">
            <div className="flex items-center gap-2">
              <label className="text-xs text-[#706e6b]">Rows per page</label>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPage(1);
                  setPageSize(Number(e.target.value));
                }}
                className="h-7 rounded-md border border-[#c9c9c9] bg-white px-2 text-xs text-[#181818] outline-none"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </div>
            <p className="text-xs text-[#444444]">
              Showing page {pagination.page} of {totalPages} ({pagination.total} templates)
            </p>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-full border border-[#747474] bg-white px-3 py-1 text-xs font-semibold text-[#0176d3] hover:bg-[#f3f3f3] disabled:opacity-50"
              >
                Previous
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-full border border-[#747474] bg-white px-3 py-1 text-xs font-semibold text-[#0176d3] hover:bg-[#f3f3f3] disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </section>

      {showForm ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/30 p-4 sm:items-center">
          <form
            onSubmit={saveTemplate}
            className="my-4 max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingTemplate ? "Edit Template" : "New Template"}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingTemplate(null);
                }}
                className="text-sm text-slate-500"
              >
                Close
              </button>
            </div>
            <label className="block text-sm font-medium text-slate-700">
              Email Template Name
              <input
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Subject
              <input
                required
                value={form.subject}
                onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Email Body
              <textarea
                required
                rows={10}
                value={form.body}
                onChange={(e) => setForm((p) => ({ ...p, body: e.target.value }))}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Attachment (PDF/DOC/DOCX/TXT)
              <input
                type="file"
                accept=".pdf,.doc,.docx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                multiple
                onChange={onAttachmentFiles}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold"
              />
              <p className="mt-1 text-xs text-slate-500">Max file size: 5MB each.</p>
            </label>
            {(form.case_studies || []).length ? (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-semibold text-slate-700">Attached Files</p>
                {(form.case_studies || []).map((file, index) => (
                  <div key={`${file.name}-${index}`} className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2">
                    <p className="truncate text-sm text-slate-700">
                      {file.name} {file.size ? `(${Math.round(file.size / 1024)} KB)` : ""}
                    </p>
                    <button
                      type="button"
                      onClick={() => removeAttachment(index)}
                      className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Save Template"}
            </button>
          </form>
        </div>
      ) : null}

      {openActionMenu?.item ? (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            top:
              typeof window !== "undefined"
                ? Math.min(openActionMenu.top, window.innerHeight - 130)
                : openActionMenu.top,
            right: openActionMenu.right,
          }}
          className="fixed z-[80] w-36 rounded-md border border-[#dddbda] bg-white py-1 shadow-lg"
          role="menu"
          aria-label="Template actions"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = openActionMenu.item;
              setOpenActionMenu(null);
              router.push(`/email-templates/${target.id}`);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-[#181818] hover:bg-[#eef4ff] hover:text-[#0176d3]"
          >
            <Eye size={13} className="text-[#706e6b]" />
            <span>View</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = openActionMenu.item;
              setOpenActionMenu(null);
              openEditForm(target);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-[#181818] hover:bg-[#eef4ff] hover:text-[#0176d3]"
          >
            <Pencil size={13} className="text-[#0176d3]" />
            <span>Edit</span>
          </button>
          <div className="my-1 border-t border-[#ecebea]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = openActionMenu.item;
              setOpenActionMenu(null);
              onDelete(target);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-[#ba0517] hover:bg-red-50"
          >
            <Trash2 size={13} />
            <span>Delete</span>
          </button>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        confirmLabel="Delete"
        loading={deletingSelected}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deletingSelected) setConfirmState(null);
        }}
      />

      <SelectionActionBar
        count={selectedIds.length}
        deleting={deletingSelected}
        onDeleteSelected={onDeleteSelected}
      />
    </main>
  );
}
