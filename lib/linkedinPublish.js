/**
 * Shared LinkedIn member identity & UGC post (text + image) publisher helper.
 * Used by Create & Post and scheduled Task Post publishing.
 */

export async function getLinkedInUrn(accessToken) {
  try {
    const userInfoRes = await fetch("https://api.linkedin.com/v2/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = await userInfoRes.json();
    if (userInfoRes.ok && data?.sub) {
      return `urn:li:person:${data.sub}`;
    }
  } catch (e) {
    console.warn("LinkedIn userInfo call failed, trying /v2/me", e);
  }

  const resMe = await fetch("https://api.linkedin.com/v2/me", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const dataMe = await resMe.json();
  if (!resMe.ok || !dataMe?.id) {
    throw new Error(dataMe?.error_message || "Failed to fetch LinkedIn profile ID.");
  }
  return `urn:li:person:${dataMe.id}`;
}

export async function getLinkedInCredentials(supabase, userId) {
  if (!userId) return { accessToken: null, authorUrn: null, displayName: null };

  const { data: conn } = await supabase
    .from("connected_accounts")
    .select("access_token, display_name, provider_user_id")
    .eq("user_id", userId)
    .eq("provider", "linkedin")
    .eq("connected", true)
    .maybeSingle();

  let accessToken = conn?.access_token || null;
  let authorUrn = conn?.provider_user_id ? "urn:li:person:" + conn.provider_user_id : null;
  const displayName = conn?.display_name || null;

  if (!accessToken) {
    const { data: userData } = await supabase
      .from("users")
      .select("linkedin_access_token,linkedin_member_urn")
      .eq("id", userId)
      .maybeSingle();
    accessToken = userData?.linkedin_access_token || null;
    authorUrn = userData?.linkedin_member_urn || null;
  }

  return { accessToken, authorUrn, displayName };
}

async function fetchImageBinary(imageUrl) {
  const raw = String(imageUrl || "").trim();
  if (raw.startsWith("data:image/")) {
    const match = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) throw new Error("Unsupported inline image data URL.");
    return {
      contentType: match[1],
      buffer: Buffer.from(match[2], "base64"),
    };
  }
  let resolvedUrl = raw;
  if (resolvedUrl.startsWith("/")) {
    const base = String(process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/+$/, "");
    if (!base) throw new Error("Relative image URL cannot be fetched without NEXT_PUBLIC_APP_URL.");
    resolvedUrl = `${base}${resolvedUrl}`;
  }
  const imgRes = await fetch(resolvedUrl);
  if (!imgRes.ok) {
    throw new Error(`Failed to fetch attached image (${imgRes.status}).`);
  }
  const contentType = imgRes.headers.get("content-type") || "image/png";
  const arr = await imgRes.arrayBuffer();
  return {
    contentType,
    buffer: Buffer.from(arr),
  };
}

async function uploadImageToLinkedIn({ accessToken, authorUrn, imageUrl }) {
  const regRes = await fetch("https://api.linkedin.com/v2/assets?action=registerUpload", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "X-Restli-Protocol-Version": "2.0.0",
    },
    body: JSON.stringify({
      registerUploadRequest: {
        recipes: ["urn:li:digitalmediaRecipe:feedshare-image"],
        owner: authorUrn,
        serviceRelationships: [
          {
            relationshipType: "OWNER",
            identifier: "urn:li:userGeneratedContent",
          },
        ],
      },
    }),
  });

  const regData = await regRes.json().catch(() => ({}));
  const uploadUrl =
    regData?.value?.uploadMechanism?.["com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"]
      ?.uploadUrl;
  const assetUrn = regData?.value?.asset;

  if (!regRes.ok || !uploadUrl || !assetUrn) {
    throw new Error(regData?.message || "Failed to register LinkedIn image upload.");
  }

  const { contentType, buffer } = await fetchImageBinary(imageUrl);
  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": contentType,
    },
    body: buffer,
  });

  if (!putRes.ok) {
    const errText = await putRes.text().catch(() => "");
    throw new Error(`LinkedIn image binary upload failed (${putRes.status}): ${errText || "unknown error"}`);
  }

  return assetUrn;
}

export async function publishLinkedInPost({ accessToken, authorUrn, text, imageUrl = "", title = "" }) {
  let assetUrn = null;
  if (imageUrl && String(imageUrl).trim()) {
    assetUrn = await uploadImageToLinkedIn({
      accessToken,
      authorUrn,
      imageUrl: String(imageUrl).trim(),
    });
  }

  const shareContent = assetUrn
    ? {
        shareCommentary: { text },
        shareMediaCategory: "IMAGE",
        media: [
          {
            status: "READY",
            description: { text: String(title || "LinkedIn Post").slice(0, 200) },
            media: assetUrn,
            title: { text: String(title || "LinkedIn Post").slice(0, 200) },
          },
        ],
      }
    : {
        shareCommentary: { text },
        shareMediaCategory: "NONE",
      };

  const payload = {
    author: authorUrn,
    lifecycleState: "PUBLISHED",
    specificContent: {
      "com.linkedin.ugc.ShareContent": shareContent,
    },
    visibility: {
      "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC",
    },
  };

  const res = await fetch("https://api.linkedin.com/v2/ugcPosts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "X-Restli-Protocol-Version": "2.0.0",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const textBody = await res.text();
    throw new Error(`LinkedIn post failed (${res.status}): ${textBody || "unknown error"}`);
  }
  return { ok: true, id: res.headers.get("x-restli-id") || null, assetUrn };
}
