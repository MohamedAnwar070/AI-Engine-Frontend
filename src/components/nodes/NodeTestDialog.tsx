import { useId, useState, type FormEvent } from "react";

import type { SchemaField } from "@/components/nodes/SchemaBuilder";
import { RunStatus } from "@/components/state/RunStatus";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api, type ExecuteNodeResponse } from "@/lib/api";

interface NodeTestDialogProps {
  isOpen: boolean;
  onClose: () => void;
  schema: SchemaField[];
  toolCode: string;
  projectId: string;
  nodeName: string;
  /** The saved tool uses a value of the signed-in user, and a test has no user. */
  needsUser?: boolean;
}

type InputKind = "string" | "number" | "integer" | "boolean" | "array" | "object";

const KIND_ALIASES: Record<string, InputKind> = {
  number: "number",
  float: "number",
  integer: "integer",
  int: "integer",
  boolean: "boolean",
  bool: "boolean",
  array: "array",
  list: "array",
  object: "object",
  dict: "object",
};

const kindOf = (type: string): InputKind => KIND_ALIASES[type.trim().toLowerCase()] ?? "string";

const NOT_SET = "not-set";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const without = (record: Record<string, unknown>, key: string) =>
  Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));

type Parsed = { value?: unknown; error?: string };

function parseInput(kind: InputKind, raw: string): Parsed {
  if (kind === "string") return { value: raw };
  const text = raw.trim();
  if (kind === "boolean") return { value: text === "true" };
  if (kind === "number" || kind === "integer") {
    const value = Number(text);
    if (!Number.isFinite(value)) return { error: "Enter a number, for example 10." };
    if (kind === "integer" && !Number.isInteger(value)) return { error: "Enter a whole number, for example 10." };
    return { value };
  }
  const error =
    kind === "array"
      ? 'Enter a JSON array, for example ["a", "b"].'
      : 'Enter a JSON object, for example {"id": 1}.';
  try {
    const value: unknown = JSON.parse(text);
    return (kind === "array" ? Array.isArray(value) : isRecord(value)) ? { value } : { error };
  } catch {
    return { error };
  }
}

const formatValue = (value: unknown) =>
  typeof value === "string" ? value : (JSON.stringify(value, null, 2) ?? "No value returned");

