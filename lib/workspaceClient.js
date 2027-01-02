import { scopes, validWorkspace } from "./userWorkspace.js";

const endpoint = scope => "/api/user-workspace?scope=" + encodeURIComponent(scope);
async function request(scope, options) {
  const res = await fetch(endpoint(scope), { cache: "no-store", ...options });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error || "Unable to sync with Supabase.");
  return data;
}

export async function loadWorkspace(scope) {
  const row = await request(scope);
  if (!row.owner || !Number.isInteger(row.revision) || !validWorkspace(scope, row.payload)) {
    throw new Error("Unable to read saved data.");
  }
  return row;
}

// Existing editors expect synchronous getItem/setItem calls. Load before mount,
// serialize writes and retain a dirty snapshot until the server acknowledges it.
export function createWorkspace(scope, row, onStatus) {
  let revision = row.revision, payload = row.payload;
  let pending = false, saving = null, timer;
  const transient = new Map();
  const persisted = key => scopes[scope].includes(key);

  function flush() {
    clearTimeout(timer);
    if (saving) return saving;
    if (!pending) return Promise.resolve(true);
    saving = (async () => {
      try {
        while (pending) {
          const snapshot = payload;
          const body = JSON.stringify({ owner: row.owner, revision, payload: snapshot });
          if (new Blob([body]).size > 4000000) throw new Error("Data exceeds 4 MB. Save a backup and reduce the selection.");
          const result = await request(scope, {
            method: "PUT", headers: { "Content-Type": "application/json" }, body,
            keepalive: body.length < 15000,
          });
          if (result.revision !== revision + 1) throw new Error("Could not verify the save.");
          revision = result.revision;
          pending = snapshot !== payload;
        }
        onStatus({ saved: true });
        return true;
      } catch (error) {
        onStatus({ error: error.message });
        return false;
      }
    })().finally(() => { saving = null; });
    return saving;
  }

  function change(next) {
    payload = next;
    pending = true;
    clearTimeout(timer);
    timer = setTimeout(flush, 180);
    // Some existing editors persist inside a React state updater.
    queueMicrotask(() => { if (pending) onStatus({ saving: true }); });
  }

  return {
    owner: row.owner, email: row.email, flush, dirty: () => pending, snapshot: () => payload,
    getItem(key) {
      if (!persisted(key)) return transient.get(key) ?? null;
      const data = payload[key];
      return data == null ? null : typeof data === "string" ? data : JSON.stringify(data);
    },
    setItem(key, value) {
      if (!persisted(key)) { transient.set(key, value); return; }
      if (this.getItem(key) === value) return;
      const data = key === "learning_daily_goal_claimed_date" ? value : JSON.parse(value);
      change({ ...payload, [key]: data });
    },
    removeItem(key) {
      if (!persisted(key)) { transient.delete(key); return; }
      if (!Object.hasOwn(payload, key)) return;
      const next = { ...payload };
      delete next[key];
      change(next);
    },
    async importRecords(next) {
      if (pending || !validWorkspace(scope, next)) return false;
      change(next);
      return flush();
    },
  };
}
