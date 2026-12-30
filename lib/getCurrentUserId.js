"use client";

import { getClientSession } from "./sessionClient";

export async function getCurrentUserId() {
  try {
    const user = await getClientSession();
    const id = String(user?.id || "").trim();
    return id || "anonymous";
  } catch {
    return "anonymous";
  }
}

export function getCurrentSessionId() {
  try {
    return localStorage.getItem("session_id") || localStorage.getItem("marketing_audit_session_id") || "";
  } catch {
    return "";
  }
}

