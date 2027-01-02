import { getSessionFromCookies } from "../../../lib/authSession";
import { getSupabaseServerClient } from "../../../lib/supabaseServer";
import { workspaceRequest } from "../../../lib/userWorkspaceStore";

const reply = (body, status) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function handle(request) {
  try {
    const session = await getSessionFromCookies();
    if (!session) return reply({ error: "Sign in to continue." }, 401);
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY || (process.env.NODE_ENV === "production" && !process.env.SESSION_SECRET)) {
      return reply({ error: "Server credentials are missing. Contact your administrator." }, 503);
    }
    const url = new URL(request.url);
    let input;
    if (request.method === "PUT") {
      if (!request.headers.get("content-type")?.includes("application/json")) return reply({ error: "Expected JSON." }, 415);
      const raw = await request.text();
      if (Buffer.byteLength(raw) > 4000000) return reply({ error: "Workspace too large. Import fewer records." }, 413);
      try { input = JSON.parse(raw); } catch { return reply({ error: "Invalid JSON." }, 400); }
    }
    const result = await workspaceRequest(getSupabaseServerClient(), session, url.searchParams.get("scope"), input);
    return reply(result.body, result.status);
  } catch {
    return reply({ error: "Workspace request failed. Please retry." }, 503);
  }
}

export { handle as GET, handle as PUT };
