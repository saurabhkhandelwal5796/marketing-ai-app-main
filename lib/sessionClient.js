"use client";

const SESSION_CACHE_TTL_MS = 60_000;

let cachedSession = undefined;
let cachedAt = 0;
let inFlightPromise = null;

/**
 * Fetches `/api/auth/session` with request deduplication and short-lived in-memory caching
 * so shell and page components never fire duplicate concurrent session requests across tabs.
 */
export async function getClientSession({ force = false } = {}) {
  const now = Date.now();
  if (!force && cachedSession !== undefined && now - cachedAt < SESSION_CACHE_TTL_MS) {
    return cachedSession;
  }
  if (!force && inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = (async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      const user = data?.user || null;
      cachedSession = user;
      cachedAt = Date.now();
      return user;
    } catch {
      cachedSession = null;
      cachedAt = Date.now();
      return null;
    } finally {
      inFlightPromise = null;
    }
  })();

  return inFlightPromise;
}

export function setCachedSessionUser(user) {
  cachedSession = user || null;
  cachedAt = Date.now();
}

export function clearCachedSession() {
  cachedSession = undefined;
  cachedAt = 0;
  inFlightPromise = null;
}
