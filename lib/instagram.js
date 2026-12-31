const graph = "https://graph.instagram.com";
const api = graph + "/v25.0";
const day = 86400000;
const metaApi = "https://graph.facebook.com/v26.0";

export function instagramConfigId() {
  return process.env.INSTAGRAM_CONFIG_ID?.trim() || "";
}

export class InstagramSetupError extends Error {}

export function instagramLoginUrl({ clientId, redirectUri, state, configId = instagramConfigId() }) {
  const url = new URL(configId ? "https://www.facebook.com/dialog/oauth" : "https://www.instagram.com/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  if (configId) {
    if (!/^\d+$/.test(configId) || configId === clientId) {
      throw new InstagramSetupError("Use the configuration ID from Meta’s Unified Login settings in INSTAGRAM_CONFIG_ID.");
    }
    if (new URL(redirectUri).protocol !== "https:") {
      throw new InstagramSetupError("Unified Login needs an HTTPS callback. Set NEXT_PUBLIC_APP_URL to the registered HTTPS origin and open the app at that address.");
    }
    url.searchParams.set("config_id", configId);
    url.searchParams.set("display", "popup");
    url.searchParams.set("override_default_response_type", "true");
    url.searchParams.set("prompt", "login");
  } else {
    url.searchParams.set("enable_fb_login", "0");
    url.searchParams.set("force_authentication", "1");
    url.searchParams.set("scope", "instagram_business_basic,instagram_business_content_publish");
  }
  return url;
}

async function exchangeUnifiedCode(code, redirectUri, configId) {
  const params = new URLSearchParams({
    client_id: process.env.INSTAGRAM_CLIENT_ID,
    client_secret: process.env.INSTAGRAM_CLIENT_SECRET,
    redirect_uri: redirectUri,
    code,
  });
  const token = await request(metaApi + "/oauth/access_token?" + params, {}, "Meta token exchange failed.");
  if (!token.access_token) throw new Error("Missing Meta token.");
  const accounts = await request(metaApi + "/me/assigned_instagram_accounts?fields=id,username&limit=2", {
    headers: { Authorization: "Bearer " + token.access_token },
  }, "Could not load the Instagram accounts assigned to this integration.");
  if (accounts.data?.length !== 1 || accounts.paging?.next) {
    throw new InstagramSetupError("Select exactly one Instagram professional account in Meta’s login window and try again.");
  }
  const account = accounts.data[0];
  if (!/^\d+$/.test(account?.id) || !account.username) throw new Error("Incomplete Instagram account.");
  const seconds = Number(token.expires_in ?? 0);
  if (!Number.isFinite(seconds) || seconds < 0) throw new Error("Invalid access token expiry.");
  return {
    access_token: token.access_token,
    expires_at: seconds ? new Date(Date.now() + seconds * 1000).toISOString() : null,
    instagram_config_id: configId,
    provider_user_id: String(account.id),
    display_name: "@" + account.username,
  };
}


