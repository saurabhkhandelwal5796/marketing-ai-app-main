import { getInstagramAccount, publishToInstagram, validateInstagramPost } from "./instagram";
import {
  getLinkedInCredentials,
  getLinkedInUrn,
  publishLinkedInPost,
} from "./linkedinPublish";

export function normalizeSocialPlatform(platform) {
  const raw = String(platform || "LinkedIn").trim();
  const lower = raw.toLowerCase();
  if (lower === "linkedin") return "LinkedIn";
  if (lower === "instagram" || lower === "ig") return "Instagram";
  if (lower === "facebook" || lower === "fb") return "Facebook";
  return raw || "LinkedIn";
}

export async function submissionAccount(supabase, { userId, platform, text, imageUrl }) {
  if (platform === "Instagram") {
    validateInstagramPost(text, imageUrl);
    const account = await getInstagramAccount(supabase, userId);
    return { accountId: account.provider_user_id, accountName: account.display_name };
  }
  if (platform === "LinkedIn") {
    const li = await getLinkedInCredentials(supabase, userId);
    if (!li.accessToken) throw new Error("Connect your LinkedIn account first.");
    return { accountId: li.authorUrn || await getLinkedInUrn(li.accessToken), accountName: li.displayName };
  }
  if (platform !== "Facebook") throw new Error("Unsupported social platform.");
  return {};
}

async function publishToLinkedIn(supabase, { userId, accountId, text, imageUrl, title }) {
  let { accessToken, authorUrn } = await getLinkedInCredentials(supabase, userId);
  if (!accessToken) {
    const err = new Error("Author's LinkedIn account is not connected yet.");
    err.connectRequired = true;
    err.connectUrl = "/api/integrations/connect?provider=linkedin";
    throw err;
  }
  if (!authorUrn) {
    authorUrn = await getLinkedInUrn(accessToken);
  }
  if (accountId && authorUrn !== accountId) throw new Error("LinkedIn account changed. Reconnect the original account or submit a new post.");
  const result = await publishLinkedInPost({
    accessToken,
    authorUrn,
    text,
    imageUrl: imageUrl || "",
    title: title || "",
  });
  return { platform: "LinkedIn", externalId: result.id };
}

async function publishToFacebook(supabase, { userId, text }) {
  const { data: conn } = await supabase
    .from("connected_accounts")
    .select("access_token")
    .eq("user_id", userId)
    .eq("provider", "facebook")
    .eq("connected", true)
    .maybeSingle();

  const accessToken = conn?.access_token;
  if (!accessToken) {
    const err = new Error("Author's Facebook account is not connected yet.");
    err.connectRequired = true;
    err.connectUrl = "/api/integrations/connect?provider=facebook";
    throw err;
  }

  const res = await fetch("https://graph.facebook.com/v12.0/me/feed", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: text,
      access_token: accessToken,
    }),
  });
  const resData = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(resData?.error?.message || "Facebook API call failed.");
  }
  return { platform: "Facebook", externalId: resData?.id || null };
}

/**
 * Extensible platform publisher registry.
 * Add new social channels (e.g., instagram, threads, x) as entries here so all
 * approval-gated publish & schedule flows support them automatically.
 */
const PLATFORM_PUBLISHERS = {
  linkedin: publishToLinkedIn,
  facebook: publishToFacebook,
  instagram: publishToInstagram,
};

export async function publishToSocialPlatform(supabase, { userId, accountId, platform, text, imageUrl = "", title = "" }) {
  const normalized = normalizeSocialPlatform(platform);
  const key = normalized.toLowerCase();
  const handler = PLATFORM_PUBLISHERS[key];
  if (!Object.hasOwn(PLATFORM_PUBLISHERS, key)) {
    throw new Error(`Publishing to platform "${normalized}" is not configured yet.`);
  }
  return handler(supabase, { userId, accountId, platform: normalized, text, imageUrl, title });
}
