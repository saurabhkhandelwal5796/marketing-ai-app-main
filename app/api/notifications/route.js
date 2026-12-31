import { NextResponse } from "next/server";
import { getSessionFromCookies } from "../../../lib/authSession";
import { getSupabaseServerClient } from "../../../lib/supabaseServer";
import { listUserNotifications, markNotificationsRead } from "../../../lib/notificationsStore";

export const dynamic = "force-dynamic";

export async function GET(req) {
  try {
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const limit = Math.min(50, Math.max(5, Number(searchParams.get("limit") || 30)));

    const supabase = getSupabaseServerClient();
    const { notifications, unreadCount } = await listUserNotifications(supabase, session.id, { limit });
    return NextResponse.json({ notifications, unreadCount });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Failed to load notifications." }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const id = body?.id ? String(body.id).trim() : null;
    const markAll = Boolean(body?.markAll);

    const supabase = getSupabaseServerClient();
    const unreadCount = await markNotificationsRead(supabase, session.id, { id, markAll });
    return NextResponse.json({ ok: true, unreadCount });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Failed to update notifications." }, { status: 500 });
  }
}
