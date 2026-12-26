import type { AgentDefinition, McpServerConfig } from "@/lib/api";

/** Field errors keyed by the id of the control they belong to, in page order. */
export type FieldErrors = Record<string, string>;

export const MAX_ENTRIES = 12;

const NAME_PATTERN = /^[a-zA-Z0-9_]+$/;
const RESERVED_AGENT_NAMES = new Set(["supervisor", "respond", "FINISH"]);

export interface AgentDraft {
  uid: string;
  /** The entry as stored, so fields this form does not edit survive a save. */
  source?: AgentDefinition;
  name: string;
  description: string;
  system_prompt: string;
  node_names: string[];
}

export interface McpServerDraft {
  uid: string;
  source?: McpServerConfig;
  name: string;
  transport: McpServerConfig["transport"];
  command: string;
  argsText: string;
  url: string;
  requires_approval: boolean;
  /** One `Name: value` per line. */
  headersText: string;
  /** One `NAME=value` per line. */
  envText: string;
  cwd: string;
  agent_names: string[];
}

type PairKind = "headers" | "env";

const PAIR_FORMATS = {
  headers: {
    separator: ":",
    toLine: (name: string, value: string) => `${name}: ${value}`,
    namePattern: /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/,
    example: "Name: value",
  },
  env: {
    separator: "=",
    toLine: (name: string, value: string) => `${name}=${value}`,
    namePattern: /^[^\s=]+$/,
    example: "NAME=value",
  },
};

function pairsToText(kind: PairKind, pairs: Record<string, string> = {}): string {
  return Object.entries(pairs)
    .map(([name, value]) => PAIR_FORMATS[kind].toLine(name, value))
    .join("\n");
}

/** Text that matches what is stored returns the stored values untouched. */
function parsePairs(
  kind: PairKind,
  text: string,
  stored: Record<string, string> = {},
): { pairs: Record<string, string>; error?: string } {
  if (text === pairsToText(kind, stored)) return { pairs: stored };

  const { separator, toLine, namePattern, example } = PAIR_FORMATS[kind];
  const storedLines = new Map(Object.entries(stored).map((entry) => [toLine(...entry), entry]));
  const pairs = new Map<string, string>();
  for (const [index, line] of text.split("\n").entries()) {
    if (!line.trim()) continue;
    const splitAt = line.indexOf(separator);
    const [name, value] = storedLines.get(line) ?? [
      line.slice(0, Math.max(splitAt, 0)).trim(),
      kind === "headers" ? line.slice(splitAt + 1).trim() : line.slice(splitAt + 1),
    ];
    if (!storedLines.has(line) && (splitAt < 1 || !namePattern.test(name) || (kind === "headers" && !value))) {
      return { pairs: stored, error: `Line ${index + 1} is not in the form ${example}.` };
    }
    if (pairs.has(name)) return { pairs: stored, error: `Line ${index + 1} repeats ${name}. Use each name once.` };
    pairs.set(name, value);
  }
  return { pairs: Object.fromEntries(pairs) };
}

let uidCounter = 0;
const nextUid = () => `${(uidCounter += 1)}`;

export const agentFieldId = (uid: string, field: string) => `agent-${uid}-${field}`;
export const serverFieldId = (uid: string, field: string) => `mcp-${uid}-${field}`;
export const isGraphFieldId = (id: string) => id.startsWith("agent-") || id.startsWith("mcp-");

export function toAgentDraft(source?: AgentDefinition): AgentDraft {
  return {
    uid: nextUid(),
    source,
    name: source?.name ?? "",
    description: source?.description ?? "",
    system_prompt: source?.system_prompt ?? "",
    node_names: source?.node_names ?? [],
  };
}

export function toServerDraft(source?: McpServerConfig): McpServerDraft {
  return {
    uid: nextUid(),
    source,
    name: source?.name ?? "",
    transport: source?.transport ?? "stdio",
    command: source?.command ?? "",
    argsText: (source?.args ?? []).join("\n"),
    url: source?.url ?? "",
    requires_approval: source?.requires_approval ?? false,
    headersText: pairsToText("headers", source?.headers),
    envText: pairsToText("env", source?.env),
    cwd: source?.cwd ?? "",
    agent_names: source?.agent_names ?? [],
  };
}

