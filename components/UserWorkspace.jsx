"use client";

import { useEffect, useState } from "react";
import { createWorkspace, loadWorkspace } from "../lib/workspaceClient";
import { importOptions, mergeImport } from "../lib/userWorkspace";

function ImportRecords({ scope, workspace, done, cancel }) {
  const [{ options, skipped }] = useState(() => importOptions(scope, window.localStorage, workspace.snapshot()));
  const [selected, setSelected] = useState([]);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    if (await workspace.flush()) {
      const next = mergeImport(scope, workspace.snapshot(), selected, window.localStorage);
      if (await workspace.importRecords(next)) { done(); return; }
    }
    setBusy(false);
  }

  return (
    <section className="mx-auto my-6 max-w-2xl rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-800 shadow-sm">
      <h2 className="text-lg font-bold">Import from this browser</h2>
      <p className="mt-2">Destination account <strong>{workspace.email}</strong></p>
      <p className="my-2">Older records have no owner information. Select only your own records. Existing items are skipped and the originals stay in this browser.</p>
      {scope === "audience" && <p className="mb-2">Each session includes its conversation, companies, employees and matching lead statuses.</p>}
      {skipped > 0 && <p className="text-amber-800">Some browser data could not be read and was left untouched.</p>}
      <div className="my-3 max-h-80 divide-y overflow-auto rounded border border-slate-200">
        {!options.length && <p className="p-3">No new records found for this site in this browser.</p>}
        {options.map((item, index) => (
          <label key={index} className="flex cursor-pointer items-center gap-3 p-3 hover:bg-slate-50">
            <input type="checkbox" disabled={busy} checked={selected.includes(item)} onChange={e => {
              setConfirmed(false);
              setSelected(e.target.checked ? [...selected, item] : selected.filter(entry => entry !== item));
            }} />
            <span className="text-xs font-semibold text-sky-800">{item.category}</span>
            <span className="break-words">{item.label}</span>
          </label>
        ))}
      </div>
      {!!selected.length && <label className="flex items-center gap-2">
        <input type="checkbox" disabled={busy} checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
        These records belong to me and I want to save them to this account.
      </label>}
      <div className="mt-4 flex justify-end gap-3">
        <button type="button" disabled={busy} onClick={cancel}>Cancel</button>
        <button type="button" className="rounded bg-sky-700 px-4 py-2 text-white disabled:opacity-40" disabled={busy || !confirmed || !selected.length} onClick={run}>
          {busy ? "Saving…" : "Import selected (" + selected.length + ")"}
        </button>
      </div>
    </section>
  );
}

function backup(workspace) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(workspace.snapshot())], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "marketing-ai-unsaved.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function UserWorkspace({ scope, page: Page }) {
  const [workspace, setWorkspace] = useState(null);
  const [status, setStatus] = useState({});
  const [review, setReview] = useState(false);
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    let current = true;
    let store;
    const leave = event => {
      if (!store?.dirty()) return;
      store.flush();
      event.preventDefault();
      event.returnValue = true;
    };
    const hidden = () => { if (document.hidden) store?.flush(); };
    loadWorkspace(scope).then(row => {
      if (!current) return;
      store = createWorkspace(scope, row, result => { if (current) setStatus(result); });
      setWorkspace(store);
    }).catch(e => { if (current) setStatus({ error: e.message }); });
    window.addEventListener("beforeunload", leave);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      current = false;
      window.removeEventListener("beforeunload", leave);
      document.removeEventListener("visibilitychange", hidden);
      store?.flush();
    };
  }, [scope]);

  if (!workspace) return (
    <div className="m-4 rounded border bg-white p-4 text-sm" role="status">
      {status.error || "Loading your saved data…"}
      {status.error && <button className="ml-3 underline" onClick={() => window.location.reload()}>Retry</button>}
    </div>
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-white px-4 py-2 text-xs text-slate-700">
        <span role="status" className={status.error ? "font-medium text-red-700" : ""}>
          {status.error ? "Unsaved changes. " + status.error : status.saving ? "Saving…" : "Synced with Supabase"}
        </span>
        {status.error && <div className="flex gap-3">
          <button onClick={workspace.flush} className="underline">Retry save</button>
          <button onClick={() => backup(workspace)} className="underline">Download backup</button>
        </div>}
        {!review && <button disabled={!!status.error || status.saving} onClick={() => setReview(true)} className="font-semibold text-sky-700 hover:underline">Import from this browser</button>}
      </div>
      {review && <ImportRecords scope={scope} workspace={workspace} cancel={() => setReview(false)}
        done={() => { setReview(false); setGeneration(n => n + 1); }} />}
      <div hidden={review} className={review ? "hidden" : "contents"}>
        <Page key={generation} workspace={workspace} />
      </div>
    </>
  );
}
