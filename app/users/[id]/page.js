"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ClipboardList, FileText, Users } from "lucide-react";
import {
  ChildRecordsTable,
  LightningRecordTabs,
  MiscInfoCard,
  ObjectDetailLayout,
  ParentLookupCard,
} from "../../../components/salesforce/ObjectPrimitives";
import { formatDateOnlyIST, formatDateTimeIST } from "../../../lib/objectUtils";

export default function UserDetailPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const userId = String(params?.id || "");
  const editRequested = searchParams.get("edit") === "1";
  const [loading, setLoading] = useState(true);
  const [recordTab, setRecordTab] = useState("details");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [user, setUser] = useState(null);
  const [sessionUser, setSessionUser] = useState(null);
  const [assignedTasks, setAssignedTasks] = useState([]);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", role: "User", status: "Active", is_manager: false, password: "" });
  const canSelfEdit = !!sessionUser?.id && String(sessionUser.id) === String(userId);
  const canManageUser = !!sessionUser?.is_admin;
  const canEditProfile = canManageUser || canSelfEdit;

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const sessionRes = await fetch("/api/auth/session");
        const sessionData = await sessionRes.json();
        if (!sessionRes.ok || !sessionData?.user) return;
        setSessionUser(sessionData.user);

        const res = await fetch(`/api/users/${userId}`);
        const data = await res.json();
        if (!res.ok || data?.error) throw new Error(data?.error || "Failed to load user.");
        setUser(data.user || null);
        setForm({
          name: data.user?.name || "",
          email: data.user?.email || "",
          role: data.user?.is_admin ? "Admin" : "User",
          status: data.user?.status || "Active",
          is_manager: Boolean(data.user?.is_manager),
          password: "",
        });
        try {
          const tasksRes = await fetch(`/api/tasks?userId=${encodeURIComponent(userId)}&sortBy=created_at&sortOrder=desc`);
          const tasksData = await tasksRes.json();
          if (tasksRes.ok && Array.isArray(tasksData?.tasks)) {
            setAssignedTasks(tasksData.tasks);
          }
        } catch {
          // non-critical
        }
      } catch (e) {
        setError(e?.message || "Failed to load user.");
      } finally {
        setLoading(false);
      }
    };
    if (userId) load();
  }, [router, userId]);

  useEffect(() => {
    if (!loading && user && editRequested && canEditProfile) {
      setEditing(true);
    }
  }, [loading, user, editRequested, canEditProfile]);

  const onSave = async () => {
    setError("");
    setSuccess("");
    try {
      const payload = canManageUser
        ? form
        : {
            name: form.name,
            email: form.email,
            password: form.password,
          };
      const res = await fetch(`/api/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to update user.");
      setUser(data.user);
      setEditing(false);
      setSuccess("User updated.");
    } catch (e) {
      setError(e?.message || "Failed to update user.");
    }
  };

  const onDelete = async () => {
    const ok = window.confirm(`Delete user "${user?.name}"?`);
    if (!ok) return;
    setError("");
    setSuccess("");
    try {
      const res = await fetch(`/api/users/${userId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to delete user.");
      router.push("/users");
    } catch (e) {
      setError(e?.message || "Failed to delete user.");
    }
  };

  const switchAsUser = async () => {
    setError("");
    setSuccess("");
    try {
      const res = await fetch("/api/auth/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to login as user.");
      window.location.href = "/dashboard";
    } catch (e) {
      setError(e?.message || "Failed to login as user.");
    }
  };

  return (
    <ObjectDetailLayout
      header={
        <section className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0176d3] text-white">
                <Users size={15} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#706e6b]">User</span>
                  {user?.auto_number ? (
                    <span className="rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3]">
                      {user.auto_number}
                    </span>
                  ) : null}
                  {user ? (
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        (user.status || "Active") === "Active"
                          ? "border-emerald-200 bg-emerald-50 text-[#2e844a]"
                          : user.status === "Pending"
                          ? "border-amber-200 bg-amber-50 text-[#dd7a01]"
                          : "border-red-200 bg-red-50 text-[#ba0517]"
                      }`}
                    >
                      {user.status || "Active"}
                    </span>
                  ) : null}
                </div>
                <h1 className="mt-0.5 truncate text-sm font-bold text-[#032d60]" title={user?.name || "User Details"}>
                  {user?.name || "User Details"}
                </h1>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {sessionUser?.is_admin ? (
                <button
                  onClick={() => router.push("/users")}
                  className="rounded-full border border-[#747474] bg-white px-3 py-1 text-xs font-semibold text-[#0176d3] hover:bg-[#f3f3f3]"
                >
                  Back to Users
                </button>
              ) : null}
              {canEditProfile && !editing ? (
                <button
                  onClick={() => {
                    setEditing(true);
                    setRecordTab("details");
                  }}
                  className="rounded-full border border-[#747474] bg-white px-3 py-1 text-xs font-semibold text-[#0176d3] hover:bg-[#f3f3f3]"
                >
                  Edit
                </button>
              ) : null}
              {canEditProfile && !editing && canManageUser ? (
                <>
                  <button
                    onClick={onDelete}
                    className="rounded-full border border-red-300 bg-white px-3 py-1 text-xs font-semibold text-[#ba0517] hover:bg-red-50"
                  >
                    Delete
                  </button>
                  <button
                    onClick={switchAsUser}
                    disabled={user?.is_admin}
                    className="rounded-full bg-[#0176d3] px-3 py-1 text-xs font-semibold text-white hover:bg-[#014486] disabled:opacity-50"
                  >
                    Login As User
                  </button>
                </>
              ) : null}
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
        !loading && user ? (
          <LightningRecordTabs
            activeTab={recordTab}
            onChange={setRecordTab}
            tabs={[
              {
                id: "details",
                label: "User Details",
                icon: FileText,
                content: (
                  <div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">Name</p>
                        {editing ? (
                          <input
                            value={form.name}
                            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                            className="mt-1 w-full rounded-md border border-[#c9c9c9] px-3 py-1.5 text-xs"
                          />
                        ) : (
                          <p className="mt-1 text-xs font-semibold text-[#181818]">{user.name}</p>
                        )}
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">Email</p>
                        {editing ? (
                          <input
                            value={form.email}
                            onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                            className="mt-1 w-full rounded-md border border-[#c9c9c9] px-3 py-1.5 text-xs"
                          />
                        ) : (
                          <p className="mt-1 text-xs text-[#181818]">{user.email}</p>
                        )}
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">Role</p>
                        {editing && canManageUser ? (
                          <select
                            value={form.role}
                            onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                            className="mt-1 w-full rounded-md border border-[#c9c9c9] bg-white px-3 py-1.5 text-xs"
                          >
                            <option value="User">User</option>
                            <option value="Admin">Admin</option>
                          </select>
                        ) : (
                          <p className="mt-1 text-xs text-[#181818]">{user.is_admin ? "Admin" : "User"}</p>
                        )}
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">Status</p>
                        {editing && canManageUser ? (
                          <select
                            value={form.status}
                            onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                            className="mt-1 w-full rounded-md border border-[#c9c9c9] bg-white px-3 py-1.5 text-xs"
                          >
                            <option value="Active">Active</option>
                            <option value="Pending">Pending</option>
                            <option value="Rejected">Rejected</option>
                          </select>
                        ) : (
                          <p className="mt-1 text-xs text-[#181818]">{user.status || "Active"}</p>
                        )}
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">isManager</p>
                        {editing && canManageUser ? (
                          <label className="mt-1.5 inline-flex cursor-pointer items-center gap-2 text-xs text-[#181818]">
                            <input
                              type="checkbox"
                              checked={Boolean(form.is_manager)}
                              onChange={(e) => setForm((p) => ({ ...p, is_manager: e.target.checked }))}
                              className="h-4 w-4 cursor-pointer accent-[#0176d3]"
                            />
                            <span>Approval Manager (Post for Approval access)</span>
                          </label>
                        ) : (
                          <label className="mt-1.5 inline-flex items-center gap-2 text-xs text-[#181818]">
                            <input
                              type="checkbox"
                              checked={Boolean(user.is_manager)}
                              readOnly
                              disabled
                              className="h-4 w-4 accent-[#0176d3]"
                            />
                            <span className={user.is_manager ? "font-semibold text-[#0176d3]" : "text-[#706e6b]"}>
                              {user.is_manager ? "Yes (Manager)" : "No"}
                            </span>
                          </label>
                        )}
                      </div>
                      {editing ? (
                        <div className="sm:col-span-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#706e6b]">New Password</p>
                          <input
                            type="password"
                            minLength={8}
                            value={form.password}
                            onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                            className="mt-1 w-full rounded-md border border-[#c9c9c9] px-3 py-1.5 text-xs"
                          />
                        </div>
                      ) : null}
                    </div>

                    {editing && canEditProfile ? (
                      <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[#f3f3f3] pt-3">
                        <button
                          onClick={() => setEditing(false)}
                          className="rounded-full border border-[#747474] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#444444]"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={onSave}
                          className="rounded-full bg-[#0176d3] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#014486]"
                        >
                          Save
                        </button>
                      </div>
                    ) : null}
                  </div>
                ),
              },
              {
                id: "tasks",
                label: "Assigned Tasks",
                icon: ClipboardList,
                count: assignedTasks.length,
                content: (
                  <ChildRecordsTable
                    title="Assigned Tasks"
                    count={assignedTasks.length}
                    columns={[
                      {
                        key: "title",
                        label: "Task Title",
                        render: (t) => (
                          <Link
                            href={`/tasks/${encodeURIComponent(t.id)}`}
                            className="font-semibold text-[#0176d3] hover:underline"
                          >
                            {t.title}
                          </Link>
                        ),
                      },
                      {
                        key: "created_at",
                        label: "Created Date",
                        render: (t) => <span className="whitespace-nowrap text-xs text-[#444444]">{formatDateTimeIST(t.created_at)}</span>,
                      },
                      {
                        key: "status",
                        label: "Status",
                        render: (t) => (
                          <span className="rounded-full border border-[#dddbda] bg-[#fafaf9] px-2 py-0.5 text-[11px] font-semibold text-[#181818]">
                            {t.status || "To Do"}
                          </span>
                        ),
                      },
                      {
                        key: "auto_number",
                        label: "Task No.",
                        render: (t) => (
                          <Link
                            href={`/tasks/${encodeURIComponent(t.id)}`}
                            className="inline-block rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                          >
                            {t.auto_number || "TSK-001"}
                          </Link>
                        ),
                      },
                      {
                        key: "priority",
                        label: "Priority",
                        render: (t) => <span className="text-xs text-[#444444]">{t.priority || "Medium"}</span>,
                      },
                      {
                        key: "due_date",
                        label: "Due Date",
                        render: (t) => <span className="text-xs text-[#444444]">{formatDateOnlyIST(t.due_date)}</span>,
                      },
                    ]}
                    rows={assignedTasks.map((t) => ({ ...t, key: t.id }))}
                    emptyText="No tasks assigned to this user."
                  />
                ),
              },
            ]}
          />
        ) : null
      }
      right={
        !loading && user ? (
          <MiscInfoCard
            title="Record Information"
            autoNumber={user.auto_number || "USR-001"}
            autoNumberLabel="User Number"
            createdAt={user.created_at}
          >
            <ParentLookupCard
              label="Parent Organization"
              title={user.company || "Workspace"}
              sublabel={`Role: ${user.is_admin ? "Admin" : "User"}`}
              href={sessionUser?.is_admin ? "/users" : "/my-profile"}
            />
            <ParentLookupCard
              label="Audit History"
              title="Open User Audit Record"
              href={`/audit-trail?userId=${encodeURIComponent(user.id)}`}
            />
            <div className="flex items-center justify-between pt-1 text-xs">
              <span className="font-medium text-[#706e6b]">Assigned Tasks</span>
              <span className="font-semibold text-[#181818]">{assignedTasks.length}</span>
            </div>
          </MiscInfoCard>
        ) : null
      }
    />
  );
}
