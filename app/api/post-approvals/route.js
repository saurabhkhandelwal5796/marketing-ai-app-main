import { NextResponse } from "next/server";
import { getSessionFromCookies } from "../../../lib/authSession";
import { getSupabaseServerClient } from "../../../lib/supabaseServer";
import { getIsUserManager } from "../../../lib/userManagerStore";
import { listApprovalPosts } from "../../../lib/taskPostsStore";

export async function GET(req) {
  try {
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const supabase = getSupabaseServerClient();
    const isManager = await getIsUserManager(supabase, session.id);
    if (!isManager) {
      return NextResponse.json({ error: "Manager access only." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const status = String(searchParams.get("status") || "").trim();
    const platform = String(searchParams.get("platform") || "").trim();
    const search = String(searchParams.get("search") || "").trim();

    const posts = await listApprovalPosts(supabase, { status, platform, search });
    return NextResponse.json({ posts });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Failed to load approval queue." }, { status: 500 });
  }
}
