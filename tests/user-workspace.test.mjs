import test from "node:test";
import assert from "node:assert/strict";
import { importOptions, mergeImport, validWorkspace } from "../lib/userWorkspace.js";
import { workspaceRequest } from "../lib/userWorkspaceStore.js";
import { createWorkspace } from "../lib/workspaceClient.js";

const user = { id: "A" };
const other = { id: "B" };
const thread = { id: "1", title: "First", messages: [] };
const learning = { learning_chat_threads: [thread] };

function mockDatabase() {
  const rows = [];
  return {
    rows,
    from(table) {
      const filters = {};
      let insert, update;
      return {
        select() { return this; },
        eq(key, value) { filters[key] = value; return this; },
        insert(data) { insert = data; return this; },
        update(data) { update = data; return this; },
        maybeSingle() {
          if (table === "users") return { data: { status: filters.id === "inactive" ? "Rejected" : "Active" } };
          assert.equal(table, "user_workspace_data");
          if (insert) {
            if (rows.some(r => r.user_id === insert.user_id && r.scope === insert.scope)) {
              return { error: { code: "23505" } };
            }
            rows.push(insert);
            return { data: insert };
          }
          const row = rows.find(r => Object.entries(filters).every(([k, v]) => r[k] === v));
          if (row && update) Object.assign(row, update);
          return { data: row || null };
        },
      };
    },
  };
}

test("workspace records require an active session and cannot be reassigned via the request", async () => {
  const db = mockDatabase();
  const save = { owner: user.id, revision: 0, payload: learning };
  assert.equal((await workspaceRequest(db, null, "learning")).status, 401);
  assert.equal((await workspaceRequest(db, { id: "inactive" }, "learning")).status, 403);
  assert.equal((await workspaceRequest(db, other, "learning", save)).status, 409);
  assert.equal((await workspaceRequest(db, user, "learning", save)).status, 200);
  assert.deepEqual((await workspaceRequest(db, other, "learning")).body.payload, {});
  assert.deepEqual((await workspaceRequest(db, user, "audience")).body.payload, {});
  assert.deepEqual((await workspaceRequest(db, user, "learning")).body.payload, learning);
  assert.equal(db.rows.length, 1);
});

test("duplicate inserts and stale updates cannot replace newer edits", async () => {
  const db = mockDatabase();
  const save = revision => workspaceRequest(db, user, "learning", { owner: user.id, revision, payload: learning });
  assert.equal((await save(0)).body.revision, 1);
  assert.equal((await save(0)).status, 409);
  assert.equal((await save(1)).body.revision, 2);
  assert.equal((await save(1)).status, 409);
  assert.equal(db.rows[0].revision, 2);
});

test("invalid scopes, foreign fields and invalid URLs are rejected", () => {
  assert.equal(validWorkspace("constructor", {}), false);
  assert.equal(validWorkspace("learning", { access_token: "token" }), false);
  assert.equal(validWorkspace("audience", learning), false);
  assert.equal(validWorkspace("learning", { learning_bookmarks: [{ url: "javascript:void(0)" }] }), false);
  assert.equal(validWorkspace("learning", { learning_chat_threads: ["wrong"] }), false);
});

test("browser import only brings selected sessions and their matching lead statuses", () => {
  const source = {
    target_audience_history: [
      { id: "first", results: { companies: [{ name: "Demo" }] } },
      { id: "second", results: { companies: [{ name: "Other" }] } },
    ],
    target_audience_lead_statuses: { Demo: "NEW", Other: "CONTACTED" },
  };
  const browser = { getItem: key => JSON.stringify(source[key]) };
  const { options } = importOptions("audience", browser, {});
  const result = mergeImport("audience", {}, [options[0]], browser);
  assert.deepEqual(result.target_audience_lead_statuses, { Demo: "NEW" });
  assert.equal(result.target_audience_history.length, 1);
  assert.equal(importOptions("audience", browser, result).options.length, 1);
  assert.deepEqual(mergeImport("audience", result, [options[0]], browser), result);
  assert.equal(source.target_audience_history.length, 2);
});

test("import keeps existing chats, skips malformed history and ignores unrelated browser keys", () => {
  const browser = { getItem: key => ({
    learning_chat_threads: JSON.stringify([thread, { ...thread, id: "2" }]),
    learning_history: "malformed",
    cp_email_history_v2: "private",
  })[key] };
  const { options, skipped } = importOptions("learning", browser, learning);
  assert.equal(skipped, 1);
  assert.equal(options.length, 1);
  assert.equal(options[0].record.id, "2");
  assert.deepEqual(mergeImport("learning", learning, [], browser), learning);
});

test("edits arriving during a save keep their order and conflicts stay unsaved", async t => {
  const writes = [], statuses = [];
  let release;
  const ready = new Promise(resolve => { release = resolve; });
  t.mock.method(globalThis, "fetch", async (_, opts) => {
    const payload = JSON.parse(opts.body);
    writes.push(payload);
    if (!payload.revision) await ready;
    return payload.revision === 2 ? Response.json({ error: "conflict" }, { status: 409 })
      : Response.json({ revision: payload.revision + 1 });
  });
  const store = createWorkspace("learning", { owner: "A", revision: 0, payload: {} }, s => statuses.push(s));
  store.setItem("learning_chat_threads", JSON.stringify([thread]));
  const write = store.flush();
  store.setItem("learning_history", "[]");
  release();
  assert.equal(await write, true);
  assert.deepEqual(writes.map(v => v.revision), [0, 1]);
  assert.deepEqual(writes[1].payload.learning_history, []);
  store.removeItem("learning_history");
  assert.equal(await store.flush(), false);
  assert.equal(store.dirty(), true);
  assert.equal(statuses.at(-1).error, "conflict");
});
