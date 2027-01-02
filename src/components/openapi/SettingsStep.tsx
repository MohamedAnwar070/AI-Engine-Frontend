import { type FormEvent, useId, useMemo, useState } from "react";

import {
  type ApiParameter,
  type AuthMode,
  baseUrlError,
  listParameters,
  operationsWithNestedId,
  USER_FIELD_OPTIONS,
} from "@/components/openapi/importModel";
import { FormField } from "@/components/projects/FormField";
import { RunStatus } from "@/components/state/RunStatus";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { OpenApiImportOptions, OpenApiOperation, OpenApiPreview, OpenApiUserField } from "@/lib/api";

export interface SettingsDraft {
  baseUrl: string;
  authMode: AuthMode;
  authHeader: string;
  authPrefix: string;
  envName: string;
  bindings: Record<string, OpenApiUserField>;
  approveChanges: boolean;
}

const AUTH_OPTIONS: Array<{ value: AuthMode; label: string; help: string }> = [
  {
    value: "user",
    label: "Each user's own token",
    help: "Your API gets the token of the person who is chatting, so it can check each call itself. The safest choice.",
  },
  {
    value: "server",
    label: "One key saved on the server",
    help: "Every request uses the same key, whoever is chatting.",
  },
  { value: "none", label: "No sign-in", help: "For an API that is open to everyone." },
];

const BY_ASSISTANT = "assistant";

type Errors = Partial<Record<"base" | "header" | "env", string>>;

interface SettingsStepProps {
  preview: OpenApiPreview;
  operations: OpenApiOperation[];
  isGraph: boolean;
  draft: SettingsDraft;
  onChange: (draft: SettingsDraft) => void;
  isImporting: boolean;
  failure: string | null;
  onBack: () => void;
  onImport: (options: Omit<OpenApiImportOptions, "selected">) => void;
}

