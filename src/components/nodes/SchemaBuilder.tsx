import { useId, useRef } from "react";
import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface SchemaField {
  /** Stable row identity. Used for React keys and element ids, never saved. */
  id: string;
  name: string;
  type: string;
  /** Inputs only. Shown to the model. */
  description?: string;
  /** Inputs only. The model may leave this input out. */
  optional?: boolean;
}

interface SchemaBuilderProps {
  kind: "input" | "output";
  fields: SchemaField[];
  onChange: (fields: SchemaField[]) => void;
}

const FIELD_TYPES = ["string", "number", "boolean", "array", "object"];

let nextFieldId = 0;

export function SchemaBuilder({ kind, fields, onChange }: SchemaBuilderProps) {
  const baseId = useId();
  const addButtonRef = useRef<HTMLButtonElement>(null);

  const addField = () => {
    nextFieldId += 1;
    onChange([...fields, { id: `new-${nextFieldId}`, name: "", type: "string" }]);
  };

  const removeField = (id: string) => {
    onChange(fields.filter((field) => field.id !== id));
    // The focused delete button is about to disappear.
    addButtonRef.current?.focus();
  };

  const updateField = (id: string, changes: Partial<Omit<SchemaField, "id">>) => {
    onChange(fields.map((field) => (field.id === id ? { ...field, ...changes } : field)));
  };

  return (
    <div className="space-y-3">
      {fields.length === 0 ? (
        <p className="rounded-lg border border-dashed border-input p-4 text-sm text-muted-foreground">
          No {kind}s yet. Add one for each value this tool {kind === "input" ? "needs" : "returns"}.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {fields.map((field, index) => {
            const nameId = `${baseId}-name-${field.id}`;
            const typeId = `${baseId}-type-${field.id}`;
            const descriptionId = `${baseId}-description-${field.id}`;
            const requiredId = `${baseId}-required-${field.id}`;
            const label = field.name.trim() || `${kind} ${index + 1}`;
            // Imported tools can carry types this editor does not offer, so keep the current one selectable.
            const types = FIELD_TYPES.includes(field.type) ? FIELD_TYPES : [...FIELD_TYPES, field.type];
            return (
              <li key={field.id} className="space-y-3 p-3">
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-[2] space-y-1.5">
                    <Label htmlFor={nameId}>Name</Label>
                    <Input
                      id={nameId}
                      value={field.name}
                      onChange={(e) => updateField(field.id, { name: e.target.value })}
                      placeholder="user_id"
                      autoComplete="off"
                      spellCheck={false}
                      className="font-mono"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Label htmlFor={typeId}>Type</Label>
                    <Select value={field.type} onValueChange={(type) => updateField(field.id, { type })}>
                      <SelectTrigger id={typeId}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {types.filter(Boolean).map((type) => (
                          <SelectItem key={type} value={type}>
                            {type}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => removeField(field.id)}
                    aria-label={`Delete ${kind} ${field.name.trim() || index + 1}`}
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
                {kind === "input" ? (
                  <div className="grid gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                    <div className="min-w-0 space-y-1.5">
                      <Label htmlFor={descriptionId}>
                        <span className="sr-only">{label}: </span>Description{" "}
                        <span className="font-normal text-muted-foreground">(optional)</span>
                      </Label>
                      <Input
                        id={descriptionId}
                        value={field.description ?? ""}
                        onChange={(e) => updateField(field.id, { description: e.target.value })}
                        placeholder="The order number on the receipt"
                        autoComplete="off"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id={requiredId}
                        checked={!field.optional}
                        onCheckedChange={(checked) => updateField(field.id, { optional: checked !== true })}
                      />
                      <Label htmlFor={requiredId} className="flex min-h-11 items-center lg:min-h-9">
                        <span className="sr-only">{label}: </span>Required
                      </Label>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button ref={addButtonRef} type="button" size="sm" variant="outline" onClick={addField}>
          <Plus aria-hidden="true" />
          Add {kind}
        </Button>
        {fields.some((field) => !field.name.trim()) ? (
          <p className="text-xs text-muted-foreground">Rows without a name are not saved.</p>
        ) : null}
      </div>
    </div>
  );
}
