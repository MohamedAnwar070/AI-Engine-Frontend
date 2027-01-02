import { type FormEvent, type ReactNode, useId, useState } from "react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ConfirmDialogProps {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  pendingLabel: string;
  /** Text the person has to type before the action is allowed. */
  typeToConfirm?: string;
  /** Closes the dialog when it resolves. A rejection is shown and the dialog stays open. */
  onConfirm: () => Promise<unknown>;
  onClose: () => void;
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  pendingLabel,
  typeToConfirm,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const inputId = useId();
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // React events pass through portals, so an outer form would be submitted too.
    event.stopPropagation();
    if (typeToConfirm !== undefined && typed.trim() !== typeToConfirm.trim()) {
      setError("The name does not match. Type it exactly as shown.");
      document.getElementById(inputId)?.focus();
      return;
    }
    setError(null);
    setIsPending(true);
    try {
      await onConfirm();
      onClose();
    } catch (reason) {
      setError(reason instanceof Error && reason.message ? reason.message : "The request failed. Try again.");
      setIsPending(false);
    }
  };

  return (
    <AlertDialog open onOpenChange={(open) => !open && !isPending && onClose()}>
      <AlertDialogContent>
        <form onSubmit={submit} noValidate className="min-w-0 space-y-4">
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle className="[overflow-wrap:anywhere]">{title}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 [overflow-wrap:anywhere]">{description}</div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          {typeToConfirm !== undefined ? (
            <div className="space-y-1.5">
              <Label htmlFor={inputId} className="block leading-normal [overflow-wrap:anywhere]">
                Type <span className="select-all font-semibold">{typeToConfirm}</span> to confirm
              </Label>
              <Input
                id={inputId}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${inputId}-error` : undefined}
              />
            </div>
          ) : null}
          {error ? (
            <p id={`${inputId}-error`} role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">
              {error}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel type="button" disabled={isPending}>
              Cancel
            </AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={isPending}>
              {isPending ? pendingLabel : confirmLabel}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
