import { instagramConnected, instagramConfigId } from "../../../../lib/instagram";
import { NextResponse } from "next/server";
import { getSessionFromCookies } from "../../../../lib/authSession";
import { getSupabaseServerClient } from "../../../../lib/supabaseServer";

export async function GET() {
  try {
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const supabase = getSupabaseServerClient();
    
    // Fetch connected accounts defensively in case table is not yet created.
    let connectionsData = [];
    try {
      const { data, error } = await supabase
        .from("connected_accounts")
        .select("*")
        .eq("user_id", session.id);
      
      if (!error && data) {
        connectionsData = data;
      }
    } catch (e) {
      console.warn("connected_accounts table read failed or not created yet:", e);
    }

    // Fetch google_integrations for gmail provider dynamically
    let googleConn = null;
    try {
      const { data: gData } = await supabase
        .from("google_integrations")
        .select("gmail_address, connected_at, is_active")
        .eq("user_id", session.id)
        .eq("is_active", true)
        .maybeSingle();
      if (gData) {
        googleConn = gData;
      }
    } catch (e) {
      console.warn("Failed to check google_integrations status:", e);
    }

    const providers = ["linkedin", "instagram", "facebook", "outlook", "gmail"];
    const connections = {};
    providers.forEach(p => {
      if (p === "gmail") {
        connections[p] = {
          connected: !!googleConn,
          displayName: googleConn?.gmail_address || "",
          emailAddress: googleConn?.gmail_address || "",
        };
      } else {
        const conn = connectionsData.find(c => c.provider === p && c.connected);
        connections[p] = {
          connected: p === "instagram" ? instagramConnected(conn) : !!conn,
          displayName: conn?.display_name || "",
          emailAddress: conn?.email_address || "",
          connectedAt: conn?.connected_at || null,
          expiresAt: conn?.expires_at || null,
        };
      }
    });

    // Compatibility fallback if LinkedIn was connected via legacy /api/linkedin/connect
    if (!connections.linkedin.connected) {
      try {
        const { data: userLi } = await supabase
          .from("users")
          .select("linkedin_access_token, linkedin_member_urn, linkedin_token_expires_at")
          .eq("id", session.id)
          .maybeSingle();
        const expiresAt = userLi?.linkedin_token_expires_at ? new Date(userLi.linkedin_token_expires_at).getTime() : 0;
        const notExpired = !expiresAt || Date.now() < expiresAt;
        if (userLi?.linkedin_access_token && userLi?.linkedin_member_urn && notExpired) {
          connections.linkedin = {
            connected: true,
            displayName: userLi.linkedin_member_urn,
            emailAddress: "",
            connectedAt: null,
          };
        }
      } catch (e) {
        console.warn("Legacy LinkedIn status check failed:", e);
      }
    }

    const configured = {
      linkedin: !!(process.env.LINKEDIN_CLIENT_ID && process.env.LINKEDIN_CLIENT_SECRET),
      instagram: !!(process.env.INSTAGRAM_CLIENT_ID && process.env.INSTAGRAM_CLIENT_SECRET),
      facebook: !!(process.env.FACEBOOK_CLIENT_ID && process.env.FACEBOOK_CLIENT_SECRET),
      outlook: !!(
        (process.env.OUTLOOK_CLIENT_ID && process.env.OUTLOOK_CLIENT_SECRET) ||
        (process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET)
      ),
      gmail: !!(
        (process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET) ||
        (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
      ),
    };

    return NextResponse.json({ connections, configured, instagramLogin: { unified: Boolean(instagramConfigId()), clientId: process.env.INSTAGRAM_CLIENT_ID || "" }, callbackUrl: (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "") + "/api/integrations/callback" });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Failed to load integrations status." }, { status: 500 });
  }
}
