import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";

import { PageContainer } from "@/components/layout/PageContainer";
import { Section } from "@/components/layout/Section";
import { AgentsEditor } from "@/components/projects/AgentsEditor";
import { FormField } from "@/components/projects/FormField";
import {
  fromAgentDraft,
  fromServerDraft,
  isGraphFieldId,
  toAgentDraft,
  toServerDraft,
  validateAgents,
  validateServers,
  type AgentDraft,
  type FieldErrors,
  type McpServerDraft,
} from "@/components/projects/graphConfig";
import { ImportPackageButton } from "@/components/projects/ImportPackageButton";
import { McpServersEditor } from "@/components/projects/McpServersEditor";
import { AsyncState } from "@/components/state/AsyncState";
import { PageSkeleton } from "@/components/state/PageSkeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useProjectTemplates } from "@/domain/intelligence";
import { useLLMProviders } from "@/domain/llmProviders";
import { useProjectNodes } from "@/domain/nodes";
import { useProject, useProjectMutations } from "@/domain/projects";
import type { EngineMode } from "@/lib/api";
import { cn } from "@/lib/utils";

const LEGACY_MODEL_FALLBACKS = ["gpt-4o-mini", "gpt-4", "gpt-3.5-turbo", "claude-3-opus", "claude-3-sonnet", "llama-2", "mistral"];

interface FormState {
  name: string;
  description: string;
  llm_prompt: string;
  template_id: string;
  provider_id: string;
  model_name: string;
  temperature: number;
  /** Kept as typed, so an empty field stays empty instead of becoming NaN. */
  max_tokens: string;
  top_p: number;
  top_k: string;
  engine_mode: EngineMode;
  agents: AgentDraft[];
  mcp_servers: McpServerDraft[];
}

const EMPTY_FORM: FormState = {
  name: "",
  description: "",
  llm_prompt: "",
  template_id: "",
  provider_id: "",
  model_name: "gpt-4o-mini",
  temperature: 0.7,
  max_tokens: "2048",
  top_p: 0.9,
  top_k: "40",
  engine_mode: "classic",
  agents: [],
  mcp_servers: [],
};

const ADVANCED_FIELDS = ["max_tokens", "top_k"];

function textError(value: string, missing: string, max: number): string | undefined {
  if (!value.trim()) return missing;
  if (value.length > max) return `Use ${max.toLocaleString("en-US")} characters or fewer.`;
  return undefined;
}

function wholeNumberError(value: string, max?: number): string | undefined {
  const parsed = Number(value);
  if (value.trim() !== "" && Number.isInteger(parsed) && parsed >= 1 && (max === undefined || parsed <= max)) {
    return undefined;
  }
  return max === undefined
    ? "Enter a whole number of 1 or more."
    : `Enter a whole number from 1 to ${max.toLocaleString("en-US")}.`;
}

/** Limits match the API. Keys follow page order, because focus moves to the first one. */
function validate(form: FormState): FieldErrors {
  const errors: FieldErrors = {};
  const add = (id: string, message?: string) => {
    if (message) errors[id] = message;
  };
  add("name", textError(form.name, "Enter a project name.", 200));
  add("description", textError(form.description, "Enter a description.", 5000));
  add("llm_prompt", textError(form.llm_prompt, "Describe what the assistant should do.", 50000));
  Object.assign(errors, validateAgents(form.agents), validateServers(form.mcp_servers));
  add("max_tokens", wholeNumberError(form.max_tokens, 32768));
  add("top_k", wholeNumberError(form.top_k));
  return errors;
}

export default function ProjectForm() {
  const { id } = useParams();
  // Remount when the project changes, so one project's edits never carry over to another.
  return <ProjectFormContent key={id ?? "new"} id={id} />;
}

