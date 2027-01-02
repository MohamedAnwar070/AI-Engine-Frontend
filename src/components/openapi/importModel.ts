import type { OpenApiInput, OpenApiOperation, OpenApiPreview, OpenApiSource, OpenApiUserField } from "@/lib/api";

/** Limit of the API for one import. */
export const MAX_SELECTED = 100;
export const MAX_FILE_CHARS = 5_000_000;

export type SourceKind = "file" | "text" | "url";

export interface SourceDraft {
  kind: SourceKind;
  text: string;
  url: string;
  file: { name: string; text: string } | null;
}

export const EMPTY_SOURCE: SourceDraft = { kind: "file", text: "", url: "", file: null };

export const USER_FIELD_OPTIONS: Array<{ value: OpenApiUserField; label: string }> = [
  { value: "user.id", label: "User id" },
  { value: "user.email", label: "User email" },
  { value: "user.name", label: "User name" },
  { value: "user.token", label: "User's API token" },
];

/** An input of the chosen operations, listed once however many operations share it. */
export interface ApiParameter {
  name: string;
  locations: string[];
  operations: string[];
  looksPersonal: boolean;
}

const PERSON = "user|customer|client|account|member|patient|owner|person|buyer|subscriber|employee|student|guest|tenant";
const PERSON_ID = new RegExp(`(^|_)(${PERSON})(_?(id|uuid|guid|no|number|key|ref|code))?$`);
const NESTED_PERSON_ID = new RegExp(`\\b(${PERSON})[_-]?(id|uuid|guid)\\b`, "i");

const toWords = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .toLowerCase();

/** A guess from the name alone, so the screen presents it as one. */
export const looksLikePersonId = (name: string) => PERSON_ID.test(toWords(name));

/** The server cannot bind this input: it is a list, an object, or the whole body. */
const isStructured = (input: OpenApiInput) => input.type === "object" || input.type === "array";

export function listParameters(operations: OpenApiOperation[]): ApiParameter[] {
  const found = new Map<string, ApiParameter>();
  for (const operation of operations) {
    for (const input of operation.inputs) {
      if (isStructured(input)) continue;
      // The path /users/{id} names a person as clearly as user_id does.
      const parent = operation.path.split(`/{${input.name}}`)[0].split("/").pop() ?? "";
      const looksPersonal =
        looksLikePersonId(input.name) ||
        (input.location === "path" && /^(id|uuid)$/i.test(input.name) && looksLikePersonId(parent.replace(/s$/, "")));
      const entry = found.get(input.name) ?? { name: input.name, locations: [], operations: [], looksPersonal: false };
      if (!entry.locations.includes(input.location)) entry.locations.push(input.location);
      if (!entry.operations.includes(operation.name)) entry.operations.push(operation.name);
      entry.looksPersonal = entry.looksPersonal || looksPersonal;
      found.set(input.name, entry);
    }
  }
  return [...found.values()].sort(
    (a, b) => Number(b.looksPersonal) - Number(a.looksPersonal) || a.name.localeCompare(b.name),
  );
}

/** Operations with a person's id inside a structured input, which cannot be filled in from the user. */
export const operationsWithNestedId = (operations: OpenApiOperation[]) =>
  operations.filter((operation) =>
    operation.inputs.some(
      (input) => isStructured(input) && (looksLikePersonId(input.name) || NESTED_PERSON_ID.test(input.description)),
    ),
  );

/** The first address in the file, completed when it is relative to where the file came from. */
export function suggestBaseUrl(preview: OpenApiPreview, source: OpenApiSource): string {
  const first = preview.base_urls[0] ?? "";
  if (!first || /^https?:\/\//i.test(first) || !("url" in source)) return first;
  try {
    return new URL(first, source.url).toString().replace(/\/$/, "");
  } catch {
    return first;
  }
}

export function baseUrlError(value: string): string | undefined {
  if (/[{}]/.test(value)) return "Replace the part in curly brackets with its real value.";
  try {
    const url = new URL(value);
    if (!/^https?:\/\//i.test(value) || !["http:", "https:"].includes(url.protocol)) throw new Error();
    if (url.search || url.hash || url.username || url.password) {
      return "Leave out the sign-in, the question mark and the # sign.";
    }
    return undefined;
  } catch {
    return "Enter a full address that starts with http:// or https://.";
  }
}

export type AuthMode = "user" | "server" | "none";

/** The header to sign in with, as far as the file says. */
export function suggestAuth(preview: OpenApiPreview): { mode: AuthMode; header: string; prefix: string } {
  const scheme = preview.auth.find((item) => item.location === "header" && item.header);
  return {
    mode: scheme ? "user" : "none",
    header: scheme?.header ?? "Authorization",
    prefix: scheme?.type === "apiKey" ? "" : scheme?.type === "basic" ? "Basic" : "Bearer",
  };
}
