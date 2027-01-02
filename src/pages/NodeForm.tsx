import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { PageContainer } from "@/components/layout/PageContainer";
import { Section } from "@/components/layout/Section";
import { NodeTestDialog } from "@/components/nodes/NodeTestDialog";
import { SchemaBuilder, type SchemaField } from "@/components/nodes/SchemaBuilder";
import { AsyncState } from "@/components/state/AsyncState";
import { PageSkeleton } from "@/components/state/PageSkeleton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useNode, useNodeMutations } from "@/domain/nodes";
import type { HttpToolConfig, NodeRuntime, NodeSchema } from "@/lib/api";

const DEFAULT_JS_CODE = `async function executeNode(inputs) {
  // Access inputs: inputs.field_name
  // fetch is available; require() is allowlisted (http/https/crypto/...)

  return {
    success: true,
    echo: inputs,
  };
}`;

const DEFAULT_PYTHON_CODE = `def execute_node(inputs):
    # Prefer stdlib allowlisted modules only
    return {
        "success": True,
        "echo": inputs,
    }
`;

const SELECT_CLASS =
  "h-11 w-full rounded-md border border-input bg-card px-3 text-base hover:border-foreground/60 md:text-sm lg:h-9";

type FieldName = "name" | "description" | "url" | "query" | "headers" | "body" | "code";

const FIELD_IDS: Record<FieldName, string> = {
  name: "tool-name",
  description: "tool-description",
  url: "tool-http-url",
  query: "tool-http-query",
  headers: "tool-http-headers",
  body: "tool-http-body",
  code: "tool-code",
};

