import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { registerHooks } from "node:module";

// Match Next's extensionless local imports in the standalone Node test runner.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("./") && !specifier.endsWith(".js")) specifier += ".js";
    return next(specifier, context);
  },
});
const store = await import("../lib/taskPostsStore.js");
const { exchangeInstagramCode, validateInstagramPost } = await import("../lib/instagram.js");
const { composeSocialCaption } = await import("../lib/socialCaption.js");

const author = { id: randomUUID(), name: "Author" };
const reviewer = { id: randomUUID(), name: "Manager" };
const photo = "https://storage.example/photos/product.jpg";
const pending = {
  userId: author.id, requestedById: author.id, requestedByName: author.name,
  platform: "Instagram", content: "Hello", hashtags: ["one", "#two"],
  status: "Pending Approval", approvalStatus: "Pending", requestedAction: "publish_now", imageUrl: photo,
};
function database(historyOnly = false) {
  const tables = {
    task_posts: [], create_post_history: [], users: [],
    connected_accounts: [
      { user_id: reviewer.id, provider: "instagram", connected: true, provider_user_id: "444", access_token: "wrong" },
      { user_id: author.id, provider: "instagram", connected: true, provider_user_id: "123", display_name: "@author",
        access_token: "ig-token", expires_at: new Date(Date.now() + 40 * 86400000).toISOString() },
      { user_id: author.id, provider: "linkedin", connected: true, provider_user_id: "li", access_token: "li-token" },
    ],
  };
  return {
    tables,
    from(name) {
      const filters = [];
      let insert, patch;
      function run(single) {
        if (historyOnly && name === "task_posts") return { error: { message: "relation public.task_posts does not exist" } };
        let rows = tables[name].filter(r => filters.every(test => test(r)));
        if (insert) {
          rows = [insert].flat().map(row => ({ id: randomUUID(), ...row }));
          tables[name].push(...rows);
        }
        if (patch) rows.forEach(row => Object.assign(row, patch));
        return { data: structuredClone(single ? rows[0] || null : rows) };
      }
      return {
        select() { return this; }, order() { return this; },
        eq(k,v) { filters.push(row => row[k] === v); return this; },
        in(k,vs) { filters.push(row => vs.includes(row[k])); return this; },
        insert(obj) { insert = obj; return this; },
        update(obj) { patch = obj; return this; },
        maybeSingle() { return run(true); },
        then(resolve) { resolve(run(false)); },
      };
    },
  };
}

function simulate(t) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const path = new URL(url).pathname;
    calls.push(path);
    if (path === "/v2/ugcPosts") {
      assert.equal(options.headers.Authorization, "Bearer li-token");
      assert.equal(JSON.parse(options.body).author, "urn:li:person:li");
      return new Response("", { headers: { "x-restli-id": "li-post" } });
    }
    assert.equal(new URL(url).hostname, "graph.instagram.com");
    assert.equal(options.headers.Authorization, "Bearer ig-token");
    if (path.endsWith("/123/media")) {
      assert.equal(options.body.get("caption"), "Hello\n\n#one #two");
      assert.equal(options.body.get("image_url"), photo);
      return Response.json({ id: "container" });
    }
    if (path.endsWith("/container")) return Response.json({ status_code: "FINISHED" });
    assert.ok(path.endsWith("/123/media_publish"));
    assert.equal(options.body.get("creation_id"), "container");
    return Response.json({ id: "ig-post" });
  });
  return calls;
}

test("Instagram login exchanges the short token and stores the professional account ID as text", async t => {
  const replies = [{ access_token: "short" }, { access_token: "long", expires_in: 5184000 },
    { user_id: "17892345678901234", username: "marketing" }];
  t.mock.method(globalThis, "fetch", async () => Response.json(replies.shift()));
  const result = await exchangeInstagramCode("code", "https://example.org/api/integrations/callback", "");
  assert.equal(result.provider_user_id, "17892345678901234");
  assert.equal(result.display_name, "@marketing");
  assert.equal(result.access_token, "long");
  assert.ok(Date.parse(result.expires_at) > Date.now());
});

test("image and final caption validation includes hashtags", () => {
  for (const invalid of ["", "data:image/png;base64,AA", "http://host/file.jpg", "https://host/file.png"]) {
    assert.throws(() => validateInstagramPost("caption", invalid));
  }
  validateInstagramPost("x".repeat(2200), photo);
  assert.throws(() => validateInstagramPost(composeSocialCaption({ ...pending, content: "x".repeat(2200) }), photo));
});

