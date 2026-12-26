import { useRef } from "react";
import { ChevronRight, Plus } from "lucide-react";

import { FormField } from "@/components/projects/FormField";
import {
  MAX_ENTRIES,
  serverFieldId,
  toServerDraft,
  type FieldErrors,
  type McpServerDraft,
} from "@/components/projects/graphConfig";
import { RemoveEntryButton } from "@/components/projects/RemoveEntryButton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const STORED_VALUES_NOTE = "Values are stored with the project and readable through the API by anyone who can view it.";
const SUMMARY_CLASS =
  "flex min-h-11 list-none items-center gap-1 rounded-sm text-sm font-medium hover:text-muted-foreground lg:min-h-6 [&::-webkit-details-marker]:hidden";

interface McpServersEditorProps {
  servers: McpServerDraft[];
  onChange: (servers: McpServerDraft[]) => void;
  errors: FieldErrors;
  /** Names of the agents currently in the form. */
  agentNames: string[];
}

export function McpServersEditor({ servers, onChange, errors, agentNames }: McpServersEditorProps) {
  const addButtonRef = useRef<HTMLButtonElement>(null);

  const patch = (uid: string, changes: Partial<McpServerDraft>) =>
    onChange(servers.map((server) => (server.uid === uid ? { ...server, ...changes } : server)));

  const add = () => {
    const draft = toServerDraft();
    onChange([...servers, draft]);
    requestAnimationFrame(() => document.getElementById(serverFieldId(draft.uid, "name"))?.focus());
  };

  const remove = (uid: string) => {
    onChange(servers.filter((server) => server.uid !== uid));
    requestAnimationFrame(() => addButtonRef.current?.focus());
  };

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm">MCP servers</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Optional. Outside servers whose tools this project can also use.
        </p>
      </div>

      {servers.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {servers.map((server, index) => {
            const title = server.name.trim() || `Server ${index + 1}`;
            const id = (field: string) => serverFieldId(server.uid, field);
            return (
              <li key={server.uid} className="space-y-4 p-4">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="min-w-0 truncate text-sm" title={title}>
                    {title}
                  </h4>
                  <RemoveEntryButton
                    itemLabel={server.name.trim() ? `server ${title}` : title}
                    description="Its connection settings, including any saved environment variables and headers, are removed when you save the project."
                    needsConfirmation={!!server.source}
                    onRemove={() => remove(server.uid)}
                  />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <FormField
                    id={id("name")}
                    label="Name"
                    hint="Letters, numbers and underscores."
                    error={errors[id("name")]}
                  >
                    {(control) => (
                      <Input
                        {...control}
                        aria-required
                        value={server.name}
                        onChange={(event) => patch(server.uid, { name: event.target.value })}
                        autoComplete="off"
                        spellCheck={false}
                        className="font-mono"
                      />
                    )}
                  </FormField>
                  <FormField
                    id={id("transport")}
                    label="Transport"
                    hint={
                      server.transport === "stdio"
                        ? "The command runs on the server that hosts Perfect Engine, not on your computer."
                        : "Connects to a server that is already running at a URL."
                    }
                  >
                    {(control) => (
                      <Select
                        value={server.transport}
                        onValueChange={(value) =>
                          patch(server.uid, { transport: value as McpServerDraft["transport"] })
                        }
                      >
                        <SelectTrigger {...control}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="stdio">stdio (run a command)</SelectItem>
                          <SelectItem value="streamable_http">Streamable HTTP (URL)</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  </FormField>
                </div>

                {server.transport === "stdio" ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    <FormField id={id("command")} label="Command" error={errors[id("command")]}>
                      {(control) => (
                        <Input
                          {...control}
                          aria-required
                          value={server.command}
                          onChange={(event) => patch(server.uid, { command: event.target.value })}
                          placeholder="npx"
                          autoComplete="off"
                          spellCheck={false}
                          className="font-mono"
                        />
                      )}
                    </FormField>
                    <FormField id={id("args")} label="Arguments" optional hint="One per line.">
                      {(control) => (
                        <Textarea
                          {...control}
                          rows={3}
                          value={server.argsText}
                          onChange={(event) => patch(server.uid, { argsText: event.target.value })}
                          spellCheck={false}
                          className="font-mono"
                        />
                      )}
                    </FormField>
                  </div>
                ) : (
                  <FormField id={id("url")} label="URL" error={errors[id("url")]}>
                    {(control) => (
                      <Input
                        {...control}
                        type="url"
                        aria-required
                        value={server.url}
                        onChange={(event) => patch(server.uid, { url: event.target.value })}
                        placeholder="https://example.com/mcp"
                        autoComplete="off"
                        className="font-mono"
                      />
                    )}
                  </FormField>
                )}

                <div className="flex items-center gap-3">
                  <Checkbox
                    id={id("approval")}
                    checked={server.requires_approval}
                    onCheckedChange={(checked) => patch(server.uid, { requires_approval: checked === true })}
                  />
                  <label htmlFor={id("approval")} className="flex min-h-11 items-center text-sm lg:min-h-6">
                    Require approval before any of this server's tools run
                  </label>
                </div>

                {/* `open` is only the starting state. ProjectForm opens these when a field inside is invalid. */}
                {server.transport === "stdio" ? (
                  <details
                    key="stdio"
                    className="group"
                    open={!!server.source?.cwd || Object.keys(server.source?.env ?? {}).length > 0}
                  >
                    <summary className={SUMMARY_CLASS}>
                      <ChevronRight className="h-4 w-4 shrink-0 group-open:rotate-90" aria-hidden="true" />
                      Environment and folder
                    </summary>
                    <div className="mt-3 grid gap-4 md:grid-cols-2">
                      <FormField
                        id={id("env")}
                        label="Environment variables"
                        optional
                        hint={`One NAME=value per line. ${STORED_VALUES_NOTE}`}
                        error={errors[id("env")]}
                      >
                        {(control) => (
                          <Textarea
                            {...control}
                            rows={3}
                            value={server.envText}
                            onChange={(event) => patch(server.uid, { envText: event.target.value })}
                            autoComplete="off"
                            spellCheck={false}
                            className="font-mono"
                          />
                        )}
                      </FormField>
                      <FormField
                        id={id("cwd")}
                        label="Working folder"
                        optional
                        hint="The folder the command runs in, on the server that hosts Perfect Engine."
                        error={errors[id("cwd")]}
                      >
                        {(control) => (
                          <Input
                            {...control}
                            value={server.cwd}
                            onChange={(event) => patch(server.uid, { cwd: event.target.value })}
                            autoComplete="off"
                            spellCheck={false}
                            className="font-mono"
                          />
                        )}
                      </FormField>
                    </div>
                  </details>
                ) : (
                  <details key="http" className="group" open={Object.keys(server.source?.headers ?? {}).length > 0}>
                    <summary className={SUMMARY_CLASS}>
                      <ChevronRight className="h-4 w-4 shrink-0 group-open:rotate-90" aria-hidden="true" />
                      Headers
                    </summary>
                    <FormField
                      id={id("headers")}
                      label="Request headers"
                      optional
                      hint={`One Name: value per line. ${STORED_VALUES_NOTE}`}
                      error={errors[id("headers")]}
                      className="mt-3"
                    >
                      {(control) => (
                        <Textarea
                          {...control}
                          rows={3}
                          value={server.headersText}
                          onChange={(event) => patch(server.uid, { headersText: event.target.value })}
                          autoComplete="off"
                          spellCheck={false}
                          className="font-mono"
                        />
                      )}
                    </FormField>
                  </details>
                )}

                <ServerAgents
                  server={server}
                  agentNames={agentNames}
                  onChange={(agent_names) => patch(server.uid, { agent_names })}
                />
              </li>
            );
          })}
        </ul>
      ) : null}

      {servers.length < MAX_ENTRIES ? (
        <Button ref={addButtonRef} type="button" variant="outline" onClick={add}>
          <Plus aria-hidden="true" />
          Add MCP server
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">A project can have up to {MAX_ENTRIES} MCP servers.</p>
      )}
    </div>
  );
}