interface FieldProps {
  id: string;
  label: string;
  help?: ReactNode;
  error?: string;
  children: (props: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode;
}

function Field({ id, label, help, error, children }: FieldProps) {
  const describedBy = [help ? `${id}-help` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ");
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy || undefined })}
      {help ? (
        <p id={`${id}-help`} className="text-xs text-muted-foreground">
          {help}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const PLACEHOLDERS = [
  { code: "{{field}}", help: "The input with that name, chosen by the assistant." },
  { code: "{{user.id}}", help: "The id of the signed-in user, as your website sends it." },
  { code: "{{user.email}}", help: "The user's email." },
  { code: "{{user.name}}", help: "The user's name." },
  { code: "{{user.token}}", help: "The user's own token for your API." },
  { code: "{{env:NAME}}", help: "An environment variable on the server. Use it for keys, so they are not saved here." },
];

const USER_PLACEHOLDER = /\{\{\s*user\./;

const toFields = (schema: Record<string, string>, details?: NodeSchema): SchemaField[] =>
  Object.entries(schema).map(([name, type]) => ({
    id: `saved-${name}`,
    name,
    type,
    description: details?.descriptions?.[name],
    optional: details?.optional?.includes(name),
  }));

const toSchema = (fields: SchemaField[]) =>
  Object.fromEntries(fields.filter((field) => field.name.trim()).map((field) => [field.name.trim(), field.type]));

/** Everything stored with the schema that this form does not show goes back unchanged. */
function buildNodeSchema(inputs: SchemaField[], outputs: SchemaField[], stored?: NodeSchema): NodeSchema {
  const named = inputs.filter((field) => field.name.trim());
  const isUnknown = (name: string) => !(name in (stored?.inputs ?? {}));
  return {
    ...stored,
    inputs: toSchema(inputs),
    outputs: toSchema(outputs),
    descriptions: {
      ...Object.fromEntries(Object.entries(stored?.descriptions ?? {}).filter(([name]) => isUnknown(name))),
      ...Object.fromEntries(
        named
          .filter((field) => field.description?.trim())
          .map((field) => [field.name.trim(), field.description!.trim()]),
      ),
    },
    optional: [
      ...new Set([
        ...(stored?.optional ?? []).filter((name) => isUnknown(name) && !named.some((field) => field.name.trim() === name)),
        ...named.filter((field) => field.optional).map((field) => field.name.trim()),
      ]),
    ],
  };
}

export default function NodeForm() {
  const { projectId, nodeId } = useParams();
  const navigate = useNavigate();
  const isEdit = !!nodeId;
  const { createNode, updateNode } = useNodeMutations(projectId);

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    is_root: false,
    requires_approval: false,
    dependencies: "",
    runtime: "javascript" as NodeRuntime,
    inputs: [] as SchemaField[],
    outputs: [] as SchemaField[],
    tool_code: DEFAULT_JS_CODE,
    http_method: "POST" as HttpToolConfig["method"],
    http_url: "",
    http_headers: '{\n  "Content-Type": "application/json"\n}',
    http_query: "",
    http_body: "",
    http_body_mode: "text" as NonNullable<HttpToolConfig["body_mode"]>,
  });

  const [testDialogOpen, setTestDialogOpen] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});

  const update = (changes: Partial<typeof formData>, field?: FieldName) => {
    setFormData((current) => ({ ...current, ...changes }));
    if (field) setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const existingNodeQuery = useNode(nodeId);
  const existingNode = existingNodeQuery.data;

  // Fill the form once per tool, from fresh data rather than a stale cache. A failed save rolls the cached tool back, and
  // refilling from it then would throw away what the user typed.
  const [loadedNodeId, setLoadedNodeId] = useState<string | null>(null);
  const isFetchingNode = existingNodeQuery.isFetching;
  useEffect(() => {
    if (existingNode && !isFetchingNode && loadedNodeId !== existingNode.node_id) {
      setLoadedNodeId(existingNode.node_id);
      const http = existingNode.http_config;
      setFormData({
        name: existingNode.name,
        description: existingNode.description,
        is_root: existingNode.is_root,
        requires_approval: existingNode.requires_approval ?? false,
        dependencies: (existingNode.dependencies || []).join(", "),
        runtime: existingNode.runtime || "javascript",
        inputs: toFields(existingNode.node_schema.inputs, existingNode.node_schema),
        outputs: toFields(existingNode.node_schema.outputs),
        tool_code: existingNode.tool_code || (existingNode.runtime === "python" ? DEFAULT_PYTHON_CODE : DEFAULT_JS_CODE),
        http_method: http?.method || "POST",
        http_url: http?.url || "",
        http_headers: JSON.stringify(http?.headers || { "Content-Type": "application/json" }, null, 2),
        http_query: Object.keys(http?.query_template ?? {}).length ? JSON.stringify(http?.query_template, null, 2) : "",
        http_body_mode: http?.body_mode ?? "text",
        http_body:
          http?.body_template !== undefined && http?.body_template !== null
            ? JSON.stringify(http.body_template, null, 2)
            : "",
      });
    }
  }, [existingNode, isFetchingNode, loadedNodeId]);

  const isPending = createNode.isPending || updateNode.isPending;

  const handleRuntimeChange = (runtime: NodeRuntime) => {
    setErrors((current) => ({ name: current.name, description: current.description }));
    setFormData((current) => {
      let tool_code = current.tool_code;
      if (runtime === "javascript" && (!tool_code || tool_code === DEFAULT_PYTHON_CODE)) {
        tool_code = DEFAULT_JS_CODE;
      }
      if (runtime === "python" && (!tool_code || tool_code === DEFAULT_JS_CODE)) {
        tool_code = DEFAULT_PYTHON_CODE;
      }
      return { ...current, runtime, tool_code };
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();

    const nextErrors: Partial<Record<FieldName, string>> = {};

    if (!formData.name.trim()) {
      nextErrors.name = "Enter a name.";
    } else if (!/^[a-zA-Z0-9_]+$/.test(formData.name)) {
      nextErrors.name = "Use only letters, numbers and underscores, with no spaces.";
    }
    if (!formData.description.trim()) {
      nextErrors.description = "Enter a description.";
    }

    let http_config: HttpToolConfig | null = null;
    if (formData.runtime === "http") {
      if (!formData.http_url.trim()) {
        nextErrors.url = "Enter the URL to call.";
      }
      let headers: Record<string, string> = {};
      try {
        headers = formData.http_headers.trim() ? JSON.parse(formData.http_headers) : {};
        if (typeof headers !== "object" || headers === null || Array.isArray(headers)) {
          nextErrors.headers = 'Headers must be a JSON object, for example {"Accept": "application/json"}.';
        }
      } catch {
        nextErrors.headers = "Headers are not valid JSON. Check for missing quotes or commas.";
      }
      let query_template: Record<string, unknown> = {};
      try {
        query_template = formData.http_query.trim() ? JSON.parse(formData.http_query) : {};
        if (typeof query_template !== "object" || query_template === null || Array.isArray(query_template)) {
          nextErrors.query = 'Query values must be a JSON object, for example {"status": "{{status}}"}.';
        }
      } catch {
        nextErrors.query = "Query values are not valid JSON. Check for missing quotes or commas.";
      }
      let body_template: unknown = undefined;
      if (formData.http_body.trim()) {
        try {
          body_template = JSON.parse(formData.http_body);
        } catch {
          nextErrors.body = "Body is not valid JSON. Check for missing quotes or commas.";
        }
      }
      http_config = {
        ...existingNode?.http_config,
        method: formData.http_method,
        url: formData.http_url.trim(),
        headers,
        query_template,
        body_template,
        body_mode: formData.http_body_mode,
      };
    } else if (!formData.tool_code.trim()) {
      nextErrors.code = "Enter the code this tool runs.";
    }

    setErrors(nextErrors);
    const firstInvalid = (Object.keys(FIELD_IDS) as FieldName[]).find((field) => nextErrors[field]);
    if (firstInvalid) {
      document.getElementById(FIELD_IDS[firstInvalid])?.focus();
      return;
    }

    const nodeData = {
      project_api_id: projectId!,
      name: formData.name,
      description: formData.description,
      is_root: formData.is_root,
      requires_approval: formData.requires_approval,
      dependencies: formData.dependencies
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean),
      runtime: formData.runtime,
      node_schema: buildNodeSchema(formData.inputs, formData.outputs, existingNode?.node_schema),
      tool_code: formData.runtime === "http" ? "" : formData.tool_code,
      http_config,
    };

    const request = isEdit
      ? updateNode.mutateAsync({ nodeId: nodeId!, payload: nodeData })
      : createNode.mutateAsync(nodeData);
    request
      .then(() => {
        toast.success(isEdit ? "Changes saved" : "Tool created");
        navigate(`/projects/${projectId}`);
      })
      .catch((error: Error) => {
        toast.error(error?.message || "The tool could not be saved. Try again.");
      });
  };

  const back = { to: `/projects/${projectId}`, label: "Back to project" };

  if (isEdit && (existingNodeQuery.isLoading || (existingNode && loadedNodeId !== existingNode.node_id))) {
    return <PageSkeleton title="Edit tool" description="Loading tool" rows={3} />;
  }

  if (isEdit && !existingNode) {
    return (
      <PageContainer title="Edit tool" back={back}>
        <AsyncState
          title="The tool could not be loaded"
          description={existingNodeQuery.error?.message || "It may have been removed."}
          actionLabel="Retry"
          onAction={() => existingNodeQuery.refetch()}
        />
      </PageContainer>
    );
  }

  const isPython = formData.runtime === "python";
  const testAction = existingNode ? (
    <Button type="button" variant="outline" onClick={() => setTestDialogOpen(true)}>
      Test tool
    </Button>
  ) : (
    <p className="text-sm text-muted-foreground">You can test the tool after you create it.</p>
  );

  return (
    <PageContainer title={existingNode ? `Edit ${existingNode.name}` : "New tool"} back={back}>
      <form onSubmit={handleSubmit} noValidate className="max-w-3xl space-y-8">
        <div className="space-y-5">
          <Field
            id={FIELD_IDS.name}
            label="Name"
            help="Letters, numbers and underscores. The model sees this name."
            error={errors.name}
          >
            {(props) => (
              <Input
                {...props}
                value={formData.name}
                onChange={(e) => update({ name: e.target.value }, "name")}
                placeholder="search_jobs"
                autoComplete="off"
                spellCheck={false}
                className="font-mono"
                required
              />
            )}
          </Field>

          <Field
            id={FIELD_IDS.description}
            label="Description"
            help="Say what the tool does and when to use it. It helps the model pick the right tool."
            error={errors.description}
          >
            {(props) => (
              <Textarea
                {...props}
                value={formData.description}
                onChange={(e) => update({ description: e.target.value }, "description")}
                rows={3}
                required
              />
            )}
          </Field>

          <Field id="tool-runtime" label="Where it runs">
            {(props) => (
              <select
                {...props}
                value={formData.runtime}
                onChange={(e) => handleRuntimeChange(e.target.value as NodeRuntime)}
                className={SELECT_CLASS}
              >
                <option value="javascript">JavaScript</option>
                <option value="python">Python</option>
                <option value="http">HTTP (calls an external API)</option>
              </select>
            )}
          </Field>
        </div>

        <Section
          title="Inputs"
          description="Values the assistant fills in. A description tells it what to enter. It may leave out an input that is not required."
        >
          <SchemaBuilder kind="input" fields={formData.inputs} onChange={(inputs) => update({ inputs })} />
        </Section>

        <Section title="Outputs" description="Values the tool returns.">
          <SchemaBuilder kind="output" fields={formData.outputs} onChange={(outputs) => update({ outputs })} />
        </Section>

        {formData.runtime === "http" ? (
          <Section
            title="HTTP request"
            description="The request this tool sends. The URL, query values, headers and body can contain the placeholders below."
            actions={testAction}
          >
            <div className="space-y-5">
              <div className="space-y-3 rounded-lg border bg-card p-4 text-sm">
                <h3>Placeholders</h3>
                <dl className="space-y-2">
                  {PLACEHOLDERS.map(({ code, help }) => (
                    <div key={code} className="grid gap-x-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
                      <dt className="font-mono">{code}</dt>
                      <dd className="text-muted-foreground">{help}</dd>
                    </div>
                  ))}
                </dl>
                <p className="text-muted-foreground">
                  The server fills in the user values. The assistant never sees them and cannot change them, which keeps
                  each person to their own data. They work only on a share link for users your website has signed in.
                  Anywhere else, a tool that uses one fails.
                </p>
              </div>
              <div className="grid gap-5 sm:grid-cols-[8rem_minmax(0,1fr)]">
                <Field id="tool-http-method" label="Method">
                  {(props) => (
                    <select
                      {...props}
                      value={formData.http_method}
                      onChange={(e) => update({ http_method: e.target.value as HttpToolConfig["method"] })}
                      className={SELECT_CLASS}
                    >
                      {["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"].map((method) => (
                        <option key={method} value={method}>
                          {method}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field id={FIELD_IDS.url} label="URL" error={errors.url}>
                  {(props) => (
                    <Input
                      {...props}
                      value={formData.http_url}
                      onChange={(e) => update({ http_url: e.target.value }, "url")}
                      placeholder="https://api.example.com/jobs/{{order_id}}"
                      autoComplete="off"
                      spellCheck={false}
                      className="font-mono"
                      required
                    />
                  )}
                </Field>
              </div>
              <Field
                id={FIELD_IDS.query}
                label="Query values (JSON, optional)"
                help="Added to the end of the URL, for any method. A value that is only a placeholder is left out when its input is missing."
                error={errors.query}
              >
                {(props) => (
                  <Textarea
                    {...props}
                    value={formData.http_query}
                    onChange={(e) => update({ http_query: e.target.value }, "query")}
                    placeholder='{"status": "{{status}}"}'
                    rows={4}
                    spellCheck={false}
                    className="font-mono"
                  />
                )}
              </Field>
              <Field id={FIELD_IDS.headers} label="Headers (JSON)" error={errors.headers}>
                {(props) => (
                  <Textarea
                    {...props}
                    value={formData.http_headers}
                    onChange={(e) => update({ http_headers: e.target.value }, "headers")}
                    rows={5}
                    spellCheck={false}
                    className="font-mono"
                  />
                )}
              </Field>
              <Field
                id={FIELD_IDS.body}
                label="Body (JSON, optional)"
                help="Leave empty to send the tool's inputs, or enter {} to send an empty object. GET, HEAD and DELETE send no body: these values go in the URL, and are ignored if there are query values."
                error={errors.body}
              >
                {(props) => (
                  <Textarea
                    {...props}
                    value={formData.http_body}
                    onChange={(e) => update({ http_body: e.target.value }, "body")}
                    placeholder='{"query": "{{query}}"}'
                    rows={7}
                    spellCheck={false}
                    className="font-mono"
                  />
                )}
              </Field>
              <Field
                id="tool-http-body-mode"
                label="Values in the body"
                help="Applies to a body value that is only a placeholder. Many APIs refuse a number that is sent as text."
              >
                {(props) => (
                  <select
                    {...props}
                    value={formData.http_body_mode}
                    onChange={(e) => update({ http_body_mode: e.target.value as "text" | "json" })}
                    className={SELECT_CLASS}
                  >
                    <option value="text">Send every value as text</option>
                    <option value="json">Keep numbers, true or false, and lists as they are</option>
                  </select>
                )}
              </Field>
            </div>
          </Section>
        ) : (
          <Section
            title="Code"
            actions={testAction}
          >
            <Field
              id={FIELD_IDS.code}
              label={isPython ? "Python code" : "JavaScript code"}
              help={
                isPython
                  ? "Define execute_node(inputs) and return the result. Only allowed standard library modules can be imported."
                  : "Define executeNode(inputs) and return the result. fetch is available, and require() accepts allowed modules only."
              }
              error={errors.code}
            >
              {(props) => (
                <Textarea
                  {...props}
                  value={formData.tool_code}
                  onChange={(e) => update({ tool_code: e.target.value }, "code")}
                  rows={22}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  className="font-mono leading-relaxed"
                  required
                />
              )}
            </Field>
          </Section>
        )}

        <Section title="Options">
          <div className="space-y-5">
            <div className="flex items-start gap-3">
              <Checkbox
                id="is_root"
                checked={formData.is_root}
                onCheckedChange={(checked) => update({ is_root: checked === true })}
                aria-describedby="is_root_help"
                className="mt-3.5 lg:mt-0.5"
              />
              <div>
                <Label htmlFor="is_root" className="flex min-h-11 items-center leading-normal lg:min-h-0">
                  Starts first
                </Label>
                <p id="is_root_help" className="text-xs text-muted-foreground">
                  The tool to fall back on when a message does not clearly match another one. A project has one, so
                  this replaces the current one.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Checkbox
                id="requires_approval"
                checked={formData.requires_approval}
                onCheckedChange={(checked) => update({ requires_approval: checked === true })}
                aria-describedby="requires_approval_help"
                className="mt-3.5 lg:mt-0.5"
              />
              <div>
                <Label htmlFor="requires_approval" className="flex min-h-11 items-center leading-normal lg:min-h-0">
                  Needs approval
                </Label>
                <p id="requires_approval_help" className="text-xs text-muted-foreground">
                  In graph mode, a chat pauses before this tool runs until a person approves or rejects it. Classic mode
                  does not pause.
                </p>
              </div>
            </div>

            <Field
              id="dependencies"
              label="Dependencies (optional)"
              help="Names of the tools this one relies on, separated by commas. Used in the project graph and checks."
            >
              {(props) => (
                <Input
                  {...props}
                  value={formData.dependencies}
                  onChange={(e) => update({ dependencies: e.target.value })}
                  placeholder="find_doctor, check_slots"
                  autoComplete="off"
                  spellCheck={false}
                  className="font-mono"
                />
              )}
            </Field>
          </div>
        </Section>

        <div className="flex flex-col gap-2 border-t pt-6 sm:flex-row">
          <Button type="submit" disabled={isPending}>
            {isPending ? (isEdit ? "Saving..." : "Creating...") : isEdit ? "Save changes" : "Create tool"}
          </Button>
          <Button type="button" variant="outline" onClick={() => navigate(`/projects/${projectId}`)}>
            Cancel
          </Button>
        </div>
      </form>

      {existingNode ? (
        <NodeTestDialog
          isOpen={testDialogOpen}
          onClose={() => setTestDialogOpen(false)}
          schema={formData.inputs}
          toolCode={formData.tool_code}
          projectId={projectId!}
          nodeName={existingNode.name}
          needsUser={USER_PLACEHOLDER.test(JSON.stringify(existingNode.http_config ?? {}))}
        />
      ) : null}
    </PageContainer>
  );
}
