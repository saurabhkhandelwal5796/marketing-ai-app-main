import { NextResponse } from "next/server";
import { exchangeInstagramCode, instagramConfigId, InstagramSetupError } from "../../../../lib/instagram";
import { cookies } from "next/headers";
import { getSessionFromCookies } from "../../../../lib/authSession";
import { getSupabaseServerClient } from "../../../../lib/supabaseServer";

function getBaseUrl() {
  return String(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}

function resolveSafeReturnPath(raw) {
  const val = String(raw || "").trim();
  if (val.startsWith("/") && !val.startsWith("//") && !/[\\\r\n]/.test(val)) return val;
  return "/create-post";
}

export async function GET(req) {
  const store = await cookies();
  const url = new URL(req.url);
  const state = url.searchParams.get("state") || "";
  const key = "oauth_" + state;
  const saved = /^[a-z]+_[a-f0-9]{48}$/.test(state) && store.get(key)?.value;
  const ctx = saved ? JSON.parse(saved) : {};
  const session = await getSessionFromCookies();
  if (!session) return NextResponse.redirect(getBaseUrl() + "/auth");
  if (!saved || ctx.user !== session.id) {
    return NextResponse.redirect(getBaseUrl() + "/platform-integration?error=state_error");
  }
  const provider = ctx.provider;
  const finish = (error) => {
    const target = new URL(getBaseUrl() + resolveSafeReturnPath(ctx.returnTo));
    if (error) {
      target.searchParams.set("error", error);
      target.searchParams.set("provider", provider);
    } else target.searchParams.set("connected", provider);
    const res = NextResponse.redirect(target);
    res.cookies.set(key, "", { maxAge: 0, path: "/api/integrations/callback" });
    return res;
  };
  try {
    const code = url.searchParams.get("code");
    if (!code) return finish("Authorization cancelled. Please try again.");
    let account = {};
    let accessToken = null;
    let displayName = "";
    let emailAddress = "";

    const redirectUri = `${getBaseUrl()}/api/integrations/callback`;

    if (provider === "linkedin") {
      account.provider_user_id = null;
      const clientId = process.env.LINKEDIN_CLIENT_ID;
      const clientSecret = process.env.LINKEDIN_CLIENT_SECRET;
      
      const tokenRes = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: redirectUri,
          client_id: clientId,
          client_secret: clientSecret,
        }),
      });
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData?.access_token) {
        throw new Error(tokenData?.error_description || "LinkedIn token exchange failed");
      }
      accessToken = tokenData.access_token;

      try {
        const userInfoRes = await fetch("https://api.linkedin.com/v2/userinfo", {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const userInfo = await userInfoRes.json();
        if (userInfoRes.ok && userInfo) {
          if (userInfo.sub) account.provider_user_id = String(userInfo.sub);
          displayName = userInfo.name || `${userInfo.given_name || ""} ${userInfo.family_name || ""}`.trim();
          emailAddress = userInfo.email || "";
        }
      } catch {
        // fallback
      }

      if (!displayName) {
        const meRes = await fetch("https://api.linkedin.com/v2/me", {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const meData = await meRes.json();
        if (meRes.ok && meData) {
          if (meData.id) account.provider_user_id = String(meData.id);
          displayName = `${meData.localizedFirstName || ""} ${meData.localizedLastName || ""}`.trim() || meData.id;
        }
      }
    } 
    else if (provider === "instagram") {
      if ((ctx.configId || "") !== instagramConfigId()) return finish("Instagram login settings changed. Please connect again.");
      account = await exchangeInstagramCode(code, redirectUri, ctx.configId);
      if (!ctx.configId) {
        // Older schemas have no login mode. Clear it when switching back from Unified Login.
        const { data } = await getSupabaseServerClient().from("connected_accounts")
          .select("*").eq("user_id", session.id).eq("provider", "instagram").maybeSingle();
        if (data?.instagram_config_id) account.instagram_config_id = null;
      }
      accessToken = account.access_token;
      displayName = account.display_name;
    }
    else if (provider === "facebook") {
      const clientId = process.env.FACEBOOK_CLIENT_ID;
      const clientSecret = process.env.FACEBOOK_CLIENT_SECRET;

      const tokenRes = await fetch(`https://graph.facebook.com/v12.0/oauth/access_token?client_id=${clientId}&redirect_uri=${redirectUri}&client_secret=${clientSecret}&code=${code}`);
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData?.access_token) {
        throw new Error(tokenData?.error?.message || "Facebook token exchange failed");
      }
      accessToken = tokenData.access_token;

      const meRes = await fetch(`https://graph.facebook.com/me?fields=id,name,email&access_token=${accessToken}`);
      const meData = await meRes.json();
      if (meRes.ok && meData) {
        displayName = meData.name || meData.id;
        emailAddress = meData.email || "";
      }
    } 
    else if (provider === "outlook") {
      const clientId = process.env.OUTLOOK_CLIENT_ID || process.env.MICROSOFT_CLIENT_ID;
      const clientSecret = process.env.OUTLOOK_CLIENT_SECRET || process.env.MICROSOFT_CLIENT_SECRET;

      const tokenRes = await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: clientId,
          scope: "openid profile email https://graph.microsoft.com/User.Read",
          code,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
          client_secret: clientSecret,
        }),
      });
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData?.access_token) {
        throw new Error(tokenData?.error_description || "Outlook token exchange failed");
      }
      accessToken = tokenData.access_token;

      const meRes = await fetch("https://graph.microsoft.com/v1.0/me", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const meData = await meRes.json();
      if (meRes.ok && meData) {
        displayName = meData.displayName || meData.userPrincipalName || "";
        emailAddress = meData.mail || meData.userPrincipalName || "";
      }
    } 
    else if (provider === "gmail") {
      const clientId = process.env.GMAIL_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
      const clientSecret = process.env.GMAIL_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET;

      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
        }),
      });
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData?.access_token) {
        throw new Error(tokenData?.error_description || "Gmail token exchange failed");
      }
      accessToken = tokenData.access_token;

      const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const userInfo = await userInfoRes.json();
      if (userInfoRes.ok && userInfo) {
        displayName = userInfo.name || userInfo.email || "";
        emailAddress = userInfo.email || "";
      }
    }

    if (!accessToken) {
      throw new Error("No access token acquired.");
    }

    const supabase = getSupabaseServerClient();
    const { error: dbError } = await supabase
      .from("connected_accounts")
      .upsert({
        user_id: session.id,
        provider,
        connected: true,
        connected_at: new Date().toISOString(),
        email_address: emailAddress || null,
        display_name: displayName || null,
        access_token: accessToken,
        ...account,
      }, { onConflict: "user_id,provider" });

    if (dbError) {
      if (provider === "instagram" && dbError.message?.includes("instagram_config_id")) {
        return finish("Run the updated supabase/platform_integration.sql migration and reconnect Instagram.");
      }
      throw new Error(`Database save error: ${dbError.message}`);
    }

    return finish();
  } catch (e) {
    if (e instanceof InstagramSetupError) return finish(e.message);
    return finish(provider === "instagram"
      ? "Instagram connection failed. Check the professional account, permissions and callback URL."
      : e.message || "auth_failed");
  }
}