function TestResult({ response }: { response: ExecuteNodeResponse }) {
  const result: unknown = response.result;
  const { status, duration_ms: duration } = response.metadata;
  const record = isRecord(result) ? result : null;
  const failed = status === "error" || status === "timeout" || record?.success === false;
  const logs: unknown[] = Array.isArray(record?.logs) ? record.logs : [];
  const error = failed ? record?.error : undefined;

  return (
    <div className="space-y-4">
      <div>
        <RunStatus tone={failed ? "error" : "success"}>
          {status === "timeout" ? "Timed out" : failed ? "Failed" : "Ran without errors"}
        </RunStatus>
        <p className="mt-1 text-xs text-muted-foreground">
          {status === "cached"
            ? "Saved result from an earlier run with the same inputs."
            : Number.isFinite(duration)
              ? `Took ${Math.round(duration)} ms`
              : "Duration not available"}
        </p>
      </div>
      {error ? (
        <p className="whitespace-pre-wrap break-words rounded-md bg-destructive-surface p-3 text-sm text-destructive">
          {formatValue(error)}
        </p>
      ) : null}
      <div>
        <h4 className="mb-1.5 text-sm font-medium">Returned value</h4>
        <pre
          tabIndex={0}
          role="region"
          aria-label="Returned value"
          className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted p-3 font-mono text-xs"
        >
          {formatValue(record ? without(record, "logs") : result)}
        </pre>
      </div>
      {logs.length > 0 ? (
        <div>
          <h4 className="mb-1.5 text-sm font-medium">Logs</h4>
          <div
            tabIndex={0}
            role="region"
            aria-label="Logs"
            className="max-h-48 overflow-auto rounded-md border bg-muted p-3 font-mono text-xs"
          >
            <ol className="space-y-1">
              {logs.map((entry, index) => (
                <li key={index} className="whitespace-pre-wrap break-words">
                  {isRecord(entry) && "message" in entry ? (
                    <>
                      <span className="text-muted-foreground">{String(entry.level ?? "log")}</span>{" "}
                      {formatValue(entry.message)}
                    </>
                  ) : (
                    formatValue(entry)
                  )}
                </li>
              ))}
            </ol>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function NodeTestDialog({ isOpen, onClose, schema, toolCode, projectId, nodeName, needsUser }: NodeTestDialogProps) {
  const baseId = useId();
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [response, setResponse] = useState<ExecuteNodeResponse | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const fields = schema.filter((field) => field.name.trim());
  const inputId = (field: SchemaField) => `${baseId}-${field.id}`;

  const setValue = (field: SchemaField, value: string) => {
    setInputs((current) => ({ ...current, [field.id]: value }));
    setFieldErrors((current) => ({ ...current, [field.id]: "" }));
  };

  const handleRun = async (event: FormEvent) => {
    event.preventDefault();
    const payload: Record<string, unknown> = {};
    const errors: Record<string, string> = {};

    for (const field of fields) {
      const raw = inputs[field.id];
      const kind = kindOf(field.type);
      // An untouched field is left out, so the tool sees it as missing.
      if (raw === undefined || (kind !== "string" && !raw.trim())) continue;
      const parsed = parseInput(kind, raw);
      if (parsed.error) errors[field.id] = parsed.error;
      else payload[field.name.trim()] = parsed.value;
    }

    setFieldErrors(errors);
    const firstInvalid = fields.find((field) => errors[field.id]);
    if (firstInvalid) {
      document.getElementById(inputId(firstInvalid))?.focus();
      return;
    }

    setIsLoading(true);
    setResponse(null);
    setRequestError(null);
    try {
      setResponse(await api.executeNode(projectId, nodeName, payload, toolCode));
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "The request failed.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="break-words leading-tight">
            Test <span className="font-mono">{nodeName}</span>
          </DialogTitle>
          <DialogDescription>
            Runs the last saved version, so save your changes first. This is a real run: calls to other systems are
            made, and no approval is asked for.
          </DialogDescription>
        </DialogHeader>

        {needsUser ? (
          <p className="rounded-md bg-warning-surface p-3 text-sm">
            This tool uses details of the signed-in user, and a test has no user, so it will fail here. To try it, open a
            link in the Share tab with "Try it as a user".
          </p>
        ) : null}

        <form onSubmit={handleRun} noValidate className="min-w-0 space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            <section aria-labelledby={`${baseId}-inputs`} className="min-w-0 space-y-4">
              <h3 id={`${baseId}-inputs`} className="text-sm font-semibold">
                Inputs
              </h3>
              {fields.length === 0 ? (
                <p className="text-sm text-muted-foreground">This tool has no inputs. You can run it as it is.</p>
              ) : null}
              {fields.map((field) => {
                const id = inputId(field);
                const kind = kindOf(field.type);
                const error = fieldErrors[field.id];
                const value = inputs[field.id] ?? "";
                const shared = {
                  id,
                  "aria-invalid": error ? true : undefined,
                  "aria-describedby":
                    [field.description ? `${id}-help` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") ||
                    undefined,
                };
                return (
                  <div key={field.id} className="space-y-1.5">
                    <Label htmlFor={id} className="block break-all leading-normal">
                      <span className="font-mono">{field.name.trim()}</span>{" "}
                      <span className="font-normal text-muted-foreground">
                        {field.type}
                        {field.optional ? ", optional" : ""}
                      </span>
                    </Label>
                    {kind === "boolean" ? (
                      <Select
                        value={value || NOT_SET}
                        onValueChange={(next) => setValue(field, next === NOT_SET ? "" : next)}
                      >
                        <SelectTrigger {...shared}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NOT_SET}>Not set</SelectItem>
                          <SelectItem value="true">true</SelectItem>
                          <SelectItem value="false">false</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : kind === "array" || kind === "object" ? (
                      <Textarea
                        {...shared}
                        value={value}
                        onChange={(e) => setValue(field, e.target.value)}
                        placeholder={kind === "array" ? '["a", "b"]' : '{"id": 1}'}
                        rows={3}
                        spellCheck={false}
                        className="font-mono"
                      />
                    ) : (
                      <Input
                        {...shared}
                        value={value}
                        onChange={(e) => setValue(field, e.target.value)}
                        autoComplete="off"
                        spellCheck={false}
                        className="font-mono"
                      />
                    )}
                    {field.description ? (
                      <p id={`${id}-help`} className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        {field.description}
                      </p>
                    ) : null}
                    {error ? (
                      <p id={`${id}-error`} className="text-sm text-destructive">
                        {error}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </section>

            <section aria-labelledby={`${baseId}-result`} className="min-w-0 space-y-4">
              <h3 id={`${baseId}-result`} className="text-sm font-semibold">
                Result
              </h3>
              <div role="status">
                {isLoading ? (
                  <p className="text-sm text-muted-foreground">Running the tool...</p>
                ) : requestError ? (
                  <>
                    <RunStatus tone="error">The test could not run</RunStatus>
                    <p className="mt-1 break-words text-sm">{requestError}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Check that the tool is saved, then run the test again.
                    </p>
                  </>
                ) : response ? (
                  <TestResult response={response} />
                ) : (
                  <p className="text-sm text-muted-foreground">Run the test to see what the tool returns.</p>
                )}
              </div>
            </section>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? "Running..." : "Run test"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
