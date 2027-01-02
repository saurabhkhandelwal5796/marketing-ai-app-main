import { scopes, validWorkspace } from "./userWorkspace.js";

const table = "user_workspace_data";
const error = (status, message) => ({ status, body: { error: message } });
const conflict = () => error(409, "This account or its saved data changed. Reload before saving.");
const invalid = () => error(400, "Invalid workspace data.");

export async function workspaceRequest(db, session, scope, input) {
  if (!session?.id) return error(401, "Sign in to continue.");
  if (!Object.hasOwn(scopes, scope)) return invalid();
  const owner = session.id;
  const user = await db.from("users").select("status,email").eq("id", owner).maybeSingle();
  if (user.error) return error(503, "Cannot verify the current account.");
  if (user.data?.status !== "Active") return error(403, "Active account required.");
  const identity = { owner, email: user.data.email };
  const unavailable = () => error(503, "Workspace unavailable. Check the Supabase setup and try again.");

  if (input === undefined) {
    const { data, error: readError } = await db.from(table).select("revision,payload")
      .eq("user_id", owner).eq("scope", scope).maybeSingle();
    if (readError || !validWorkspace(scope, data?.payload ?? {})) return unavailable();
    return { status: 200, body: { ...identity, revision: data?.revision ?? 0, payload: data?.payload ?? {} } };
  }

  // The supplied owner is only a stale-tab check. Always derive the write target from the session.
  if (!input || input.owner !== owner) return conflict();
  const { revision, payload } = input;
  if (!Number.isSafeInteger(revision) || revision < 0 || !validWorkspace(scope, payload)) return invalid();
  const changes = { revision: revision + 1, payload, updated_at: new Date().toISOString() };
  const query = revision === 0
    ? db.from(table).insert({ ...changes, user_id: owner, scope })
    : db.from(table).update(changes).eq("user_id", owner).eq("scope", scope).eq("revision", revision);
  const { data, error: writeError } = await query.select("revision").maybeSingle();
  if (writeError?.code === "23505" || (!writeError && !data)) return conflict();
  if (writeError) return unavailable();
  return { status: 200, body: { revision: data.revision } };
}
