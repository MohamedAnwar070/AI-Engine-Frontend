/** The visitor's session token, kept per link and per tab. Storage can be blocked, so memory backs it up. */
const memory = new Map<string, string>();
const keyFor = (slug: string) => `public_chat_session:${slug}`;

export function readSession(slug: string): string | null {
  try {
    return window.sessionStorage.getItem(keyFor(slug)) ?? memory.get(slug) ?? null;
  } catch {
    return memory.get(slug) ?? null;
  }
}

export function saveSession(slug: string, token: string | null) {
  if (token) memory.set(slug, token);
  else memory.delete(slug);
  try {
    if (token) window.sessionStorage.setItem(keyFor(slug), token);
    else window.sessionStorage.removeItem(keyFor(slug));
  } catch {
    // The copy in memory lasts until the page is closed.
  }
}

/** Reads the sign-in token from the address and removes it there and from history. */
export function takeUserToken(): string | null {
  const params = new URLSearchParams(window.location.hash.slice(1));
  if (!params.has("token")) return null;
  window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  return params.get("token") || null;
}
