import { type FormEvent, useId, useRef, useState } from "react";

import { MAX_FILE_CHARS, type SourceDraft, type SourceKind } from "@/components/openapi/importModel";
import { FormField } from "@/components/projects/FormField";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import type { OpenApiSource } from "@/lib/api";

const KINDS: Array<{ value: SourceKind; label: string }> = [
  { value: "file", label: "Choose a file" },
  { value: "url", label: "Give an address" },
  { value: "text", label: "Paste the text" },
];

interface SourceStepProps {
  draft: SourceDraft;
  onChange: (draft: SourceDraft) => void;
  isReading: boolean;
  failure: string | null;
  onRead: (source: OpenApiSource) => void;
  onCancel: () => void;
}

export function SourceStep({ draft, onChange, isReading, failure, onRead, onCancel }: SourceStepProps) {
  const id = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>();

  const change = (changes: Partial<SourceDraft>) => {
    setError(undefined);
    onChange({ ...draft, ...changes });
  };

  const chooseFile = async (file?: File) => {
    if (!file) return;
    try {
      change({ file: { name: file.name, text: await file.text() } });
    } catch {
      setError("The file could not be read. Choose it again.");
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const url = draft.url.trim();
    const text = draft.kind === "file" ? (draft.file?.text ?? "") : draft.text;
    let problem: string | undefined;
    if (draft.kind === "url") {
      if (!/^https?:\/\/\S+$/i.test(url)) problem = "Enter an address that starts with http:// or https://.";
    } else if (!text.trim()) {
      problem = draft.kind === "text" ? "Paste the text of the file." : draft.file ? "This file is empty." : "Choose a file.";
    } else if (text.length > MAX_FILE_CHARS) {
      problem = "This file is larger than 5 MB.";
    }
    setError(problem);
    if (problem) {
      document.getElementById(`${id}-${draft.kind}`)?.focus();
      return;
    }
    onRead(draft.kind === "url" ? { url } : { text });
  };

  return (
    <form onSubmit={submit} noValidate className="min-w-0 space-y-5">
      <p className="text-sm text-muted-foreground">
        An API file describes what your API can do. It is called an OpenAPI or Swagger file, and is written in JSON or
        YAML. Many frameworks create it for you, often at an address that ends in openapi.json.
      </p>
      <RadioGroup
        value={draft.kind}
        onValueChange={(kind) => change({ kind: kind as SourceKind })}
        aria-label="Where the API file is"
        className="gap-x-6 gap-y-0 sm:flex sm:flex-wrap"
      >
        {KINDS.map(({ value, label }) => (
          <div key={value} className="flex items-center gap-2">
            <RadioGroupItem id={`${id}-kind-${value}`} value={value} />
            <Label htmlFor={`${id}-kind-${value}`} className="flex min-h-11 items-center lg:min-h-8">
              {label}
            </Label>
          </div>
        ))}
      </RadioGroup>

      {draft.kind === "file" ? (
        <div className="space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.yaml,.yml,application/json"
            aria-label="API file"
            className="hidden"
            onChange={(event) => {
              void chooseFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button
              id={`${id}-file`}
              type="button"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              aria-describedby={error ? `${id}-file-error` : undefined}
            >
              {draft.file ? "Choose another file" : "Choose file"}
            </Button>
            <p role="status" className="min-w-0 text-sm [overflow-wrap:anywhere]">
              {draft.file ? draft.file.name : "No file chosen"}
            </p>
          </div>
          {error ? (
            <p id={`${id}-file-error`} role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>
      ) : draft.kind === "url" ? (
        <FormField
          id={`${id}-url`}
          label="Address of the file"
          hint="The server that runs Perfect Engine loads it, without signing in. It must be able to reach this address."
          error={error}
        >
          {(control) => (
            <Input
              {...control}
              type="url"
              value={draft.url}
              onChange={(event) => change({ url: event.target.value })}
              placeholder="https://api.example.com/openapi.json"
              autoComplete="off"
              className="font-mono"
            />
          )}
        </FormField>
      ) : (
        <FormField id={`${id}-text`} label="Text of the file" hint="JSON or YAML, up to 5 MB." error={error}>
          {(control) => (
            <Textarea
              {...control}
              rows={10}
              value={draft.text}
              onChange={(event) => change({ text: event.target.value })}
              spellCheck={false}
              className="font-mono"
            />
          )}
        </FormField>
      )}

      {failure ? (
        <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">
          {failure}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={isReading}>
          Cancel
        </Button>
        <Button type="submit" disabled={isReading}>
          {isReading ? "Reading the file..." : "Read file"}
        </Button>
      </DialogFooter>
    </form>
  );
}
