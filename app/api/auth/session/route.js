import { NextResponse } from "next/server";
import { clearSessionCookie, getSessionFromCookies, setSessionCookie } from "../../../../lib/authSession";
import { getSupabaseServerClient } from "../../../../lib/supabaseServer";
import { checkAndRefreshGoogleToken } from "../../../../lib/googleIntegration";
import { getIsUserManager } from "../../../../lib/userManagerStore";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.json({ user: null }, { status: 401 });
  try {
    // Run Google token refresh asynchronously so session validation never stalls page/tab loads
    Promise.resolve()
      .then(() => checkAndRefreshGoogleToken(session.id))
      .catch((gErr) => {
        console.error("Session Google token refresh check failed:", gErr);
      });

    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("users")
      .select("id,is_admin,status,company,name,email,role")
      .eq("id", session.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) {
      await clearSessionCookie();
      return NextResponse.json({ user: null }, { status: 401 });
    }
    const status = String(data.status || "Active");
    if (status !== "Active") {
      await clearSessionCookie();
      return NextResponse.json({ error: "Account not active.", user: null }, { status: 403 });
    }

    const isManager = await getIsUserManager(supabase, data.id);

    // Only re-sign and write cookie if user fields changed since cookie was issued
    const cookieChanged =
      data.name !== session.name ||
      data.email !== session.email ||
      data.role !== session.role ||
      Boolean(data.is_admin) !== Boolean(session.is_admin) ||
      Boolean(isManager) !== Boolean(session.is_manager) ||
      data.company !== session.company ||
      status !== String(session.status || "Active");

    if (cookieChanged) {
      await setSessionCookie({
        id: data.id,
        name: data.name,
        email: data.email,
        role: data.role,
        is_admin: !!data.is_admin,
        is_manager: isManager,
        company: data.company,
        status,
        admin_id: session.admin_id || null,
        admin_name: session.admin_name || null,
      });
    }

    return NextResponse.json({
      user: {
        ...session,
        name: data.name,
        email: data.email,
        role: data.role,
        is_admin: !!data.is_admin,
        is_manager: isManager,
        company: data.company,
        status,
      },
    });
  } catch {
    // If validation fails, keep existing behavior (don't break the app)
    return NextResponse.json({ user: session });
  }
}