interface ServerAgentsProps {
  server: McpServerDraft;
  agentNames: string[];
  onChange: (names: string[]) => void;
}

function ServerAgents({ server, agentNames, onChange }: ServerAgentsProps) {
  if (!agentNames.length) {
    return server.agent_names.length ? (
      <p className="break-words text-xs text-muted-foreground">
        This server is limited to {server.agent_names.join(", ")}. The limit is kept, and applies once the project has
        agents.
      </p>
    ) : null;
  }

  // Stored names stay listed after being unticked, so an unmatched one can be ticked again.
  const names = [...new Set([...agentNames, ...(server.source?.agent_names ?? []), ...server.agent_names])];
  const hasUnmatched = server.agent_names.some((name) => !agentNames.includes(name));
  const hintId = serverFieldId(server.uid, "agents-hint");

  return (
    <fieldset aria-describedby={hintId} className="min-w-0 space-y-2">
      <legend className="text-sm font-medium">Which agents may use it</legend>
      <p id={hintId} className="text-xs text-muted-foreground">
        With none ticked, every agent may use it.
      </p>
      <ul className="max-h-64 divide-y overflow-y-auto rounded-md border">
        {names.map((name, index) => {
          const checkboxId = serverFieldId(server.uid, `agent-${index}`);
          return (
            <li key={name} className="flex items-center gap-3 px-3">
              <Checkbox
                id={checkboxId}
                checked={server.agent_names.includes(name)}
                onCheckedChange={(checked) =>
                  onChange(
                    checked === true
                      ? [...server.agent_names, name]
                      : server.agent_names.filter((item) => item !== name),
                  )
                }
              />
              <label
                htmlFor={checkboxId}
                className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-2 py-1.5 text-sm lg:min-h-9"
              >
                <span className="min-w-0 break-all font-mono">{name}</span>
                {agentNames.includes(name) ? null : (
                  <span className="text-xs text-destructive">No agent has this name</span>
                )}
              </label>
            </li>
          );
        })}
      </ul>
      {hasUnmatched ? (
        <p className="text-sm text-destructive">
          If you renamed an agent, tick its new name. Otherwise it cannot use this server's tools.
        </p>
      ) : null}
    </fieldset>
  );
}
