import { useRef } from "react";
import { Plus } from "lucide-react";

import { RuntimeTag } from "@/components/nodes/RuntimeTag";
import { FormField } from "@/components/projects/FormField";
import {
  agentFieldId,
  MAX_ENTRIES,
  toAgentDraft,
  type AgentDraft,
  type FieldErrors,
} from "@/components/projects/graphConfig";
import { RemoveEntryButton } from "@/components/projects/RemoveEntryButton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Node } from "@/lib/api";

export interface ProjectTools {
  /** Missing when the project has not been created yet. */
  projectId?: string;
  tools?: Node[];
  isLoading: boolean;
  isError: boolean;
  retry: () => void;
}

interface AgentsEditorProps {
  agents: AgentDraft[];
  onChange: (agents: AgentDraft[]) => void;
  errors: FieldErrors;
  projectTools: ProjectTools;
}

export function AgentsEditor({ agents, onChange, errors, projectTools }: AgentsEditorProps) {
  const addButtonRef = useRef<HTMLButtonElement>(null);

  const patch = (uid: string, changes: Partial<AgentDraft>) =>
    onChange(agents.map((agent) => (agent.uid === uid ? { ...agent, ...changes } : agent)));

  const add = () => {
    const draft = toAgentDraft();
    onChange([...agents, draft]);
    requestAnimationFrame(() => document.getElementById(agentFieldId(draft.uid, "name"))?.focus());
  };

  const remove = (uid: string) => {
    onChange(agents.filter((agent) => agent.uid !== uid));
    requestAnimationFrame(() => addButtonRef.current?.focus());
  };

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm">Agents</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Optional. With no agents, one assistant can use every tool. With agents, a supervisor passes each request to the
          agent that fits it.
        </p>
      </div>

      {agents.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {agents.map((agent, index) => {
            const title = agent.name.trim() || `Agent ${index + 1}`;
            const id = (field: string) => agentFieldId(agent.uid, field);
            return (
              <li key={agent.uid} className="space-y-4 p-4">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="min-w-0 truncate text-sm" title={title}>
                    {title}
                  </h4>
                  <RemoveEntryButton
                    itemLabel={agent.name.trim() ? `agent ${title}` : title}
                    description="Its description, instructions and tool selection are removed when you save the project."
                    needsConfirmation={!!agent.source}
                    onRemove={() => remove(agent.uid)}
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
                        value={agent.name}
                        onChange={(event) => patch(agent.uid, { name: event.target.value })}
                        autoComplete="off"
                        spellCheck={false}
                        className="font-mono"
                      />
                    )}
                  </FormField>
                  <FormField
                    id={id("description")}
                    label="Description"
                    hint="What this agent handles. The supervisor uses it to choose an agent."
                    error={errors[id("description")]}
                  >
                    {(control) => (
                      <Textarea
                        {...control}
                        aria-required
                        rows={2}
                        value={agent.description}
                        onChange={(event) => patch(agent.uid, { description: event.target.value })}
                      />
                    )}
                  </FormField>
                </div>

                <FormField id={id("instructions")} label="Instructions" optional error={errors[id("instructions")]}>
                  {(control) => (
                    <Textarea
                      {...control}
                      rows={3}
                      value={agent.system_prompt}
                      onChange={(event) => patch(agent.uid, { system_prompt: event.target.value })}
                    />
                  )}
                </FormField>

                <AgentTools
                  agent={agent}
                  projectTools={projectTools}
                  onChange={(node_names) => patch(agent.uid, { node_names })}
                />
              </li>
            );
          })}
        </ul>
      ) : null}

      {agents.length < MAX_ENTRIES ? (
        <Button ref={addButtonRef} type="button" variant="outline" onClick={add}>
          <Plus aria-hidden="true" />
          Add agent
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">A project can have up to {MAX_ENTRIES} agents.</p>
      )}
    </div>
  );
}

interface AgentToolsProps {
  agent: AgentDraft;
  projectTools: ProjectTools;
  onChange: (names: string[]) => void;
}

function AgentTools({ agent, projectTools, onChange }: AgentToolsProps) {
  const { projectId, tools, isLoading, isError, retry } = projectTools;
  const toolByName = new Map((tools ?? []).map((tool) => [tool.name, tool]));
  // Stored names stay listed after being unticked, so a missing one can be ticked again.
  const names = [...new Set([...toolByName.keys(), ...(agent.source?.node_names ?? []), ...agent.node_names])];
  const hasMissing = !!tools && agent.node_names.some((name) => !toolByName.has(name));

  const toggle = (name: string, checked: boolean) =>
    onChange(checked ? [...agent.node_names, name] : agent.node_names.filter((item) => item !== name));

  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-medium">Tools this agent can use</legend>

      {!projectId ? (
        <p className="text-sm text-muted-foreground">
          You can assign tools after you create the project and add tools to it.
        </p>
      ) : null}
      {projectId && isLoading ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading tools...
        </p>
      ) : null}
      {projectId && isError && !tools ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          <p className="text-destructive">The project's tools could not be loaded. Saved selections are kept.</p>
          <Button type="button" variant="outline" size="sm" onClick={retry}>
            Retry
          </Button>
        </div>
      ) : null}
      {projectId && tools && !tools.length ? (
        <p className="text-sm text-muted-foreground">
          This project has no tools yet. Save your changes, add tools on the project page, then assign them here.
        </p>
      ) : null}

      {names.length ? (
        <ul className="max-h-64 divide-y overflow-y-auto rounded-md border">
          {names.map((name, index) => {
            const tool = toolByName.get(name);
            const missing = !!tools && !tool;
            const checkboxId = agentFieldId(agent.uid, `tool-${index}`);
            return (
              <li key={name} className="flex items-center gap-3 px-3">
                <Checkbox
                  id={checkboxId}
                  checked={agent.node_names.includes(name)}
                  onCheckedChange={(checked) => toggle(name, checked === true)}
                />
                <label
                  htmlFor={checkboxId}
                  className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 py-1.5 text-sm lg:min-h-9"
                >
                  <span className="min-w-0 break-all font-mono">{name}</span>
                  {tool ? <RuntimeTag runtime={tool.runtime} /> : null}
                  {missing ? <span className="text-xs text-destructive">Missing from this project</span> : null}
                </label>
              </li>
            );
          })}
        </ul>
      ) : null}

      {hasMissing ? (
        <p className="text-sm text-destructive">
          Graph chats fail while an agent has a missing tool. Untick it, or add a tool with the same name.
        </p>
      ) : null}
    </fieldset>
  );
}
