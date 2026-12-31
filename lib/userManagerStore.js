const MANAGER_FLAG_TYPE = "user_manager_flag";

export function isMissingManagerColumnError(errOrMsg) {
  const msg = String(errOrMsg?.message || errOrMsg || "");
  return (
    /column .*is_manager.* does not exist/i.test(msg) ||
    /Could not find the 'is_manager' column of 'users' in the schema cache/i.test(msg)
  );
}

/**
 * Resolves `is_manager` booleans for the requested user IDs.
 * Prefers the native `users.is_manager` column when present and falls back cleanly
 * to `create_post_history` (`type = 'user_manager_flag'`) if the migration hasn't run yet.
 */
export async function getUserManagerMap(supabase, userIds = []) {
  const map = new Map();
  const cleanIds = Array.from(new Set((userIds || []).map((id) => String(id || "").trim()).filter(Boolean)));

  try {
    let q = supabase.from("users").select("id,is_manager");
    if (cleanIds.length > 0) q = q.in("id", cleanIds);
    const { data, error } = await q;
    if (!error && Array.isArray(data)) {
      for (const row of data) {
        map.set(String(row.id), Boolean(row.is_manager));
      }
      return { map, hasColumn: true };
    }
    if (error && !isMissingManagerColumnError(error)) {
      console.warn("getUserManagerMap users warning:", error.message);
    }
  } catch (e) {
    if (!isMissingManagerColumnError(e)) {
      console.warn("getUserManagerMap error:", e?.message || e);
    }
  }

  try {
    let fq = supabase
      .from("create_post_history")
      .select("recipient,status,updated_at")
      .eq("type", MANAGER_FLAG_TYPE)
      .order("updated_at", { ascending: false });
    if (cleanIds.length > 0) fq = fq.in("recipient", cleanIds);
    const { data: rows, error: fErr } = await fq;
    if (!fErr && Array.isArray(rows)) {
      for (const r of rows) {
        const uid = String(r?.recipient || "").trim();
        if (!uid || map.has(uid)) continue;
        map.set(uid, String(r?.status || "").toLowerCase() === "true");
      }
    }
  } catch (e) {
    console.warn("getUserManagerMap fallback error:", e?.message || e);
  }

  return { map, hasColumn: false };
}

export async function getIsUserManager(supabase, userId) {
  if (!userId) return false;
  const { map } = await getUserManagerMap(supabase, [userId]);
  return Boolean(map.get(String(userId)));
}

export async function setUserManagerFlag(supabase, userId, isManager) {
  const uid = String(userId || "").trim();
  if (!uid) return false;
  const flag = Boolean(isManager);

  try {
    const { error } = await supabase.from("users").update({ is_manager: flag }).eq("id", uid);
    if (!error) return true;
    if (!isMissingManagerColumnError(error)) throw new Error(error.message);
  } catch (e) {
    if (!isMissingManagerColumnError(e)) throw e;
  }

  // Fallback persistence in create_post_history until SQL migration adds users.is_manager
  const nowIso = new Date().toISOString();
  const { data: existing } = await supabase
    .from("create_post_history")
    .select("id")
    .eq("type", MANAGER_FLAG_TYPE)
    .eq("recipient", uid)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    const { error: uErr } = await supabase
      .from("create_post_history")
      .update({
        status: flag ? "true" : "false",
        content: flag ? "true" : "false",
        updated_at: nowIso,
      })
      .eq("id", existing.id);
    if (uErr) throw new Error(uErr.message);
  } else {
    const { error: iErr } = await supabase.from("create_post_history").insert({
      user_id: uid,
      type: MANAGER_FLAG_TYPE,
      platform: "System",
      subject: "User Manager Role Flag",
      content: flag ? "true" : "false",
      status: flag ? "true" : "false",
      recipient: uid,
      sent_via: "Users Management",
      created_at: nowIso,
      updated_at: nowIso,
    });
    if (iErr) throw new Error(iErr.message);
  }

  return true;
}
