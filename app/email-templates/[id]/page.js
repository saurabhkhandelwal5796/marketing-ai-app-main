"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ChevronDown, Copy, Download, Eye, FileText, Mail, Paperclip, PencilLine, Save, Trash2, X } from "lucide-react";
import {
  ChildRecordsTable,
  LightningRecordTabs,
  MiscInfoCard,
  ObjectDetailLayout,
  ParentLookupCard,
} from "../../../components/salesforce/ObjectPrimitives";

const MAX_ATTACHMENT_SIZE = 5 * 1024 * 1024;

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Failed to read file: ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export default function EmailTemplateDetailPage() {
  const params = useParams();
  const router = useRouter();
  const templateId = String(params?.id || "");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [recordTab, setRecordTab] = useState("details");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [template, setTemplate] = useState(null);
  const [editing, setEditing] = useState(false);
  const [showActionsMenu, setShowActionsMenu] = useState(false);
  const [form, setForm] = useState({ name: "", subject: "", body: "", case_studies: [] });

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/email-templates/${templateId}`);
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to load template.");
      setTemplate(data.template || null);
      setForm({
        name: data.template?.name || "",
        subject: data.template?.subject || "",
        body: data.template?.body || "",
        case_studies: Array.isArray(data.template?.case_studies) ? data.template.case_studies : [],
      });
    } catch (e) {
      setError(e?.message || "Failed to load template.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (templateId) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId]);

  const onSave = async () => {
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const res = await fetch(`/api/email-templates/${templateId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to update template.");
      setTemplate(data.template);
      setEditing(false);
      setSuccess("Template updated.");
    } catch (e) {
      setError(e?.message || "Failed to update template.");
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    const ok = window.confirm(`Delete template "${template?.name}"?`);
    if (!ok) return;
    setError("");
    try {
      const res = await fetch(`/api/email-templates/${templateId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to delete template.");
      router.push("/email-templates");
    } catch (e) {
      setError(e?.message || "Failed to delete template.");
    }
  };

  const copyBody = async () => {
    try {
      await navigator.clipboard.writeText(template?.body || "");
      setSuccess("Email body copied.");
    } catch {
      setError("Failed to copy.");
    }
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
    } catch (e) {
      setError(e?.message || "Failed to attach files.");
    } finally {
      event.target.value = "";
    }
  };

  const removeAttachment = (index) => {
    setForm((prev) => ({
      ...prev,
      case_studies: (prev.case_studies || []).filter((_, idx) => idx !== index),
    }));
  };

  const attachmentRows = (editing ? form.case_studies : template?.case_studies) || [];

  return (
    <ObjectDetailLayout
      header={
        <section className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0176d3] text-white">
                <Mail size={15} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Email Template</span>
                  {template?.auto_number ? (
                    <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3]">
                      {template.auto_number}
                    </span>
                  ) : null}
                  {template?.status ? (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#2e844a]">
                      {template.status}
                    </span>
                  ) : null}
                </div>
                <h1 className="mt-0.5 truncate text-sm font-bold text-[#032d60]" title={template?.name || "Email Template Detail"}>
                  {template?.name || "Email Template Detail"}
                </h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                onClick={() => router.push("/email-templates")}
                className="rounded-full border border-[#747474] bg-white px-3 py-1 text-xs font-semibold text-[#0176d3] hover:bg-[#f3f3f3]"
              >
                Back to List
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowActionsMenu((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0176d3] px-3 py-1 text-xs font-semibold text-white hover:bg-[#014486]"
                >
                  Actions
                  <ChevronDown size={13} />
                </button>
                {showActionsMenu ? (
                  <div className="absolute right-0 top-9 z-20 w-40 rounded-lg border border-[#dddbda] bg-white p-1 shadow-lg">
                    <button
                      onClick={() => {
                        setShowActionsMenu(false);
                        setEditing(true);
                        setRecordTab("details");
                      }}
                      className="inline-flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-[#181818] hover:bg-[#eef4ff] hover:text-[#0176d3]"
                    >
                      <PencilLine size={13} />
                      Edit
                    </button>
                    <button
                      onClick={() => {
                        setShowActionsMenu(false);
                        onDelete();
                      }}
                      className="inline-flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-[#ba0517] hover:bg-red-50"
                    >
                      <Trash2 size={13} />
                      Delete
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {loading ? <p className="mt-3 text-xs text-[#706e6b]">Loading...</p> : null}
          {error ? (
            <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#ba0517]">{error}</div>
          ) : null}
          {success ? (
            <div className="mt-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-[#2e844a]">
              {success}
            </div>
          ) : null}
        </section>
      }
      left={
        !loading && template ? (
          <LightningRecordTabs
            activeTab={recordTab}
            onChange={setRecordTab}
            tabs={[
              {
                id: "details",
                label: "Template Details",
                icon: FileText,
                content: (
                  <div className="space-y-3">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">
                      Template Name
                      {editing ? (
                        <input
                          value={form.name}
                          onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                          className="mt-1 w-full rounded-md border border-[#c9c9c9] px-3 py-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                        />
                      ) : (
                        <p className="mt-1 text-sm font-semibold text-[#181818]">{template.name}</p>
                      )}
                    </label>

                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">
                      Subject
                      {editing ? (
                        <input
                          value={form.subject}
                          onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))}
                          className="mt-1 w-full rounded-md border border-[#c9c9c9] px-3 py-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                        />
                      ) : (
                        <p className="mt-1 text-xs font-medium text-[#181818]">{template.subject || "-"}</p>
                      )}
                    </label>

                    <div className="block">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">Email Body</span>
                        {!editing ? (
                          <button
                            onClick={copyBody}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#747474] bg-white px-3 py-1 text-[11px] font-semibold text-[#0176d3] hover:bg-[#f3f3f3]"
                          >
                            <Copy size={12} />
                            Copy Body
                          </button>
                        ) : null}
                      </div>
                      {editing ? (
                        <textarea
                          rows={10}
                          value={form.body}
                          onChange={(e) => setForm((p) => ({ ...p, body: e.target.value }))}
                          className="mt-1 w-full rounded-md border border-[#c9c9c9] px-3 py-2 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
                        />
                      ) : (
                        <pre className="mt-1 max-h-[380px] overflow-auto whitespace-pre-wrap rounded-md border border-[#dddbda] bg-[#fafaf9] p-3 text-xs text-[#181818]">
                          {template.body}
                        </pre>
                      )}
                    </div>

                    {editing ? (
                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">
                          Upload Attachment
                          <input
                            type="file"
                            accept=".pdf,.doc,.docx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                            multiple
                            onChange={onAttachmentFiles}
                            className="mt-1 w-full rounded-md border border-[#c9c9c9] px-3 py-1.5 text-xs file:mr-3 file:rounded-full file:border-0 file:bg-[#eef4ff] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[#0176d3]"
                          />
                        </label>
                        <div className="mt-3 flex justify-end gap-2 border-t border-[#f3f3f3] pt-3">
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(false);
                              setForm({
                                name: template?.name || "",
                                subject: template?.subject || "",
                                body: template?.body || "",
                                case_studies: Array.isArray(template?.case_studies) ? template.case_studies : [],
                              });
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#747474] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#444444] hover:bg-[#f3f3f3]"
                          >
                            <X size={13} />
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={onSave}
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#0176d3] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#014486] disabled:opacity-50"
                          >
                            <Save size={13} />
                            {saving ? "Saving..." : "Save"}
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ),
              },
              {
                id: "attachments",
                label: "Attachments",
                icon: Paperclip,
                count: attachmentRows.length,
                content: (
                  <ChildRecordsTable
                    title="Attachments & Case Studies"
                    count={attachmentRows.length}
                    columns={[
                      {
                        key: "index",
                        label: "No.",
                        render: (row) => (
                          <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3]">
                            ATT-{String(row.idx + 1).padStart(2, "0")}
                          </span>
                        ),
                      },
                      {
                        key: "name",
                        label: "File Name",
                        render: (row) =>
                          row.dataUrl ? (
                            <a
                              href={row.dataUrl}
                              download={row.name}
                              className="inline-flex items-center gap-1 font-semibold text-[#0176d3] hover:underline"
                            >
                              <Download size={12} />
                              {row.name}
                            </a>
                          ) : (
                            <span className="font-medium text-[#181818]">{row.name}</span>
                          ),
                      },
                      {
                        key: "type",
                        label: "File Type",
                        render: (row) => <span className="text-xs text-[#444444]">{row.type || "Document"}</span>,
                      },
                      {
                        key: "size",
                        label: "Size",
                        render: (row) => (
                          <span className="text-xs text-[#444444]">
                            {row.size ? `${Math.round(row.size / 1024)} KB` : "—"}
                          </span>
                        ),
                      },
                      ...(editing
                        ? [
                            {
                              key: "actions",
                              label: "Actions",
                              render: (row) => (
                                <button
                                  type="button"
                                  onClick={() => removeAttachment(row.idx)}
                                  className="rounded border border-[#dddbda] px-2 py-0.5 text-[11px] font-semibold text-[#ba0517] hover:bg-red-50"
                                >
                                  Remove
                                </button>
                              ),
                            },
                          ]
                        : []),
                    ]}
                    rows={attachmentRows.map((file, idx) => ({ ...file, idx, key: `${file.name}-${idx}` }))}
                    emptyText="No attachments added to this template."
                  />
                ),
              },
              {
                id: "preview",
                label: "Email Preview",
                icon: Eye,
                content: (
                  <div className="space-y-3">
                    <div className="rounded-md border border-[#dddbda] bg-[#fafaf9] p-3">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Subject Line</span>
                      <p className="mt-1 text-sm font-bold text-[#032d60]">{form.subject || template.subject || "(No subject)"}</p>
                    </div>
                    <div className="rounded-md border border-[#dddbda] bg-white p-4">
                      <div className="whitespace-pre-wrap text-xs leading-6 text-[#181818]">
                        {form.body || template.body || "No email content."}
                      </div>
                      {attachmentRows.length > 0 ? (
                        <div className="mt-4 border-t border-[#f3f3f3] pt-3">
                          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">Attached Files</p>
                          <div className="flex flex-wrap gap-1.5">
                            {attachmentRows.map((f, idx) => (
                              <span key={`${f.name}-${idx}`} className="inline-flex items-center gap-1 rounded border border-[#dddbda] bg-[#fafaf9] px-2 py-0.5 text-[11px] text-[#444444]">
                                <Paperclip size={11} className="text-[#0176d3]" />
                                {f.name}
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ),
              },
            ]}
          />
        ) : null
      }
      right={
        !loading && template ? (
          <MiscInfoCard
            title="Miscellaneous & Parent Lookup"
            autoNumber={template.auto_number || "ET-001"}
            autoNumberLabel="Template Number"
            createdAt={template.created_at}
          >
            <ParentLookupCard
              label="Parent Library"
              title="Email Templates"
              sublabel="Reusable marketing templates"
              href="/email-templates"
            />
            <ParentLookupCard
              label="Used In"
              title="Create & Post Composer"
              href="/create-post"
            />
            <div className="flex items-center justify-between pt-1 text-xs">
              <span className="font-medium text-[#706e6b]">Attachments</span>
              <span className="font-semibold text-[#181818]">{attachmentRows.length}</span>
            </div>
          </MiscInfoCard>
        ) : null
      }
    />
  );
}