export function fromAgentDraft(draft: AgentDraft): AgentDefinition {
  const keepPrompt = draft.system_prompt !== "" || draft.source?.system_prompt !== undefined;
  return {
    ...draft.source,
    name: draft.name.trim(),
    description: draft.description,
    ...(keepPrompt ? { system_prompt: draft.system_prompt } : {}),
    node_names: draft.node_names,
  };
}

function parseArgs(draft: McpServerDraft): string[] {
  const stored = draft.source?.args ?? [];
  // A stored argument can itself contain a line break, so only split edited text.
  if (draft.argsText === stored.join("\n")) return stored;
  return draft.argsText.split("\n").filter((line) => line.trim() !== "");
}

export function fromServerDraft(draft: McpServerDraft): McpServerConfig {
  return {
    ...draft.source,
    name: draft.name.trim(),
    transport: draft.transport,
    ...(draft.transport === "stdio"
      ? {
          command: draft.command.trim(),
          args: parseArgs(draft),
          env: parsePairs("env", draft.envText, draft.source?.env).pairs,
          cwd: draft.cwd === (draft.source?.cwd ?? "") ? (draft.source?.cwd ?? null) : draft.cwd.trim() || null,
        }
      : {
          url: draft.url.trim(),
          headers: parsePairs("headers", draft.headersText, draft.source?.headers).pairs,
        }),
    requires_approval: draft.requires_approval,
    agent_names: draft.agent_names,
  };
}

function nameError(name: string, previousNames: Set<string>, kind: string): string | undefined {
  if (!name) return `Enter a name for this ${kind}.`;
  if (!NAME_PATTERN.test(name)) return "Use only letters, numbers and underscores.";
  if (name.length > 60) return "Use 60 characters or fewer.";
  if (previousNames.has(name)) return `Another ${kind} is already called ${name}. Use a different name.`;
  return undefined;
}

export function validateAgents(agents: AgentDraft[]): FieldErrors {
  const errors: FieldErrors = {};
  const seen = new Set<string>();
  for (const agent of agents) {
    const name = agent.name.trim();
    const problem =
      nameError(name, seen, "agent") ??
      (RESERVED_AGENT_NAMES.has(name) ? `${name} is a reserved name. Use a different name.` : undefined);
    if (problem) errors[agentFieldId(agent.uid, "name")] = problem;
    seen.add(name);

    if (!agent.description.trim()) {
      errors[agentFieldId(agent.uid, "description")] = "Describe what this agent handles.";
    } else if (agent.description.length > 1000) {
      errors[agentFieldId(agent.uid, "description")] = "Use 1,000 characters or fewer.";
    }
    if (agent.system_prompt.length > 20000) {
      errors[agentFieldId(agent.uid, "instructions")] = "Use 20,000 characters or fewer.";
    }
  }
  return errors;
}

export function validateServers(servers: McpServerDraft[]): FieldErrors {
  const errors: FieldErrors = {};
  const seen = new Set<string>();
  for (const server of servers) {
    const name = server.name.trim();
    const problem = nameError(name, seen, "server");
    if (problem) errors[serverFieldId(server.uid, "name")] = problem;
    seen.add(name);

    if (server.transport === "stdio") {
      const command = server.command.trim();
      if (!command) errors[serverFieldId(server.uid, "command")] = "Enter the command that starts this server.";
      else if (command.length > 500) errors[serverFieldId(server.uid, "command")] = "Use 500 characters or fewer.";
      const envError = parsePairs("env", server.envText, server.source?.env).error;
      if (envError) errors[serverFieldId(server.uid, "env")] = envError;
      if (server.cwd.length > 1000) errors[serverFieldId(server.uid, "cwd")] = "Use 1,000 characters or fewer.";
    } else {
      const url = server.url.trim();
      if (!/^https?:\/\/\S+$/i.test(url)) {
        errors[serverFieldId(server.uid, "url")] = "Enter a URL that starts with http:// or https://.";
      } else if (url.length > 2000) {
        errors[serverFieldId(server.uid, "url")] = "Use 2,000 characters or fewer.";
      }
      const headersError = parsePairs("headers", server.headersText, server.source?.headers).error;
      if (headersError) errors[serverFieldId(server.uid, "headers")] = headersError;
    }
  }
  return errors;
}
