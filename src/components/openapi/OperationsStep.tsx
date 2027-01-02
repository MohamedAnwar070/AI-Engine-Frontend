import { useId, useState } from "react";

import { MAX_SELECTED } from "@/components/openapi/importModel";
import { FormField } from "@/components/projects/FormField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { OpenApiOperation, OpenApiPreview } from "@/lib/api";

interface OperationsStepProps {
  preview: OpenApiPreview;
  selected: string[];
  onChange: (selected: string[]) => void;
  onBack: () => void;
  onNext: () => void;
}

export function OperationsStep({ preview, selected, onChange, onBack, onNext }: OperationsStepProps) {
  const id = useId();
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  const { operations } = preview;
  const supported = operations.filter((operation) => operation.supported);
  const readOnly = supported.filter((operation) => !operation.changes_data);
  const query = search.trim().toLowerCase();
  const visible = operations.filter((operation) =>
    [operation.name, operation.method, operation.path, operation.description].join(" ").toLowerCase().includes(query),
  );
  const chosen = new Set(selected);

  const change = (next: string[]) => {
    setError(null);
    onChange(next);
  };

  const next = () => {
    if (!selected.length) setError("Choose at least one operation.");
    else if (selected.length > MAX_SELECTED) {
      setError(`Choose up to ${MAX_SELECTED} operations at a time. You can import the file again for the rest.`);
    } else onNext();
  };

  if (!supported.length) {
    return (
      <div className="space-y-5">
        <p className="text-sm">
          {operations.length
            ? "None of the operations in this file can be used. The reasons are listed below."
            : "This file describes no operations. Choose another file."}
        </p>
        {operations.length ? <OperationList id={id} operations={operations} chosen={chosen} onToggle={() => undefined} /> : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onBack}>
            Back
          </Button>
        </DialogFooter>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-4">
      <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
        {preview.title}
        {preview.version ? `, version ${preview.version}` : ""}. Each operation you choose becomes one tool. An assistant
        works best with a few tools it really needs.
      </p>
      <FormField id={`${id}-search`} label="Search operations">
        {(control) => (
          <Input
            {...control}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Name, path or description"
          />
        )}
      </FormField>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p role="status" className="text-sm tabular-nums">
          {selected.length} of {supported.length} chosen
          {query ? `, ${visible.length} shown` : ""}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={!readOnly.length}
            onClick={() => change(readOnly.map((operation) => operation.key))}
          >
            Only those that read data
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => change([])}>
            Clear
          </Button>
        </div>
      </div>

      {visible.length ? (
        <OperationList
          id={id}
          operations={visible}
          chosen={chosen}
          onToggle={(key, checked) => change(checked ? [...selected, key] : selected.filter((item) => item !== key))}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <p className="[overflow-wrap:anywhere]">No operation matches "{search.trim()}".</p>
          <Button type="button" size="sm" variant="outline" onClick={() => setSearch("")}>
            Clear search
          </Button>
        </div>
      )}

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button type="button" onClick={next}>
          Continue
        </Button>
      </DialogFooter>
    </div>
  );
}

interface OperationListProps {
  id: string;
  operations: OpenApiOperation[];
  chosen: Set<string>;
  onToggle: (key: string, checked: boolean) => void;
}

function OperationList({ id, operations, chosen, onToggle }: OperationListProps) {
  return (
    <ul aria-label="Operations" className="max-h-80 divide-y overflow-y-auto rounded-md border bg-card">
      {operations.map((operation) => {
        const { key, name, method, path, description, supported, changes_data: changesData, reason } = operation;
        const checkboxId = `${id}-${key}`;
        return (
          <li key={key} className="flex items-start gap-3 px-3 py-2">
            <Checkbox
              id={checkboxId}
              checked={chosen.has(key)}
              disabled={!supported}
              onCheckedChange={(checked) => onToggle(key, checked === true)}
              aria-describedby={`${checkboxId}-help`}
              className="mt-3.5 lg:mt-1"
            />
            <div className="min-w-0 flex-1 text-sm">
              <label
                htmlFor={checkboxId}
                className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-0.5 lg:min-h-6"
              >
                <span className="break-all font-mono font-medium">{name}</span>
                {changesData ? <span className="rounded-sm border px-1.5 text-xs">Changes data</span> : null}
              </label>
              <div id={`${checkboxId}-help`} className="space-y-0.5 text-xs text-muted-foreground">
                <p className="break-all font-mono">
                  {method} {path}
                </p>
                {supported ? (
                  <p className="line-clamp-2 [overflow-wrap:anywhere]">{description}</p>
                ) : (
                  <p className="text-foreground [overflow-wrap:anywhere]">Cannot be used. {reason}</p>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