for (const historyOnly of [false, true]) {
  test("parallel task drafts, independent review and correct author account, historyOnly=" + historyOnly, async t => {
    const calls = simulate(t);
    const db = database(historyOnly);
    const task = { taskId: "milestone:" + randomUUID(), campaignId: randomUUID(), milestoneId: randomUUID() };
    const ig = await store.createTaskPost(db, { ...pending, ...task, status: "Draft", approvalStatus: "None" });
    const li = await store.createTaskPost(db, { ...pending, ...task, platform: "LinkedIn", imageUrl: "" });
    await assert.rejects(store.reviewSocialPostApproval(db, ig.id, { decision: "approve", reviewer }));
    const submitted = await store.submitPostForApproval(db, ig, { requester: author });
    assert.equal(submitted.accountName, "@author");
    assert.equal(submitted.approvalStatus, "Pending");
    assert.equal((await store.listApprovalPosts(db, { platform: "instagram" })).length, 1);
    assert.equal(calls.length, 0);
    const rejection = await store.reviewSocialPostApproval(db, ig.id, { decision: "reject", reviewer, reason: "Hold" });
    assert.equal(rejection.post.rejectionReason, "Hold");
    const linked = await store.reviewSocialPostApproval(db, li.id, { decision: "approve", reviewer });
    assert.equal(linked.post.externalId, "li-post");
    assert.equal(calls.length, 1);
    const { post } = await store.reviewSocialPostApproval(db, ig.id, { decision: "approve", reviewer });
    assert.equal(post.status, "Published");
    assert.equal(post.taskId, task.taskId);
    assert.equal(post.milestoneId, task.milestoneId);
    assert.equal(post.campaignId, task.campaignId);
    assert.equal(post.reviewedById, reviewer.id);
    assert.equal(post.externalId, "ig-post");
    assert.equal(post.accountId, "123");
    await assert.rejects(store.reviewSocialPostApproval(db, ig.id, { decision: "approve", reviewer }));
    assert.equal(calls.length, 4);
  });
}

test("standalone schedule waits for approval and only one worker can claim it", async t => {
  const calls = simulate(t);
  const db = database();
  const item = await store.createStandaloneApprovalPost(db, {
    ...pending, requestedAction: "schedule", scheduledAt: new Date(Date.now() + 60000).toISOString(),
  });
  await store.reviewSocialPostApproval(db, item.id, { decision: "approve", reviewer });
  assert.deepEqual(await store.processDueScheduledPosts(db), []);
  assert.equal(calls.length, 0);
  db.tables.create_post_history[0].recipient_name = "2020-01-01T00:00:00Z";
  await Promise.all([store.processDueScheduledPosts(db), store.processDueScheduledPosts(db)]);
  assert.equal(calls.length, 3);
  assert.equal((await store.getTaskPostById(db, item.id)).externalId, "ig-post");
});

test("an account switch blocks the previously approved destination", async t => {
  const calls = simulate(t);
  const db = database();
  const item = await store.createStandaloneApprovalPost(db, pending);
  db.tables.connected_accounts[1].provider_user_id = "999";
  await assert.rejects(store.reviewSocialPostApproval(db, item.id, { decision: "approve", reviewer }), /account changed/);
  assert.equal((await store.getTaskPostById(db, item.id)).status, "Failed");
  assert.equal(calls.length, 0);
});

test("only active managers receive a link to the exact Instagram approval", async () => {
  const db = database();
  db.tables.users.push({ ...reviewer, is_manager: true, status: "Active" },
    { id: randomUUID(), is_manager: true, status: "Rejected" },
    { ...author, is_manager: false, status: "Active" });
  const draft = await store.createTaskPost(db, { ...pending, taskId: randomUUID(), status: "Draft", approvalStatus: "None" });
  await store.submitPostForApproval(db, draft, { requester: author });
  const notices = db.tables.create_post_history.filter(row => row.type === "user_notification");
  assert.equal(notices.length, 1);
  assert.equal(notices[0].user_id, reviewer.id);
  assert.match(notices[0].subject, /Instagram/);
  assert.equal(JSON.parse(notices[0].company).href, "/post-approvals/" + draft.id);
});

test("concurrent approvals and outdated manager views cannot publish a second copy", async t => {
  const db = database();
  const calls = simulate(t);
  const item = await store.createStandaloneApprovalPost(db, pending);
  const decide = expectedUpdatedAt => store.reviewSocialPostApproval(db, item.id, { decision: "approve", reviewer, expectedUpdatedAt });
  await assert.rejects(decide("old-revision"), /changed/);
  const outcomes = await Promise.allSettled([decide(item.updatedAt), decide(item.updatedAt)]);
  assert.equal(outcomes.filter(r => r.status === "fulfilled").length, 1);
  assert.equal(calls.length, 3);
});

