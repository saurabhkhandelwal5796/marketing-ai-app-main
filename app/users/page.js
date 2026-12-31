"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Pencil, Trash2, UserPlus, Search, Users } from "lucide-react";
import { getCurrentSessionId, getCurrentUserId } from "../../lib/getCurrentUserId";
import { getClientSession } from "../../lib/sessionClient";
import SortableHeader from "../../components/SortableHeader";
import { ConfirmDialog, ExportButton, KanbanBoard, SelectionActionBar, TableSkeleton, ViewModeToggle } from "../../components/salesforce/ObjectPrimitives";
import { downloadCsvFile, formatDateTimeIST } from "../../lib/objectUtils";


function buildUserEditDetails(originalUser, nextForm) {
  if (!originalUser) return "User details updated.";
  const updates = [];
  const nextName = String(nextForm?.name || "").trim();
  const nextEmail = String(nextForm?.email || "").trim();
  const nextIsAdmin = String(nextForm?.role || "User") === "Admin";
  const nextStatus = String(nextForm?.status || "Active");
  const passwordChanged = String(nextForm?.password || "").trim().length > 0;

  if (nextName && nextName !== String(originalUser?.name || "").trim()) {
    updates.push(`name "${originalUser?.name || "-"}" -> "${nextName}"`);
  }
  if (nextEmail && nextEmail !== String(originalUser?.email || "").trim()) {
    updates.push(`email "${originalUser?.email || "-"}" -> "${nextEmail}"`);
  }
  if (nextIsAdmin !== !!originalUser?.is_admin) {
    updates.push(`role ${originalUser?.is_admin ? "Admin" : "User"} -> ${nextIsAdmin ? "Admin" : "User"}`);
  }
  if (nextStatus !== String(originalUser?.status || "Active")) {
    updates.push(`status ${String(originalUser?.status || "Active")} -> ${nextStatus}`);
  }
  if (passwordChanged) updates.push("password updated");

  return updates.length ? `Updated user fields: ${updates.join(", ")}` : "Opened user edit and saved without field changes.";
}

