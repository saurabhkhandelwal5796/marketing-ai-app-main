import { NextResponse } from "next/server";
import { instagramConfigId, instagramLoginUrl, InstagramSetupError } from "../../../../lib/instagram";
import crypto from "crypto";
import { getSessionFromCookies } from "../../../../lib/authSession";

function getBaseUrl() {
  return String(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}

function resolveSafeReturnPath(raw) {
  const val = String(raw || "").trim();
  if (val.startsWith("/") && !val.startsWith("//") && !/[\\\r\n]/.test(val)) return val;
  return "/create-post";
}

export async function GET(req) {
  try {
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

    const url = new URL(req.url);
    const provider = String(url.searchParams.get("provider") || "").toLowerCase();
    const returnTo = resolveSafeReturnPath(url.searchParams.get("returnTo"));

    const redirectUri = `${getBaseUrl()}/api/integrations/callback`;
    const state = provider + "_" + crypto.randomBytes(24).toString("hex");

    const configId = provider === "instagram" ? instagramConfigId() : "";
    let authUrl = null;
    let clientId = null;

    if (provider === "linkedin") {
      clientId = process.env.LINKEDIN_CLIENT_ID;
      if (clientId) {
        authUrl = new URL("https://www.linkedin.com/oauth/v2/authorization");
        authUrl.searchParams.set("response_type", "code");
        authUrl.searchParams.set("client_id", clientId);
        authUrl.searchParams.set("redirect_uri", redirectUri);
        authUrl.searchParams.set("state", state);
        authUrl.searchParams.set("scope", "openid profile email w_member_social");
      }
    } else if (provider === "instagram") {
      clientId = process.env.INSTAGRAM_CLIENT_ID;
      if (clientId && process.env.INSTAGRAM_CLIENT_SECRET) {
        try {
          authUrl = instagramLoginUrl({ clientId, redirectUri, state, configId });
          if (configId && url.host !== new URL(redirectUri).host) {
            throw new InstagramSetupError("Open this app at the registered HTTPS address before connecting Instagram.");
          }
        } catch (error) {
          if (!(error instanceof InstagramSetupError)) throw error;
          const target = new URL("/platform-integration", url.origin);
          target.searchParams.set("error", error.message);
          target.searchParams.set("provider", provider);
          return NextResponse.redirect(target);
        }
      }
    } else if (provider === "facebook") {
      clientId = process.env.FACEBOOK_CLIENT_ID;
      if (clientId) {
        authUrl = new URL("https://www.facebook.com/v12.0/dialog/oauth");
        authUrl.searchParams.set("response_type", "code");
        authUrl.searchParams.set("client_id", clientId);
        authUrl.searchParams.set("redirect_uri", redirectUri);
        authUrl.searchParams.set("state", state);
        authUrl.searchParams.set("scope", "email,public_profile");
      }
    } else if (provider === "outlook") {
      clientId = process.env.OUTLOOK_CLIENT_ID || process.env.MICROSOFT_CLIENT_ID;
      if (clientId) {
        authUrl = new URL("https://login.microsoftonline.com/common/oauth2/v2.0/authorize");
        authUrl.searchParams.set("response_type", "code");
        authUrl.searchParams.set("client_id", clientId);
        authUrl.searchParams.set("redirect_uri", redirectUri);
        authUrl.searchParams.set("state", state);
        authUrl.searchParams.set("response_mode", "query");
        authUrl.searchParams.set("scope", "openid profile email https://graph.microsoft.com/User.Read");
      }
    } else if (provider === "gmail") {
      clientId = process.env.GMAIL_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
      if (clientId) {
        authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
        authUrl.searchParams.set("response_type", "code");
        authUrl.searchParams.set("client_id", clientId);
        authUrl.searchParams.set("redirect_uri", redirectUri);
        authUrl.searchParams.set("state", state);
        authUrl.searchParams.set("scope", "openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile");
        authUrl.searchParams.set("access_type", "offline");
        authUrl.searchParams.set("prompt", "consent");
      }
    }

    if (!authUrl) {
      const target = new URL(getBaseUrl() + returnTo);
      target.searchParams.set("error", "not_configured");
      target.searchParams.set("provider", provider);
      return NextResponse.redirect(target);
    }

    const res = NextResponse.redirect(authUrl.toString());
    res.cookies.set("oauth_" + state, JSON.stringify({ provider, returnTo, user: session.id, configId }), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
      path: "/api/integrations/callback", maxAge: 600,
    });
    return res;
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Failed to start connection." }, { status: 500 });
  }
}
