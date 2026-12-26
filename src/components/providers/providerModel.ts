import type { LLMCatalogEntry, LLMProvider, LLMProviderKey } from "@/lib/api";

export type AuthType = "bearer" | "x-api-key" | "query" | "none";
export type ApiFormat = "chat-completions" | "anthropic-messages" | "responses";
export type Tier = "free" | "paid" | "trial";

export const API_FORMAT_OPTIONS: Array<{ value: ApiFormat; label: string }> = [
  { value: "anthropic-messages", label: "Anthropic messages (/v1/messages)" },
  { value: "chat-completions", label: "Chat completions (/chat/completions)" },
  { value: "responses", label: "Responses (/responses)" },
];

export const AUTH_OPTIONS: Array<{ value: AuthType; label: string }> = [
  { value: "bearer", label: "Bearer token (default)" },
  { value: "x-api-key", label: "x-api-key header" },
  { value: "query", label: "Query parameter" },
  { value: "none", label: "None (open endpoint)" },
];

export const TIER_OPTIONS: Array<{ value: Tier; label: string }> = [
  { value: "free", label: "Free" },
  { value: "paid", label: "Paid" },
  { value: "trial", label: "Trial" },
];

export const PROVIDER_OPTIONS: Array<{ value: LLMProviderKey; label: string }> = [
  { value: "gemini", label: "Gemini" },
  { value: "groq", label: "Groq" },
  { value: "openrouter", label: "OpenRouter" },
  { value: "github", label: "GitHub Models" },
  { value: "openai", label: "OpenAI" },
  { value: "anthropic", label: "Anthropic" },
  { value: "deepseek", label: "DeepSeek" },
  { value: "mistral", label: "Mistral" },
  { value: "custom", label: "Custom endpoint" },
];

const VENDOR_BASE_URLS: Record<string, string> = {
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai/",
  groq: "https://api.groq.com/openai/v1",
  openrouter: "https://openrouter.ai/api/v1",
  github: "https://models.github.ai/inference",
};

/** The server rejects model ids without a prefix for these providers. */
const PREFIXED_MODEL_EXAMPLES: Record<string, string> = {
  gemini: "gemini/gemini-3.5-flash-lite",
  groq: "groq/llama-3.3-70b-versatile",
  openrouter: "openrouter/meta-llama/llama-3.3-70b-instruct:free",
  github: "github/gpt-4o-mini",
};

export function modelIdHint(provider: string): string {
  const example = PREFIXED_MODEL_EXAMPLES[provider];
  return example ? `Include the provider prefix, for example ${example}` : "Exactly as the endpoint expects it.";
}

export interface ProviderGroup {
  key: string;
  /** Id of the oldest model row. Stays the same when the base URL changes. */
  anchorId: string;
  provider: string;
  label: string;
  isCustom: boolean;
  baseUrl: string;
  authType: AuthType;
  apiFormat: ApiFormat;
  getKeyUrl: string;
  docsUrl: string;
  tier: Tier;
  enabled: boolean;
  keyHint: string;
  rows: LLMProvider[];
}

export function groupProviders(providers: LLMProvider[], catalog: LLMCatalogEntry[]): ProviderGroup[] {
  const byKey = new Map<string, LLMProvider[]>();
  for (const row of providers) {
    const key = row.provider === "custom" ? `custom:${row.base_url}` : `vendor:${row.provider}`;
    byKey.set(key, [...(byKey.get(key) ?? []), row]);
  }

  return [...byKey.entries()]
    .map(([key, rows]) => {
      const first = rows[0];
      // The server lists the default first, so naming a group after rows[0] would rename it on every default change.
      const oldest = rows.reduce((a, b) => (b.created_at < a.created_at ? b : a));
      const isCustom = first.provider === "custom";
      const preset = catalog.find((entry) => entry.provider === first.provider);
      return {
        key,
        anchorId: oldest.provider_id,
        provider: first.provider,
        label: isCustom
          ? oldest.name
          : PROVIDER_OPTIONS.find((option) => option.value === first.provider)?.label ?? preset?.label ?? first.provider,
        isCustom,
        baseUrl: first.base_url || VENDOR_BASE_URLS[first.provider] || "",
        authType: (first.auth_type as AuthType) || "bearer",
        apiFormat: (first.api_format as ApiFormat) || "chat-completions",
        getKeyUrl: preset?.get_key_url ?? "",
        docsUrl: first.docs_url || preset?.docs_url || "",
        tier: first.tier,
        enabled: rows.some((row) => row.is_active),
        keyHint: rows.find((row) => row.has_api_key && row.api_key_hint)?.api_key_hint ?? "",
        rows,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** The model an unpinned chat uses: the enabled default, else the first enabled row (the server sorts by priority). */
export function getActiveDefault(providers: LLMProvider[]): LLMProvider | undefined {
  return providers.find((row) => row.is_default && row.is_active) ?? providers.find((row) => row.is_active);
}

export function needsKey(row: LLMProvider): boolean {
  return !row.has_api_key && row.auth_type !== "none";
}

export function formatContext(tokens?: number | null): string | null {
  if (tokens == null || tokens <= 0) return null;
  if (tokens < 1000) return String(tokens);
  const thousands = tokens / 1000;
  return `${Number.isInteger(thousands) ? thousands : thousands.toFixed(1)}K`;
}

export function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/** Waits for every request, so one failure does not hide which of the others went through. */
export async function settleAll(requests: Promise<unknown>[]): Promise<void> {
  const results = await Promise.allSettled(requests);
  const failures = results.filter((result): result is PromiseRejectedResult => result.status === "rejected");
  if (!failures.length) return;
  const reason = errorText(failures[0].reason, "The server gave no reason.");
  throw new Error(requests.length === 1 ? reason : `${failures.length} of ${requests.length} models were not updated. ${reason}`);
}