export default function UsersPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [users, setUsers] = useState([]);
  const [sessionUser, setSessionUser] = useState(null);
  const [toast, setToast] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [showRequests, setShowRequests] = useState(false);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestsError, setRequestsError] = useState("");
  const [pendingUsers, setPendingUsers] = useState([]);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "User",
    status: "Active",
    is_manager: false,
  });
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 10, total: 0 });
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");

  const [openActionMenu, setOpenActionMenu] = useState(null);
  const actionMenuRef = useRef(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const selectAllRef = useRef(null);
  const [viewMode, setViewMode] = useState("list"); // list | kanban

  const onSort = (key) => {
    setOpenActionMenu(null);
    if (sortBy === key) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortOrder("asc");
    }
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!openActionMenu) return undefined;
    const close = (e) => {
      if (e?.type === "mousedown") {
        const target = e.target;
        if (actionMenuRef.current?.contains(target)) return;
        if (target?.closest?.("[data-action-menu-trigger='true']")) return;
      } else if (e?.type === "scroll" && actionMenuRef.current?.contains(e?.target)) {
        return;
      }
      setOpenActionMenu(null);
    };
    document.addEventListener("mousedown", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [openActionMenu]);

  useEffect(() => {
    const visibleSet = new Set(users.map((u) => u.id));
    setSelectedIds((prev) => prev.filter((id) => visibleSet.has(id)));
  }, [users]);

  const allSelected = useMemo(
    () => users.length > 0 && users.every((u) => selectedIds.includes(u.id)),
    [users, selectedIds]
  );

  const someSelected = useMemo(
    () => users.some((u) => selectedIds.includes(u.id)) && !allSelected,
    [users, selectedIds, allSelected]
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
    setSelectedIds(users.map((u) => u.id));
  };

  const load = async (overrides = {}) => {
    const params = new URLSearchParams({
      search: overrides.search ?? search,
      role: overrides.role ?? roleFilter,
      status: overrides.status ?? statusFilter,
      page: String(overrides.page ?? page),
      pageSize: String(pageSize),
      sortBy: overrides.sortBy ?? sortBy,
      sortOrder: overrides.sortOrder ?? sortOrder,
    });
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/users?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to load users.");
      setUsers(Array.isArray(data.users) ? data.users : []);
      setPagination(data.pagination || { page: 1, pageSize, total: 0 });
    } catch (e) {
      setError(e?.message || "Failed to load users.");
    } finally {
      setLoading(false);
    }
  };

  const loadPendingRequests = async () => {
    setRequestsLoading(true);
    setRequestsError("");
    try {
      const params = new URLSearchParams({ status: "Pending", page: "1", pageSize: "100" });
      const res = await fetch(`/api/users?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to load pending requests.");
      setPendingUsers(Array.isArray(data.users) ? data.users : []);
    } catch (e) {
      setRequestsError(e?.message || "Failed to load pending requests.");
      setPendingUsers([]);
    } finally {
      setRequestsLoading(false);
    }
  };

  useEffect(() => {
    const loadSession = async () => {
      try {
        const user = await getClientSession();
        if (!user) return;
        setSessionUser(user);
        if (!user.is_admin) {
          router.replace("/campaigns");
          return;
        }
      } catch {
        setError("Failed to initialize users.");
      }
    };
    loadSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
              page_name: "Users",
              time_spent_ms: timeSpent,
              details: `Spent ${Math.round(timeSpent / 1000)} seconds on Users page`,
              session_id: getCurrentSessionId(),
            }),
          }).catch(() => {});
        })();
      }
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(1);
      setDebouncedSearch(search);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!sessionUser?.is_admin) return;
    load({
      page,
      sortBy,
      sortOrder,
      search: debouncedSearch,
      role: roleFilter,
      status: statusFilter,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionUser?.is_admin, page, sortBy, sortOrder, debouncedSearch, roleFilter, statusFilter]);

  const openCreateForm = () => {
    setError("");
    setEditingUser(null);
    setForm({ name: "", email: "", password: "", role: "User", status: "Active", is_manager: false });
    setShowForm(true);
  };

  const openEditForm = (user) => {
    setError("");
    setEditingUser(user);
    setForm({
      name: user.name || "",
      email: user.email || "",
      password: "",
      role: user.is_admin ? "Admin" : "User",
      status: user.status || "Active",
      is_manager: Boolean(user.is_manager),
    });
    setShowForm(true);
  };

  const switchAsUser = async (u) => {
    if (!u?.id) return;
    setError("");
    setSuccess("");
    try {
      const res = await fetch("/api/auth/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: u.id }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to login as user.");
      window.location.href = "/dashboard";
    } catch (e) {
      setError(e?.message || "Failed to login as user.");
    }
  };
  



  const updateUserStatus = async (u, newStatus) => {
    setUsers((prev) => prev.map((user) => (user.id === u.id ? { ...user, status: newStatus } : user)));
    try {
      const res = await fetch(`/api/users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to update status.");
    } catch (e) {
      setUsers((prev) => prev.map((user) => (user.id === u.id ? { ...user, status: u.status } : user)));
      setError(e?.message || "Failed to update status.");
    }
  };

  const approvePending = (u) => {
    if (!u?.id) return;
    setConfirmState({
      mode: "approve",
      user: u,
      title: "Approve User Request",
      message: `Approve "${u.name}"? They will immediately gain active access.`,
      confirmLabel: "Approve",
      tone: "primary",
    });
  };

  const rejectPending = (u) => {
    if (!u?.id) return;
    setConfirmState({
      mode: "reject",
      user: u,
      title: "Reject User Request",
      message: `Reject "${u.name}"? This removes their pending request.`,
      confirmLabel: "Reject",
      tone: "danger",
    });
  };

  const onOpenUser = (u) => {
    if (!u?.id) return;
    router.push(`/users/${u.id}`);
  };

  const onSave = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      const payload = { ...form };
      const originalUser = editingUser
        ? {
            name: editingUser.name || "",
            email: editingUser.email || "",
            is_admin: !!editingUser.is_admin,
            status: editingUser.status || "Active",
          }
        : null;
      const res = editingUser
        ? await fetch(`/api/users/${editingUser.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch("/api/users", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || "Failed to save user.");
      setSuccess(editingUser ? "User updated." : "User created.");
      const currentUserId = await getCurrentUserId();
      const actionName = editingUser ? "Edited User" : "Created New User";
      const details = editingUser
        ? buildUserEditDetails(originalUser, payload)
        : `Created user ${String(form.name || "").trim()} (${String(form.email || "").trim()}) with role ${String(form.role || "User")} and status ${String(form.status || "Active")}`;
      fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: currentUserId || "anonymous",
          event_type: "action",
          page_name: "Users",
          action_name: actionName,
          details,
          session_id: getCurrentSessionId(),
        }),
      }).catch(() => {});
      setShowForm(false);
      setEditingUser(null);
      load({ page: 1 });
      setPage(1);
    } catch (e2) {
      setError(e2?.message || "Failed to save user.");
    } finally {
      setSubmitting(false);
    }
  };

  const onDelete = (u) => {
    if (!u?.id) return;
    setConfirmState({
      mode: "delete",
      user: u,
      title: "Delete User",
      message: `Are you sure you want to delete user "${u.name}"?`,
      confirmLabel: "Delete",
      tone: "danger",
    });
  };

  const handleExport = () => {
    const source = selectedIds.length ? users.filter((u) => selectedIds.includes(u.id)) : users;
    if (!source.length) return;
    downloadCsvFile({
      filename: `users-${new Date().toISOString().slice(0, 10)}.csv`,
      headers: ["User No.", "Name", "Created Date", "Status", "Email", "Role", "isManager"],
      rows: source.map((u, idx) => [
        u.auto_number || `USR-${String(idx + 1).padStart(3, "0")}`,
        u.name || "",
        formatDateTimeIST(u.created_at),
        u.status || "Active",
        u.email || "",
        u.is_admin ? "Admin" : "User",
        u.is_manager ? "Yes" : "No",
      ]),
    });
  };

  const onDeleteSelected = () => {
    if (!selectedIds.length) return;
    setConfirmState({
      mode: "bulk_delete",
      ids: [...selectedIds],
      title: "Delete Selected Users",
      message: `Delete ${selectedIds.length} selected user${selectedIds.length === 1 ? "" : "s"}? This action cannot be undone.`,
      confirmLabel: "Delete Selected",
      tone: "danger",
    });
  };

  const handleConfirmAction = async () => {
    if (!confirmState) return;
    setConfirmLoading(true);
    setError("");
    setSuccess("");
    try {
      if (confirmState.mode === "approve" && confirmState.user) {
        const u = confirmState.user;
        await updateUserStatus(u, "Active");
        setPendingUsers((prev) => prev.filter((x) => x.id !== u.id));
        setToast("User approved successfully");
      } else if (confirmState.mode === "reject" && confirmState.user) {
        const u = confirmState.user;
        const res = await fetch(`/api/users/${u.id}`, { method: "DELETE" });
        const data = await res.json();
        if (!res.ok || data?.error) throw new Error(data?.error || "Failed to reject user.");
        setPendingUsers((prev) => prev.filter((x) => x.id !== u.id));
        setToast("User rejected successfully");
      } else if (confirmState.mode === "delete" && confirmState.user) {
        const u = confirmState.user;
        const res = await fetch(`/api/users/${u.id}`, { method: "DELETE" });
        const data = await res.json();
        if (!res.ok || data?.error) throw new Error(data?.error || "Failed to delete user.");
        setSuccess("User deleted.");
        load({ page });
      } else if (confirmState.mode === "bulk_delete" && confirmState.ids?.length) {
        for (const id of confirmState.ids) {
          const res = await fetch(`/api/users/${id}`, { method: "DELETE" });
          const data = await res.json();
          if (!res.ok || data?.error) throw new Error(data?.error || "Failed to delete selected users.");
        }
        setSelectedIds([]);
        setSuccess(`${confirmState.ids.length} user(s) deleted.`);
        load({ page });
      }
      setConfirmState(null);
    } catch (e) {
      setError(e?.message || "Action failed.");
      setConfirmState(null);
    } finally {
      setConfirmLoading(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil((pagination.total || 0) / pageSize));

  return (
    <main className="min-h-full space-y-3 bg-[#f3f3f3] p-4">
      {toast ? (
        <div className="fixed right-4 top-4 z-[200] w-[min(420px,calc(100vw-2rem))] rounded-lg border border-[#dddbda] bg-white px-4 py-3 text-xs text-[#181818] shadow-lg">
          <div className="flex items-start justify-between gap-3">
            <p className="font-medium leading-snug">{toast}</p>
            <button
              type="button"
              onClick={() => setToast("")}
              className="shrink-0 rounded px-2 py-0.5 text-xs font-semibold text-[#0176d3] hover:bg-[#eef4ff]"
            >
              Close
            </button>
          </div>
        </div>
      ) : null}
      {/* HEADER */}
      <section className="rounded-lg border border-[#dddbda] bg-white px-3 py-2 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0176d3] text-white">
              <Users size={15} />
            </div>
            <h1 className="text-sm font-bold text-[#032d60]">User Management</h1>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <ViewModeToggle view={viewMode} onChange={setViewMode} />
            <ExportButton
              onClick={handleExport}
              disabled={users.length === 0}
              label={selectedIds.length ? `Export (${selectedIds.length})` : "Export"}
            />
            <button
              onClick={async () => {
                setShowRequests(true);
                await loadPendingRequests();
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#747474] bg-white px-3 text-xs font-semibold text-[#0176d3] transition hover:bg-[#f3f3f3]"
            >
              <Users size={12} />
              User Requests
              {pendingUsers.length > 0 ? (
                <span className="rounded-full bg-[#eef4ff] px-1.5 py-0.5 text-[10px] font-bold text-[#0176d3]">
                  {pendingUsers.length}
                </span>
              ) : null}
            </button>
            <button
              onClick={openCreateForm}
              className="inline-flex h-8 items-center rounded-full bg-[#0176d3] px-3.5 text-xs font-semibold text-white transition hover:bg-[#014486]"
            >
              New
            </button>
          </div>
        </div>
      </section>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#ba0517]">{error}</div>
      ) : null}
      {success ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-[#2e844a]">{success}</div>
      ) : null}

      <section className="overflow-hidden rounded-lg border border-[#dddbda] bg-white shadow-2xs">
        
        {/* FILTER BAR */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#dddbda] bg-[#fafaf9] px-3 py-2">
          <div className="relative min-w-[240px] flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#706e6b]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or email..."
              className="h-8 w-full rounded-md border border-[#c9c9c9] bg-white pl-8 pr-3 text-xs text-[#181818] outline-none focus:border-[#0176d3]"
            />
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs font-medium text-[#181818] outline-none focus:border-[#0176d3]"
            >
              <option value="all">All Roles</option>
              <option value="Admin">Admin</option>
              <option value="User">User</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-md border border-[#c9c9c9] bg-white px-2.5 text-xs font-medium text-[#181818] outline-none focus:border-[#0176d3]"
            >
              <option value="all">All Status</option>
              <option value="Active">Active</option>
              <option value="Pending">Pending</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
        </div>

        {/* TABLE / KANBAN */}
        {loading ? (
          <div className="p-3">
            <TableSkeleton rows={5} cols={8} />
          </div>
        ) : users.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#eef4ff] text-[#0176d3]">
              <Users size={24} />
            </div>
            <h3 className="text-sm font-semibold text-[#181818]">No users found</h3>
            <p className="mt-1 text-xs text-[#706e6b]">We couldn&apos;t find any users matching your criteria.</p>
            <button
              onClick={openCreateForm}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#0176d3] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#014486]"
            >
              <UserPlus size={14} /> Add User
            </button>
          </div>
        ) : viewMode === "list" ? (
          <div className="overflow-x-auto">
            <table className="salesforce-table min-w-full">
              <thead>
                <tr>
                  <th className="w-10 text-center">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all users"
                      className="h-3.5 w-3.5 cursor-pointer accent-[#0176d3]"
                    />
                  </th>
                  <SortableHeader label="User No." sortKey="auto_number" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Name" sortKey="name" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Created Date" sortKey="created_at" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Status" sortKey="status" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Email" sortKey="email" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <SortableHeader label="Role" sortKey="is_admin" sortBy={sortBy} sortOrder={sortOrder} onSort={onSort} />
                  <th>isManager</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u, idx) => {
                  const status = u.status || "Active";
                  const statusStyles =
                    status === "Active"
                      ? "bg-emerald-50 text-[#2e844a] border-emerald-200"
                      : status === "Pending"
                      ? "bg-amber-50 text-[#dd7a01] border-amber-200"
                      : "bg-red-50 text-[#ba0517] border-red-200";
                  const isSelected = selectedIds.includes(u.id);
                  return (
                    <tr key={u.id} className={isSelected ? "bg-[#eef4ff]/60" : ""}>
                      <td className="w-10 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(u.id)}
                          aria-label={`Select ${u.name}`}
                          className="h-3.5 w-3.5 cursor-pointer accent-[#0176d3]"
                        />
                      </td>
                      <td onClick={(e) => e.stopPropagation()} className="whitespace-nowrap">
                        <Link
                          href={`/users/${u.id}`}
                          className="inline-block rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#0176d3] hover:underline"
                        >
                          {u.auto_number || `USR-${String(idx + 1).padStart(3, "0")}`}
                        </Link>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#eef4ff] text-xs font-bold text-[#0176d3]">
                            {(u.name || "U").charAt(0).toUpperCase()}
                          </div>
                          <Link
                            href={`/users/${u.id}`}
                            className="font-semibold text-[#0176d3] hover:underline"
                          >
                            {u.name}
                          </Link>
                        </div>
                      </td>
                      <td className="whitespace-nowrap text-xs text-[#444444]">
                        {formatDateTimeIST(u.created_at)}
                      </td>
                      <td>
                        <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusStyles}`}>
                          {status}
                        </span>
                      </td>
                      <td className="text-xs text-[#444444]">{u.email}</td>
                      <td>
                        <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${u.is_admin ? "bg-[#eef4ff] text-[#0176d3]" : "bg-[#f3f3f3] text-[#444444]"}`}>
                          {u.is_admin ? "Admin" : "User"}
                        </span>
                      </td>
                      <td>
                        <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs">
                          <input
                            type="checkbox"
                            checked={Boolean(u.is_manager)}
                            onChange={async (e) => {
                              const checked = e.target.checked;
                              setUsers((prev) => prev.map((row) => (row.id === u.id ? { ...row, is_manager: checked } : row)));
                              try {
                                const res = await fetch(`/api/users/${u.id}`, {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ is_manager: checked }),
                                });
                                const data = await res.json();
                                if (!res.ok || data?.error) throw new Error(data?.error || "Failed to update isManager.");
                              } catch (err) {
                                setUsers((prev) => prev.map((row) => (row.id === u.id ? { ...row, is_manager: !checked } : row)));
                                setError(err?.message || "Failed to update isManager.");
                              }
                            }}
                            className="h-3.5 w-3.5 cursor-pointer accent-[#0176d3]"
                            aria-label={`Toggle isManager for ${u.name}`}
                          />
                          <span className={u.is_manager ? "font-semibold text-[#0176d3]" : "text-[#706e6b]"}>
                            {u.is_manager ? "Manager" : "—"}
                          </span>
                        </label>
                      </td>
                      <td className="text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          data-action-menu-trigger="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (openActionMenu?.user?.id === u.id) {
                              setOpenActionMenu(null);
                              return;
                            }
                            const rect = e.currentTarget.getBoundingClientRect();
                            setOpenActionMenu({
                              user: u,
                              top: rect.bottom + 4,
                              right: Math.max(8, window.innerWidth - rect.right),
                            });
                          }}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition ${
                            openActionMenu?.user?.id === u.id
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
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-3">
            <KanbanBoard
              columns={["Active", "Pending", "Rejected"].map((st) => ({
                key: st,
                label: st,
                items: users.filter((u) => (u.status || "Active") === st),
              }))}
              emptyText="No users"
              renderCard={(u, idx) => (
                <article
                  key={u.id}
                  onClick={() => onOpenUser(u)}
                  className="cursor-pointer rounded-md border border-[#dddbda] bg-white p-3 shadow-2xs transition hover:border-[#0176d3]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/users/${u.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs font-semibold text-[#0176d3] hover:underline"
                    >
                      {u.name}
                    </Link>
                    <Link
                      href={`/users/${u.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="shrink-0 rounded bg-[#eef4ff] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#0176d3] hover:underline"
                    >
                      {u.auto_number || `USR-${String(idx + 1).padStart(3, "0")}`}
                    </Link>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-[#444444]">{u.email}</p>
                  <p className="mt-1 text-[11px] text-[#706e6b]">Created: {formatDateTimeIST(u.created_at)}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="rounded bg-[#f3f3f3] px-2 py-0.5 text-[10px] font-semibold text-[#444444]">
                      {u.is_admin ? "Admin" : "User"}
                    </span>
                  </div>
                </article>
              )}
            />
          </div>
        )}

        {/* PAGINATION */}
        {users.length > 0 && (
          <div className="flex flex-wrap items-center justify-between border-t border-slate-200 px-6 py-4">
            <p className="text-sm text-slate-600">
              Showing <span className="font-bold text-slate-900">page {pagination.page} of {totalPages}</span> ({pagination.total} users)
            </p>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:opacity-50 disabled:shadow-none"
              >
                Previous
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:opacity-50 disabled:shadow-none"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {/* CREATE / EDIT MODAL */}
      {showForm ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <form onSubmit={onSave} className="w-full max-w-lg space-y-5 rounded-2xl bg-white p-6 shadow-xl animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h3 className="text-lg font-bold text-slate-900">{editingUser ? "Edit User" : "Create User"}</h3>
              <button type="button" onClick={() => setShowForm(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-50 hover:text-slate-600">
                Close
              </button>
            </div>
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#ba0517]">
                {error}
              </div>
            ) : null}
            
            <div className="space-y-4">
              <label className="block text-sm font-medium text-slate-700">
                Full Name
                <input
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none transition-all focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Email
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none transition-all focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Password {editingUser && <span className="text-xs text-slate-400 font-normal">(Leave blank to keep current)</span>}
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                  required={!editingUser}
                  minLength={8}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none transition-all focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </label>
              <div className="grid grid-cols-2 gap-4">
                <label className="block text-sm font-medium text-slate-700">
                  Role
                  <select
                    value={form.role}
                    onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  >
                    <option value="User">User</option>
                    <option value="Admin">Admin</option>
                  </select>
                </label>
                <label className="block text-sm font-medium text-slate-700">
                  Status
                  <select
                    value={form.status}
                    onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  >
                    <option value="Active">Active</option>
                    <option value="Pending">Pending</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </label>
              </div>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={Boolean(form.is_manager)}
                  onChange={(e) => setForm((p) => ({ ...p, is_manager: e.target.checked }))}
                  className="mt-0.5 h-4 w-4 cursor-pointer accent-[#0176d3]"
                />
                <span>
                  <span className="block font-semibold text-slate-900">isManager</span>
                  <span className="block text-xs text-slate-500">
                    Grants access to the Post for Approval tab to approve or reject scheduled/published social posts.
                  </span>
                </span>
              </label>
            </div>

            <div className="flex gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="w-1/2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="w-1/2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-slate-800 disabled:opacity-50"
              >
                {submitting ? "Saving..." : editingUser ? "Update User" : "Create User"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* USER REQUESTS MODAL */}
      {showRequests ? (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">User Requests</h3>
                <p className="text-sm text-slate-500">Review pending signup requests.</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={loadPendingRequests}
                  disabled={requestsLoading}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Refresh
                </button>
                <button
                  onClick={() => setShowRequests(false)}
                  className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Close
                </button>
              </div>
            </div>

            {requestsError ? (
              <div className="px-6 pt-4">
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                  {requestsError}
                </div>
              </div>
            ) : null}

            <div className="max-h-[70vh] overflow-auto px-6 py-5">
              {requestsLoading ? (
                <div className="flex h-40 items-center justify-center text-sm font-medium text-slate-500">Loading requests...</div>
              ) : pendingUsers.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                    <Users size={32} />
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900">No pending user requests</h3>
                  <p className="mt-1 text-sm text-slate-500">No new signups are waiting for approval.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {pendingUsers.map((u) => (
                    <div
                      key={u.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-base font-bold text-slate-900">{u.name}</p>
                          <p className="mt-0.5 text-sm font-medium text-slate-600">{u.email}</p>
                        </div>
                        <span className="inline-flex items-center rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700 ring-1 ring-amber-200">
                          Pending
                        </span>
                      </div>

                      <div className="mt-4 space-y-2 text-sm">
                        <div className="flex items-center justify-between text-slate-600">
                          <span className="font-semibold">First Name</span>
                          <span className="font-medium">{u.first_name || "-"}</span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600">
                          <span className="font-semibold">Last Name</span>
                          <span className="font-medium">{u.last_name || "-"}</span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600">
                          <span className="font-semibold">Company</span>
                          <span className="font-medium">{u.company || "-"}</span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600">
                          <span className="font-semibold">Role</span>
                          <span className="font-medium">{u.role || "User"}</span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600">
                          <span className="font-semibold">Signup Date</span>
                          <span className="font-medium">
                            {u.created_at ? new Date(u.created_at).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "-"}
                          </span>
                        </div>
                      </div>

                      <div className="mt-5 flex gap-3">
                        <button
                          onClick={() => approvePending(u)}
                          className="flex-1 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => rejectPending(u)}
                          className="flex-1 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-100"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {openActionMenu?.user ? (
        <div
          ref={actionMenuRef}
          onMouseDown={(e) => {
            e.stopPropagation();
            e.nativeEvent?.stopImmediatePropagation?.();
          }}
          style={{
            top:
              typeof window !== "undefined"
                ? Math.min(openActionMenu.top, window.innerHeight - 130)
                : openActionMenu.top,
            right: openActionMenu.right,
          }}
          className="fixed z-[80] w-36 rounded-md border border-[#dddbda] bg-white py-1 shadow-lg"
          role="menu"
          aria-label="User actions"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = openActionMenu.user;
              setOpenActionMenu(null);
              openEditForm(target);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-[#181818] hover:bg-[#eef4ff] hover:text-[#0176d3]"
          >
            <Pencil size={13} className="text-[#0176d3]" />
            <span>Edit User</span>
          </button>
          <div className="my-1 border-t border-[#ecebea]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = openActionMenu.user;
              setOpenActionMenu(null);
              onDelete(target);
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-[#ba0517] hover:bg-red-50"
          >
            <Trash2 size={13} />
            <span>Delete User</span>
          </button>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        confirmLabel={confirmState?.confirmLabel || "Confirm"}
        tone={confirmState?.tone || "danger"}
        loading={confirmLoading}
        onConfirm={handleConfirmAction}
        onCancel={() => {
          if (!confirmLoading) setConfirmState(null);
        }}
      />

      <SelectionActionBar
        count={selectedIds.length}
        deleting={confirmLoading}
        onDeleteSelected={onDeleteSelected}
      />
    </main>
  );
}
