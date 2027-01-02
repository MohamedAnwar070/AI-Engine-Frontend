import { getStoredApiBaseUrl } from "@/lib/api";

/**
 * The API client for people who open a share link. It is separate from `api` on
 * purpose: it must never read, send or clear the admin token, and never redirect.
 */

export interface PublicLinkInfo {
  name: string;
  greeting: string;
  access: "anyone" | "signed";
  allow_uploads: boolean;
}

export interface PublicSession {
  token: string;
  expires_in: number;
  user_name: string;
}

export interface PublicSource {
  filename: string;
  page: number | null;
}

export interface PublicMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  sources: PublicSource[];
}

export interface PublicChatState {
  status: "idle" | "working" | "awaiting_approval" | "unfinished";
  messages: PublicMessage[];
}

export interface PublicDocument {
  document_id: string;
  filename: string;
  status: "processing" | "ready" | "failed";
  error: string | null;
}

/** `code` is the API's error code, or "unreachable" when no answer came back. */
export class PublicApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = "PublicApiError";
  }
}

/** Messages with these codes describe the request or the server, not something a visitor can act on. */
const TECHNICAL_CODES = ["validation_error", "bad_request", "forbidden", "http_error", "rate_limit_exceeded"];
const VISITOR_SERVER_CODES = ["assistant_unavailable", "link_unavailable"];

async function readError(response: Response): Promise<PublicApiError> {
  try {
    const { error } = await response.json();
    const readable =
      response.status < 500 ? !TECHNICAL_CODES.includes(error?.code) : VISITOR_SERVER_CODES.includes(error?.code);
    if (error?.code && error.message && readable) {
      return new PublicApiError(error.message, error.code);
    }
  } catch {
    // Not from the API, for example an HTML page from a proxy.
  }
  if (response.status === 413) return new PublicApiError("This file is too large.", "file_too_large");
  if (response.status === 429) {
    return new PublicApiError("There are too many requests right now. Wait a minute and try again.", "limit_reached");
  }
  return new PublicApiError("Something went wrong. Try again in a moment.", "request_failed");
}

async function request<T>(path: string, options: { method?: string; token?: string; json?: unknown; form?: FormData } = {}) {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.json !== undefined) headers["Content-Type"] = "application/json";

  let response: Response;
  try {
    response = await fetch(`${getStoredApiBaseUrl()}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.form ?? (options.json === undefined ? undefined : JSON.stringify(options.json)),
      cache: "no-store",
      credentials: "omit",
    });
  } catch {
    throw new PublicApiError("Could not reach the chat. Check your connection and try again.", "unreachable");
  }
  if (!response.ok) throw await readError(response);
  try {
    return (await response.json()) as T;
  } catch {
    throw new PublicApiError("The answer was cut off. Check your connection and try again.", "unreachable");
  }
}

export const publicApi = {
  getLink: (slug: string) => request<PublicLinkInfo>(`/api/public/links/${encodeURIComponent(slug)}`),
  startSession: (slug: string, userToken: string | null) =>
    request<PublicSession>(`/api/public/links/${encodeURIComponent(slug)}/session`, {
      method: "POST",
      json: userToken ? { user_token: userToken } : {},
    }),
  getChat: (token: string) => request<PublicChatState>("/api/public/chat", { token }),
  sendMessage: (token: string, message: string, newConversation: boolean) =>
    request<PublicChatState>("/api/public/chat", {
      method: "POST",
      token,
      json: { message, new_conversation: newConversation },
    }),
  retry: (token: string) => request<PublicChatState>("/api/public/chat/retry", { method: "POST", token }),
  getDocuments: (token: string) => request<PublicDocument[]>("/api/public/documents", { token }),
  uploadDocument: (token: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<PublicDocument>("/api/public/documents", { method: "POST", token, form });
  },
  deleteDocument: (token: string, documentId: string) =>
    request<unknown>(`/api/public/documents/${encodeURIComponent(documentId)}`, { method: "DELETE", token }),
};