async function request(url, options, message) {
  const response = await fetch(url, {
    ...options, cache: "no-store", signal: AbortSignal.timeout(12000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data || data.error) {
    if (data?.error?.code === 190) throw new Error("Instagram authorization expired. Reconnect the account.");
    throw new Error(data?.error?.error_user_msg || message);
  }
  return data;
}

function longToken(data) {
  if (!data.access_token || !(Number(data.expires_in) > 0)) {
    throw new Error("Instagram did not return a valid long-lived token.");
  }
  return {
    access_token: data.access_token,
    expires_at: new Date(Date.now() + Number(data.expires_in) * 1000).toISOString(),
  };
}

export async function exchangeInstagramCode(code, redirectUri, configId = instagramConfigId()) {
  if (configId) return exchangeUnifiedCode(code, redirectUri, configId);
  const form = new FormData();
  form.set("client_id", process.env.INSTAGRAM_CLIENT_ID);
  form.set("client_secret", process.env.INSTAGRAM_CLIENT_SECRET);
  form.set("grant_type", "authorization_code");
  form.set("redirect_uri", redirectUri);
  form.set("code", code);
  const short = await request("https://api.instagram.com/oauth/access_token",
    { method: "POST", body: form }, "Instagram login failed. Check the app and redirect URI.");
  if (!short.access_token || (short.permissions && !String(short.permissions).includes("instagram_business_content_publish"))) {
    throw new Error("Allow Instagram content publishing when connecting your professional account.");
  }
  const params = new URLSearchParams({
    grant_type: "ig_exchange_token", client_secret: process.env.INSTAGRAM_CLIENT_SECRET,
    access_token: short.access_token,
  });
  const token = longToken(await request(graph + "/access_token?" + params, {}, "Instagram token exchange failed."));
  const me = await request(api + "/me?fields=user_id,username", {
    headers: { Authorization: "Bearer " + token.access_token },
  }, "Unable to verify the Instagram professional account.");
  const id = String(me.user_id || me.id || "");
  if (!/^\d+$/.test(id) || !me.username) throw new Error("Instagram account information is incomplete.");
  return { ...token, provider_user_id: id, display_name: "@" + me.username };
}

export function instagramConnected(row) {
  const valid = row?.instagram_config_id && row.expires_at === null || Date.parse(row?.expires_at) > Date.now();
  return Boolean(row?.connected && row.provider_user_id && row.access_token && valid);
}

export async function getInstagramAccount(db, userId) {
  const { data, error } = await db.from("connected_accounts")
    .select("*")
    .eq("user_id", userId).eq("provider", "instagram").eq("connected", true).maybeSingle();
  if (error) throw new Error("Cannot load the Instagram connection. Check the connected_accounts schema.");
  if (!instagramConnected(data)) throw new Error("Connect a valid Instagram Business or Creator account in Platform Integration.");
  return data;
}

async function publishingToken(db, userId, account) {
  // System user tokens must never be sent to Instagram’s direct-login refresh endpoint.
  if (account.instagram_config_id) return account.access_token;
  if (Date.parse(account.expires_at) - Date.now() > 7 * day) return account.access_token;
  const params = new URLSearchParams({ grant_type: "ig_refresh_token", access_token: account.access_token });
  const token = longToken(await request(graph + "/refresh_access_token?" + params, {}, "Reconnect Instagram to renew publishing access."));
  const { data, error } = await db.from("connected_accounts").update(token)
    .eq("user_id", userId).eq("provider", "instagram").eq("provider_user_id", account.provider_user_id)
    .eq("expires_at", account.expires_at).eq("connected", true).select("provider_user_id").maybeSingle();
  if (error || !data) throw new Error("Instagram connection changed. Verify the account and try again.");
  return token.access_token;
}

export function validateInstagramPost(text, imageUrl) {
  let url;
  try { url = new URL(imageUrl); } catch { /* Invalid URL */ }
  if (url?.protocol !== "https:" || url.username || url.password || !/\.jpe?g$/i.test(url.pathname)) {
    throw new Error("Attach a public HTTPS JPEG image for Instagram. Upload an image to convert it automatically.");
  }
  if (!text.trim() || Array.from(text).length > 2200) {
    throw new Error("Instagram captions must have 1–2,200 characters, including hashtags.");
  }
}

export async function publishToInstagram(db, { userId, accountId, text, imageUrl }) {
  validateInstagramPost(text, imageUrl);
  const account = await getInstagramAccount(db, userId);
  if (!accountId || account.provider_user_id !== accountId) {
    throw new Error("Instagram account changed. Reconnect the original account or submit a new post for approval.");
  }
  const token = await publishingToken(db, userId, account);
  const headers = { Authorization: "Bearer " + token };
  const publishApi = account.instagram_config_id ? metaApi : api;
  const base = publishApi + "/" + accountId;
  const container = await request(base + "/media", {
    method: "POST", headers, body: new URLSearchParams({ image_url: imageUrl, caption: text }),
  }, "Instagram could not read the image. Check the public JPEG URL and publishing permissions.");
  if (!container.id) throw new Error("Instagram returned no media container.");
  for (let attempt = 0; attempt < 8; attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, 1500));
    const status = await request(publishApi + "/" + container.id + "?fields=status_code", { headers },
      "Could not verify Instagram media processing.");
    if (status.status_code === "FINISHED") {
      const media = await request(base + "/media_publish", {
        method: "POST", headers, body: new URLSearchParams({ creation_id: container.id }),
      }, "Instagram did not confirm publishing. Check the feed before retrying.");
      if (!media.id) throw new Error("No Instagram post ID returned. Check the feed before retrying.");
      return { platform: "Instagram", externalId: String(media.id) };
    }
    if (status.status_code !== "IN_PROGRESS") throw new Error("Instagram could not process the image. Check its format and accessibility.");
  }
  throw new Error("Instagram is still processing the image. Retry approval later.");
}