function ProjectFormContent({ id }: { id?: string }) {
  const navigate = useNavigate();
  const isEdit = !!id;
  const { createProject, updateProject } = useProjectMutations();
  const templatesQuery = useProjectTemplates();
  const llmProvidersQuery = useLLMProviders();
  const existingProjectQuery = useProject(id);
  const existingProject = existingProjectQuery.data;

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [flaggedFields, setFlaggedFields] = useState<Set<string>>(new Set());
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [revealGraphSettings, setRevealGraphSettings] = useState(false);
  const hasEdits = useRef(false);
  const pendingFocus = useRef<string | null>(null);

  const updateForm = (changes: Partial<FormState>) => {
    hasEdits.current = true;
    setForm((current) => ({ ...current, ...changes }));
  };

  const showGraphSettings = form.engine_mode === "graph" || revealGraphSettings;
  const toolsQuery = useProjectNodes(showGraphSettings ? id : undefined);

  const activeProviders = useMemo(
    () => (llmProvidersQuery.data || []).filter((p) => p.is_active),
    [llmProvidersQuery.data],
  );
  const selectedProvider = activeProviders.find((p) => p.provider_id === form.provider_id);

  // The stored value is always included so a custom model id never renders as
  // blank, then live provider models, then legacy fallbacks.
  // What chats really use once any provider is connected; the stored name is then only a label.
  const providerModel = (selectedProvider ?? activeProviders.find((p) => p.is_default))?.model;
  const modelOptions = useMemo(
    () => [
      ...new Set(
        [form.model_name, selectedProvider?.model, ...activeProviders.map((p) => p.model), ...LEGACY_MODEL_FALLBACKS]
          .map((model) => (model || "").trim())
          .filter(Boolean),
      ),
    ],
    [activeProviders, form.model_name, selectedProvider],
  );

  const handleProviderChange = (value: string) => {
    const nextProviderId = value === "global" ? "" : value;
    // Pinning a provider also pins the displayed model to that provider's
    // model, so the list and detail pages agree after saving.
    const nextProvider = activeProviders.find((p) => p.provider_id === nextProviderId);
    updateForm({
      provider_id: nextProviderId,
      ...(nextProvider?.model ? { model_name: nextProvider.model } : {}),
    });
  };

  useEffect(() => {
    // A failed save rolls the cached project back. Do not let that, or a
    // background refresh, overwrite what the person has typed.
    if (!existingProject || hasEdits.current) return;
    setForm({
      name: existingProject.name,
      description: existingProject.description,
      llm_prompt: existingProject.llm_prompt,
      template_id: "",
      provider_id: existingProject.llm_config.provider_id || "",
      model_name: existingProject.llm_config.model_name || "gpt-4o-mini",
      temperature: existingProject.llm_config.temperature,
      max_tokens: String(existingProject.llm_config.max_tokens),
      top_p: existingProject.llm_config.top_p || 0.9,
      top_k: String(existingProject.llm_config.top_k || 40),
      engine_mode: existingProject.engine_mode || "classic",
      agents: (existingProject.agents || []).map(toAgentDraft),
      mcp_servers: (existingProject.mcp_servers || []).map(toServerDraft),
    });
  }, [existingProject]);

  // If providers load after the project, correct a diverged display model: a
  // pinned model must equal the provider's model (the backend enforces this too).
  useEffect(() => {
    if (!existingProject || !activeProviders.length) return;
    const pinned = activeProviders.find((p) => p.provider_id === (existingProject.llm_config.provider_id || ""));
    if (!pinned) return;
    setForm((current) =>
      current.provider_id === pinned.provider_id && current.model_name !== pinned.model
        ? { ...current, model_name: pinned.model }
        : current,
    );
  }, [activeProviders, existingProject]);

  // Runs after the render that reveals the field, so a collapsed one can take focus.
  useEffect(() => {
    if (!pendingFocus.current) return;
    for (const details of document.querySelectorAll("details")) {
      if (details.querySelector('[aria-invalid="true"]')) details.open = true;
    }
    document.getElementById(pendingFocus.current)?.focus();
    pendingFocus.current = null;
  }, [flaggedFields]);

  // Only fields flagged by the last submit show an error, and it clears once fixed.
  const errors: FieldErrors = Object.fromEntries(
    Object.entries(validate(form)).filter(([fieldId]) => flaggedFields.has(fieldId)),
  );

  const isPending = createProject.isPending || updateProject.isPending;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isPending) return;

    const invalidFields = Object.keys(validate(form));
    setFlaggedFields(new Set(invalidFields));
    if (invalidFields.length) {
      if (invalidFields.some((fieldId) => ADVANCED_FIELDS.includes(fieldId))) setAdvancedOpen(true);
      if (invalidFields.some(isGraphFieldId)) setRevealGraphSettings(true);
      pendingFocus.current = invalidFields[0];
      return;
    }

    const projectData = {
      name: form.name,
      description: form.description,
      llm_prompt: form.llm_prompt,
      llm_config: {
        // Taken from the provider in case its model changed since it was picked.
        model_name: selectedProvider?.model || form.model_name,
        temperature: form.temperature,
        max_tokens: Number(form.max_tokens),
        top_p: form.top_p,
        top_k: Number(form.top_k),
        provider_id: form.provider_id || null,
      },
      template_id: form.template_id || undefined,
      template_variables: {},
      // Always sent: the API replaces the whole project, so omitting these
      // would reset a graph-mode project to classic.
      engine_mode: form.engine_mode,
      agents: form.agents.map(fromAgentDraft),
      mcp_servers: form.mcp_servers.map(fromServerDraft),
    };

    const request = isEdit
      ? updateProject.mutateAsync({ projectId: id!, payload: projectData })
      : createProject.mutateAsync(projectData);
    request
      .then(() => {
        toast.success(isEdit ? "Changes saved" : "Project created");
        navigate("/projects");
      })
      .catch((error) => {
        toast.error(
          error instanceof Error && error.message
            ? error.message
            : "The project could not be saved. Your changes are still in the form, so you can try again.",
        );
      });
  };

  const title = isEdit ? "Edit project" : "New project";

  if (isEdit && existingProjectQuery.isLoading) {
    return <PageSkeleton title={title} description="Loading project settings" />;
  }

  if (isEdit && !existingProject) {
    return (
      <PageContainer title={title} back={{ to: "/projects", label: "Projects" }}>
        <AsyncState
          title="This project could not be loaded"
          description="It may have been deleted, or the API may be unreachable. Try again, or go back to your projects."
          actionLabel="Retry"
          onAction={() => existingProjectQuery.refetch()}
        />
      </PageContainer>
    );
  }

  const templates = isEdit ? [] : (templatesQuery.data || []).slice(0, 2);
  const savedGraphEntries = form.agents.length + form.mcp_servers.length;

  return (
    <PageContainer
      title={title}
      back={isEdit ? { to: `/projects/${id}`, label: "Project" } : { to: "/projects", label: "Projects" }}
      description={
        isEdit
          ? existingProject?.name
          : "Fill in the form, or import a package: a JSON file that holds a project, its prompt and its tools."
      }
      actions={isEdit ? undefined : <ImportPackageButton onImportedWithoutId={() => navigate("/projects")} />}
    >
      <form onSubmit={handleSubmit} noValidate className="max-w-3xl space-y-8">
        {templates.length ? (
          <Section title="Start from a template" description="Optional. Fills the fields below that are still empty.">
            <div className="divide-y overflow-hidden rounded-lg border bg-card">
              {templates.map((template) => {
                const isSelected = form.template_id === template.template_id;
                return (
                  <button
                    key={template.template_id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      updateForm({
                        template_id: template.template_id,
                        name: form.name || template.name,
                        description: form.description || template.description,
                        llm_prompt: form.llm_prompt || template.llm_prompt,
                      })
                    }
                    className={cn(
                      "flex min-h-11 w-full items-center justify-between gap-4 px-4 py-2 text-left transition-colors hover:bg-accent focus-visible:-outline-offset-2",
                      isSelected && "bg-accent",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block break-words text-sm font-medium">{template.name}</span>
                      <span className="line-clamp-2 text-sm text-muted-foreground">{template.description}</span>
                    </span>
                    {isSelected ? <span className="shrink-0 text-xs text-muted-foreground">Selected</span> : null}
                  </button>
                );
              })}
            </div>
          </Section>
        ) : null}

        <Section title="About">
          <div className="space-y-5">
            <FormField id="name" label="Name" error={errors.name}>
              {(control) => (
                <Input
                  {...control}
                  aria-required
                  value={form.name}
                  onChange={(event) => updateForm({ name: event.target.value })}
                  placeholder="Clinic booking assistant"
                  autoComplete="off"
                />
              )}
            </FormField>
            <FormField
              id="description"
              label="Description"
              error={errors.description}
              hint={`Shown in the project list. ${form.description.length.toLocaleString("en-US")} characters.`}
            >
              {(control) => (
                <Textarea
                  {...control}
                  aria-required
                  rows={2}
                  value={form.description}
                  onChange={(event) => updateForm({ description: event.target.value })}
                  placeholder="Finds doctors and books appointments"
                />
              )}
            </FormField>
            <FormField
              id="llm_prompt"
              label="What the assistant should do"
              error={errors.llm_prompt}
              hint={`This is the system prompt. ${form.llm_prompt.length.toLocaleString("en-US")} characters.`}
            >
              {(control) => (
                <Textarea
                  {...control}
                  aria-required
                  rows={10}
                  value={form.llm_prompt}
                  onChange={(event) => updateForm({ llm_prompt: event.target.value })}
                  placeholder="You help patients find a doctor and book an appointment. Ask for the city before you search."
                />
              )}
            </FormField>
          </div>
        </Section>

        <Section title="Model" className="border-t pt-6">
          <div className="grid gap-5 md:grid-cols-2">
            <FormField
              id="llm_provider"
              label="Provider"
              hint={
                selectedProvider
                  ? `This project uses only ${selectedProvider.name}.`
                  : form.provider_id
                    ? "The saved provider is not in the list of active providers."
                    : "Uses the default provider, then the others if it fails. Pick one to use only that provider."
              }
            >
              {(control) => (
                <Select value={form.provider_id || "global"} onValueChange={(value) => value && handleProviderChange(value)}>
                  <SelectTrigger {...control}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="global">Default provider</SelectItem>
                    {form.provider_id && !selectedProvider ? (
                      <SelectItem value={form.provider_id}>
                        {llmProvidersQuery.isLoading ? "Loading saved provider..." : "Saved provider (unavailable)"}
                      </SelectItem>
                    ) : null}
                    {activeProviders.map((provider) => (
                      <SelectItem key={provider.provider_id} value={provider.provider_id}>
                        {provider.name}: {provider.model}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </FormField>
            <FormField
              id="model"
              label="Model"
              hint={
                providerModel
                  ? "Comes from the provider. Change it on the LLM providers page."
                  : "No provider is connected yet, so chats cannot use a model until you add one."
              }
            >
              {(control) => (
                <Select
                  value={providerModel || form.model_name}
                  // The select reports "" when its value changes before the matching option exists.
                  onValueChange={(value) => value && updateForm({ model_name: value })}
                  disabled={!!providerModel}
                >
                  <SelectTrigger {...control} className="font-mono">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {modelOptions.map((model) => (
                      <SelectItem key={model} value={model} className="font-mono">
                        {model}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </FormField>
          </div>
          {llmProvidersQuery.isError && !llmProvidersQuery.data ? (
            <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 text-sm">
              <p className="text-destructive">Providers could not be loaded. The saved choice is kept.</p>
              <Button type="button" variant="outline" size="sm" onClick={() => llmProvidersQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : null}
        </Section>

        <Section title="How it runs" className="border-t pt-6">
          <div className="space-y-6">
            <FormField
              id="engine_mode"
              label="Mode"
              hint={
                form.engine_mode === "graph"
                  ? "Can call several tools in a row, pause for approval, save its progress in a conversation, and use agents and MCP servers. Needs an OpenAI-compatible provider."
                  : "Calls one tool per message at most. Agents, MCP servers and approvals need Graph."
              }
            >
              {(control) => (
                <Select
                  value={form.engine_mode}
                  onValueChange={(value) => updateForm({ engine_mode: value as EngineMode })}
                >
                  <SelectTrigger {...control}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="classic">Classic: one tool call per message</SelectItem>
                    <SelectItem value="graph">Graph: several steps per message</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </FormField>

            {form.engine_mode === "classic" && savedGraphEntries ? (
              <p className="text-sm text-muted-foreground">
                This project's agents ({form.agents.length}) and MCP servers ({form.mcp_servers.length}) are kept, but
                Classic does not use them.
              </p>
            ) : null}

            {showGraphSettings ? (
              <>
                <AgentsEditor
                  agents={form.agents}
                  onChange={(agents) => updateForm({ agents })}
                  errors={errors}
                  projectTools={{
                    projectId: id,
                    tools: toolsQuery.data,
                    isLoading: toolsQuery.isLoading,
                    isError: toolsQuery.isError,
                    retry: () => toolsQuery.refetch(),
                  }}
                />
                <McpServersEditor
                  servers={form.mcp_servers}
                  onChange={(mcp_servers) => updateForm({ mcp_servers })}
                  errors={errors}
                  agentNames={form.agents.map((agent) => agent.name.trim()).filter(Boolean)}
                />
              </>
            ) : null}
          </div>
        </Section>

        <section aria-labelledby="advanced-heading" className="border-t pt-6">
          <h2 id="advanced-heading" className="text-base">
            <button
              type="button"
              aria-expanded={advancedOpen}
              aria-controls="advanced-parameters"
              onClick={() => setAdvancedOpen((open) => !open)}
              className="flex min-h-11 w-full items-center justify-between gap-3 rounded-sm text-left hover:text-muted-foreground lg:min-h-9"
            >
              Advanced parameters
              <ChevronDown className={cn("h-4 w-4 shrink-0", advancedOpen && "rotate-180")} aria-hidden="true" />
            </button>
          </h2>
          {/* Hidden rather than unmounted, so focus can move to an invalid field inside it. */}
          <div id="advanced-parameters" hidden={!advancedOpen} className="pt-4">
            <div className="grid gap-5 md:grid-cols-2">
              <RangeField
                id="temperature"
                label="Temperature"
                hint="Lower gives more consistent answers. Higher gives more varied ones."
                value={form.temperature}
                onChange={(temperature) => updateForm({ temperature })}
              />
              <RangeField
                id="top_p"
                label="Top P"
                hint="Lower limits the model to its likeliest words."
                value={form.top_p}
                onChange={(top_p) => updateForm({ top_p })}
              />
              <FormField
                id="max_tokens"
                label="Max tokens"
                hint="The longest reply the model may write, from 1 to 32,768."
                error={errors.max_tokens}
              >
                {(control) => (
                  <Input
                    {...control}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={32768}
                    value={form.max_tokens}
                    onChange={(event) => updateForm({ max_tokens: event.target.value })}
                  />
                )}
              </FormField>
              <FormField
                id="top_k"
                label="Top K"
                hint="How many candidate words the model considers at each step."
                error={errors.top_k}
              >
                {(control) => (
                  <Input
                    {...control}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={form.top_k}
                    onChange={(event) => updateForm({ top_k: event.target.value })}
                  />
                )}
              </FormField>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap gap-2 border-t pt-6">
          <Button type="submit" disabled={isPending}>
            {isEdit ? (isPending ? "Saving..." : "Save changes") : isPending ? "Creating..." : "Create project"}
          </Button>
          <Button asChild variant="ghost">
            <Link to="/projects">Cancel</Link>
          </Button>
        </div>
      </form>
    </PageContainer>
  );
}

interface RangeFieldProps {
  id: string;
  label: string;
  hint: string;
  value: number;
  onChange: (value: number) => void;
}

/** A native range input: the shared Slider's thumb cannot be given an accessible name. */
function RangeField({ id, label, hint, value, onChange }: RangeFieldProps) {
  return (
    <FormField id={id} label={label} hint={hint}>
      {(control) => (
        <div className="flex items-center gap-3">
          <input
            {...control}
            type="range"
            min={0}
            max={1}
            step={0.1}
            value={value}
            aria-valuetext={String(value)}
            onChange={(event) => onChange(Number(event.target.value))}
            className="h-11 min-w-0 flex-1 accent-primary lg:h-9"
          />
          <output htmlFor={id} className="w-10 text-right text-sm tabular-nums">
            {value}
          </output>
        </div>
      )}
    </FormField>
  );
}