test("processing errors cannot reach media_publish or mark a post as published", async t => {
  const db = database();
  const item = await store.createStandaloneApprovalPost(db, pending);
  const requests = [];
  t.mock.method(globalThis, "fetch", async url => {
    requests.push(url);
    return Response.json(requests.length === 1 ? { id: "container" } : { status_code: "ERROR" });
  });
  await assert.rejects(store.reviewSocialPostApproval(db, item.id, { decision: "approve", reviewer }), /process the image/);
  assert.equal(requests.length, 2);
  assert.equal((await store.getTaskPostById(db, item.id)).status, "Failed");
});

test("expiring Instagram token is renewed only for the author", async t => {
  const db = database();
  const connection = db.tables.connected_accounts[1];
  connection.expires_at = new Date(Date.now() + 86400000).toISOString();
  const item = await store.createStandaloneApprovalPost(db, pending);
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.includes("refresh_access_token")) return Response.json({ access_token: "renewed", expires_in: 5184000 });
    assert.equal(options.headers.Authorization, "Bearer renewed");
    if (url.endsWith("/media")) return Response.json({ id: "container" });
    if (url.includes("status_code")) return Response.json({ status_code: "FINISHED" });
    return Response.json({ id: "result" });
  });
  await store.reviewSocialPostApproval(db, item.id, { decision: "approve", reviewer });
  assert.equal(connection.access_token, "renewed");
  assert.equal(db.tables.connected_accounts[2].access_token, "li-token");
});

test("direct Instagram Login and Unified Login use different app configuration", async () => {
  const { instagramLoginUrl } = await import("../lib/instagram.js");
  const input = { clientId: "123", state: "one-time-state", redirectUri: "https://app.example/api/integrations/callback" };
  const direct = instagramLoginUrl({ ...input, configId: "" });
  assert.equal(direct.hostname, "www.instagram.com");
  assert.match(direct.searchParams.get("scope"), /instagram_business_content_publish/);
  assert.equal(direct.searchParams.has("config_id"), false);
  const unified = instagramLoginUrl({ ...input, configId: "456" });
  assert.equal(unified.hostname, "www.facebook.com");
  assert.equal(unified.searchParams.get("config_id"), "456");
  assert.equal(unified.searchParams.get("response_type"), "code");
  assert.equal(unified.searchParams.get("override_default_response_type"), "true");
  assert.equal(direct.searchParams.has("override_default_response_type"), false);
  assert.equal(unified.searchParams.has("scope"), false);
  assert.equal(unified.searchParams.get("state"), input.state);
  assert.equal(unified.searchParams.get("redirect_uri"), input.redirectUri);
  assert.equal(unified.searchParams.has("client_secret"), false);
  assert.throws(() => instagramLoginUrl({ ...input, configId: "123" }), /configuration ID/);
  assert.throws(() => instagramLoginUrl({ ...input, configId: "456", redirectUri: "http://localhost:3000" }), /HTTPS/);
});

test("Unified Login uses the assigned Instagram ID and the Meta graph for approved publishing", async t => {
  const db = database();
  const paths = [];
  const replies = [{ access_token: "system-token" }, { data: [{ id: "987", username: "studio" }] },
    { id: "container" }, { status_code: "FINISHED" }, { id: "post" }];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const target = new URL(url);
    assert.equal(target.hostname, "graph.facebook.com");
    if (paths.length) assert.equal(options.headers.Authorization, "Bearer system-token");
    paths.push(target.pathname);
    return Response.json(replies.shift());
  });
  const result = await exchangeInstagramCode("code", "https://app.example/api/integrations/callback", "456");
  assert.equal(result.display_name, "@studio");
  assert.equal(result.expires_at, null);
  Object.assign(db.tables.connected_accounts[1], result);
  const item = await store.createStandaloneApprovalPost(db, pending);
  assert.equal(item.accountId, "987");
  const approved = await store.reviewSocialPostApproval(db, item.id, { decision: "approve", reviewer });
  assert.equal(approved.post.externalId, "post");
  assert.deepEqual(paths.map(path => path.replace(/^\/v\d+\.0/, "")), [
    "/oauth/access_token", "/me/assigned_instagram_accounts", "/987/media", "/container", "/987/media_publish",
  ]);
});

test("Unified Login rejects ambiguous account selection", async t => {
  const replies = [{ access_token: "token" }, { data: [{ id: "1" }, { id: "2" }] }];
  t.mock.method(globalThis, "fetch", async () => Response.json(replies.shift()));
  await assert.rejects(exchangeInstagramCode("code", "https://app.example/api/integrations/callback", "456"), /exactly one/);
});
