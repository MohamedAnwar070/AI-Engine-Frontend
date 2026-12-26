import { type ReactNode, useId } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

interface FieldTextProps {
  label: string;
  hint?: ReactNode;
  error?: string;
}

function FieldText({ id, hint, error }: { id: string; hint?: ReactNode; error?: string }) {
  return (
    <>
      {hint ? <p id={`${id}-hint`} className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{hint}</p> : null}
      {error ? <p id={`${id}-error`} role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">{error}</p> : null}
    </>
  );
}

function describedBy(id: string, hint?: ReactNode, error?: string) {
  return [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
}

interface TextFieldProps extends FieldTextProps, Omit<React.ComponentProps<"input">, "onChange" | "value" | "ref"> {
  value: string;
  onValueChange?: (value: string) => void;
  /** Button that applies this field, placed beside the input. */
  action?: ReactNode;
}

export function TextField({ label, hint, error, value, onValueChange, action, className, ...input }: TextFieldProps) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input
          {...input}
          id={id}
          value={value}
          onChange={(event) => onValueChange?.(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          className={cn("min-w-0", className)}
        />
        {action}
      </div>
      <FieldText id={id} hint={hint} error={error} />
    </div>
  );
}

interface SelectFieldProps extends FieldTextProps {
  value: string;
  onValueChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
  disabled?: boolean;
  action?: ReactNode;
}

export function SelectField({ label, hint, error, value, onValueChange, options, placeholder, disabled, action }: SelectFieldProps) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Select value={value} onValueChange={onValueChange} disabled={disabled}>
          <SelectTrigger
            id={id}
            className="min-w-0"
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(id, hint, error)}
          >
            <SelectValue placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {action}
      </div>
      <FieldText id={id} hint={hint} error={error} />
    </div>
  );
}
