// Shared by the API and browser. Keep chat threads shared between Learning and AI Assistant.
export const scopes = {
  audience: ["target_audience_history", "target_audience_lead_statuses"],
  learning: ["learning_chat_threads", "learning_bookmarks", "learning_history", "learning_daily_goal_claimed_date"],
};

const lists = {
  target_audience_history: ["Audience", "id", "sessionName"],
  learning_chat_threads: ["Chat", "id", "title"],
  learning_bookmarks: ["Bookmark", "url", "title"],
  learning_history: ["Viewed", "url", "title"],
};
const isObject = v => v !== null && typeof v === "object" && !Array.isArray(v);
const objectList = v => Array.isArray(v) && v.every(isObject);

function validEntry(key, entry) {
  if (!isObject(entry)) return false;
  if (key === "learning_chat_threads") return typeof entry.id === "string" && objectList(entry.messages);
  if (key === "target_audience_history") {
    return typeof entry.id === "string" && objectList(entry.conversation ?? []) &&
      objectList(entry.results?.companies ?? []) && objectList(entry.results?.employees ?? []);
  }
  return typeof entry.url === "string" && /^https?:\/\//i.test(entry.url);
}

export function validWorkspace(scope, data) {
  return Object.hasOwn(scopes, scope) && isObject(data) && Object.entries(data).every(([key, value]) => {
    if (!scopes[scope].includes(key)) return false;
    if (key === "learning_daily_goal_claimed_date") return typeof value === "string" && value.length < 64;
    if (key === "target_audience_lead_statuses") return isObject(value) &&
      Object.values(value).every(s => typeof s === "string");
    return Array.isArray(value) && value.every(entry => validEntry(key, entry));
  });
}

// Legacy keys have no owner. Read them only on explicit review and never send
// unchecked records (or an entire browser's lead map) to the server.
export function importOptions(scope, browser, existing) {
  const options = [];
  let skipped = 0;
  for (const key of scopes[scope].filter(k => lists[k])) {
    const [category, identity, title] = lists[key];
    const seen = new Set((existing[key] || []).map(entry => entry[identity]));
    let records;
    try { records = JSON.parse(browser.getItem(key) || "[]"); } catch { skipped++; continue; }
    if (!Array.isArray(records)) { skipped++; continue; }
    for (const record of records) {
      if (!validEntry(key, record)) { skipped++; continue; }
      if (seen.has(record[identity])) continue;
      seen.add(record[identity]);
      options.push({ key, record, category, label: String(record[title] || record[identity]) });
    }
  }
  return { options, skipped };
}

export function mergeImport(scope, existing, selected, browser) {
  const data = structuredClone(existing);
  let statuses = {};
  if (scope === "audience") {
    try { statuses = JSON.parse(browser.getItem("target_audience_lead_statuses") || "{}") || {}; } catch {}
  }
  for (const { key, record } of selected) {
    if (!scopes[scope].includes(key) || !lists[key] || !validEntry(key, record)) continue;
    const id = lists[key][1];
    const list = data[key] ??= [];
    if (list.some(item => item[id] === record[id])) continue;
    list.push(record);
    if (key === "target_audience_history") {
      const leads = data.target_audience_lead_statuses ??= {};
      for (const person of [...(record.results?.companies || []), ...(record.results?.employees || [])]) {
        const name = person.name;
        if (typeof name === "string" && !(name in leads) && typeof statuses[name] === "string") {
          leads[name] = statuses[name];
        }
      }
    }
  }
  return data;
}