export function SettingsStep({
  preview,
  operations,
  isGraph,
  draft,
  onChange,
  isImporting,
  failure,
  onBack,
  onImport,
}: SettingsStepProps) {
  const id = useId();
  const [errors, setErrors] = useState<Errors>({});
  const [showAll, setShowAll] = useState(false);

  const parameters = useMemo(() => listParameters(operations), [operations]);
  const nested = useMemo(() => operationsWithNestedId(operations), [operations]);
  const unbound = parameters.filter((parameter) => parameter.looksPersonal && !draft.bindings[parameter.name]);
  const others = parameters.filter((parameter) => !parameter.looksPersonal);
  const shown = parameters.filter(
    (parameter) => showAll || parameter.looksPersonal || !!draft.bindings[parameter.name],
  );
  // A binding made for an operation that is no longer chosen would be refused.
  const bindings = Object.fromEntries(
    parameters.flatMap(({ name }) => (draft.bindings[name] ? [[name, draft.bindings[name]]] : [])),
  ) as Record<string, OpenApiUserField>;
  const needsUser = draft.authMode === "user" || Object.keys(bindings).length > 0;
  const changing = operations.filter((operation) => operation.changes_data).length;
  const otherAuth = preview.auth.filter((scheme) => scheme.location !== "header");

  const change = (changes: Partial<SettingsDraft>) => onChange({ ...draft, ...changes });

  const bind = (names: string[], field: string) => {
    const next = { ...draft.bindings };
    for (const name of names) {
      if (field === BY_ASSISTANT) delete next[name];
      else next[name] = field as OpenApiUserField;
    }
    change({ bindings: next });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const baseUrl = draft.baseUrl.trim();
    const header = draft.authHeader.trim();
    const envName = draft.envName.trim();
    const found: Errors = { base: baseUrlError(baseUrl) };
    if (draft.authMode !== "none" && !/^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/.test(header)) {
      found.header = "Enter a header name, for example Authorization.";
    }
    // Capitals only, so a key pasted here by mistake is refused instead of saved.
    if (draft.authMode === "server" && !/^[A-Z_][A-Z0-9_]*$/.test(envName)) {
      found.env = "Enter the name of the variable, in capital letters, for example SHOP_API_KEY. Do not enter the key.";
    }
    setErrors(found);
    const firstInvalid = (["base", "header", "env"] as const).find((field) => found[field]);
    if (firstInvalid) {
      document.getElementById(`${id}-${firstInvalid}`)?.focus();
      return;
    }

    const placeholder = draft.authMode === "user" ? "{{user.token}}" : `{{env:${envName}}}`;
    onImport({
      base_url: baseUrl,
      ...(draft.authMode === "none"
        ? {}
        : { auth_header: header, auth_value: [draft.authPrefix.trim(), placeholder].filter(Boolean).join(" ") }),
      user_bindings: bindings,
      approve_changes: draft.approveChanges,
    });
  };

  return (
    <form onSubmit={submit} noValidate className="min-w-0 space-y-6">
      <FormField
        id={`${id}-base`}
        label="Server address"
        hint={
          preview.base_urls.length > 1
            ? `Addresses in the file: ${preview.base_urls.join(", ")}`
            : "Paths from the file are added to the end of this address."
        }
        error={errors.base}
      >
        {(control) => (
          <Input
            {...control}
            type="url"
            aria-required
            value={draft.baseUrl}
            onChange={(event) => change({ baseUrl: event.target.value })}
            placeholder="https://api.example.com/v1"
            autoComplete="off"
            className="font-mono"
          />
        )}
      </FormField>

      <fieldset className="min-w-0 space-y-3">
        <legend className="text-sm font-medium">How to sign in to the API</legend>
        <RadioGroup
          value={draft.authMode}
          onValueChange={(authMode) => change({ authMode: authMode as AuthMode })}
          aria-label="How to sign in to the API"
        >
          {AUTH_OPTIONS.map(({ value, label, help }) => (
            <div key={value} className="flex items-start gap-3">
              <RadioGroupItem
                id={`${id}-auth-${value}`}
                value={value}
                aria-describedby={`${id}-auth-${value}-help`}
                className="mt-3.5 shrink-0 lg:mt-1"
              />
              <div>
                <Label htmlFor={`${id}-auth-${value}`} className="flex min-h-11 items-center lg:min-h-6">
                  {label}
                </Label>
                <p id={`${id}-auth-${value}-help`} className="text-xs text-muted-foreground">
                  {help}
                </p>
              </div>
            </div>
          ))}
        </RadioGroup>
        {draft.authMode === "none" ? null : (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id={`${id}-header`} label="Header name" error={errors.header}>
              {(control) => (
                <Input
                  {...control}
                  maxLength={100}
                  value={draft.authHeader}
                  onChange={(event) => change({ authHeader: event.target.value })}
                  autoComplete="off"
                  spellCheck={false}
                  className="font-mono"
                />
              )}
            </FormField>
            <FormField
              id={`${id}-prefix`}
              label={draft.authMode === "user" ? "Word before the token" : "Word before the key"}
              optional
              hint="Usually Bearer. Leave empty if your API expects only the value."
            >
              {(control) => (
                <Input
                  {...control}
                  maxLength={40}
                  value={draft.authPrefix}
                  onChange={(event) => change({ authPrefix: event.target.value })}
                  autoComplete="off"
                  spellCheck={false}
                  className="font-mono"
                />
              )}
            </FormField>
            {draft.authMode === "server" ? (
              <FormField
                id={`${id}-env`}
                label="Name of the environment variable"
                hint="Do not enter the key itself. Set it on the server that runs Perfect Engine, as an environment variable with this name."
                error={errors.env}
                className="sm:col-span-2"
              >
                {(control) => (
                  <Input
                    {...control}
                    aria-required
                    maxLength={100}
                    value={draft.envName}
                    onChange={(event) => change({ envName: event.target.value })}
                    placeholder="SHOP_API_KEY"
                    autoComplete="off"
                    spellCheck={false}
                    className="font-mono"
                  />
                )}
              </FormField>
            ) : null}
          </div>
        )}
        {draft.authMode === "user" ? (
          <p className="text-xs text-muted-foreground">
            Your website puts the user's token in <code className="font-mono">api_token</code> when it signs the user in
            to a share link.
          </p>
        ) : null}
        {otherAuth.length ? (
          <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
            The file also describes a sign-in that is not sent in a header (
            {otherAuth.map((scheme) => scheme.name).join(", ")}). Only headers can be set here.
          </p>
        ) : null}
      </fieldset>

      <fieldset className="min-w-0 space-y-3">
        <legend className="text-sm font-medium">Filled in from the signed-in user</legend>
        <p className="text-sm text-muted-foreground">
          This keeps each person to their own data. If an input such as user_id or customer_id is filled in from the
          signed-in user, the assistant never sees it and cannot change it. Otherwise the assistant chooses the value,
          and a visitor can ask it to use somebody else's id. A choice applies to every chosen operation that has an input
          with that name.
        </p>

        {unbound.length ? (
          <div role="alert" className="space-y-3 rounded-lg border bg-warning-surface p-4 text-sm">
            <RunStatus tone="warning">Check who can see whose data</RunStatus>
            <p className="[overflow-wrap:anywhere]">
              {unbound.length === 1 ? "This input looks" : "These inputs look"} like the id of a person, and the
              assistant would fill {unbound.length === 1 ? "it" : "them"} in:{" "}
              <span className="font-mono">{unbound.map((parameter) => parameter.name).join(", ")}</span>. This is a guess
              from the name. {draft.authMode === "user"
                ? "Unless your API checks that the token belongs to that person, a visitor could reach other people's data."
                : "A visitor could reach other people's data."}
            </p>
            <Button type="button" size="sm" variant="outline" onClick={() => bind(unbound.map(({ name }) => name), "user.id")}>
              Fill in from the user id
            </Button>
          </div>
        ) : null}
        {nested.length ? (
          <div role="alert" className="space-y-2 rounded-lg border bg-warning-surface p-4 text-sm">
            <RunStatus tone="warning">An id inside another input cannot be filled in</RunStatus>
            <p className="[overflow-wrap:anywhere]">
              <span className="font-mono">{nested.map((operation) => operation.name).join(", ")}</span>{" "}
              {nested.length === 1 ? "seems" : "seem"} to take the id of a person inside an object or a list. Go back and
              leave {nested.length === 1 ? "it" : "them"} out unless your API checks who is asking.
            </p>
          </div>
        ) : null}

        {shown.length ? (
          <ul className="max-h-80 divide-y overflow-y-auto rounded-md border bg-card">
            {shown.map((parameter) => (
              <BindingRow
                key={parameter.name}
                id={`${id}-bind-${parameter.name}`}
                parameter={parameter}
                value={draft.bindings[parameter.name] ?? BY_ASSISTANT}
                onChange={(field) => bind([parameter.name], field)}
              />
            ))}
          </ul>
        ) : (
          <p className="text-sm">
            {parameters.length ? "No input looks like the id of a person." : "The chosen operations have no inputs to fill in."}
          </p>
        )}
        {others.length ? (
          <Button type="button" size="sm" variant="ghost" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
            {showAll ? "Show fewer inputs" : `Show all ${parameters.length} inputs`}
          </Button>
        ) : null}
        {needsUser ? (
          <p className="text-sm">
            Tools that need the user work only through a share link set to "Only users my website has signed in". In the
            chat and tests of this project nobody is signed in, so there they fail.
          </p>
        ) : null}
      </fieldset>

      <div className="flex items-start gap-3">
        <Checkbox
          id={`${id}-approve`}
          checked={draft.approveChanges}
          onCheckedChange={(checked) => change({ approveChanges: checked === true })}
          aria-describedby={`${id}-approve-help`}
          className="mt-3.5 lg:mt-1"
        />
        <div>
          <Label htmlFor={`${id}-approve`} className="flex min-h-11 items-center leading-normal lg:min-h-6">
            Ask for approval before changing data
          </Label>
          <p id={`${id}-approve-help`} className="text-xs text-muted-foreground">
            {changing
              ? `Applies to ${changing} of the ${operations.length} chosen operations. A person approves each call before it runs.`
              : "None of the chosen operations changes data."}
            {changing && !isGraph ? " This project uses Classic mode, which does not wait for approval." : ""}
          </p>
        </div>
      </div>

      {failure ? (
        <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">
          {failure}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack} disabled={isImporting}>
          Back
        </Button>
        <Button type="submit" disabled={isImporting}>
          {isImporting ? "Creating tools..." : `Create ${operations.length} ${operations.length === 1 ? "tool" : "tools"}`}
        </Button>
      </DialogFooter>
    </form>
  );
}

interface BindingRowProps {
  id: string;
  parameter: ApiParameter;
  value: string;
  onChange: (value: string) => void;
}

function BindingRow({ id, parameter, value, onChange }: BindingRowProps) {
  const { name, locations, operations } = parameter;
  return (
    <li className="grid gap-2 px-3 py-2 sm:grid-cols-[minmax(0,1fr)_14rem] sm:items-center">
      <div className="min-w-0">
        <Label htmlFor={id} className="block break-all font-mono leading-normal">
          {name}
        </Label>
        <p id={`${id}-help`} className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
          In the {locations.join(" and ")} of {operations.slice(0, 3).join(", ")}
          {operations.length > 3 ? ` and ${operations.length - 3} more` : ""}
        </p>
      </div>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} aria-describedby={`${id}-help`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={BY_ASSISTANT}>Chosen by the assistant</SelectItem>
          {USER_FIELD_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </li>
  );
}
