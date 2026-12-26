import { useRef, useState } from "react";
import { toast } from "sonner";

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
import { useLLMProviderMutations } from "@/domain/llmProviders";
import type { LLMProvider, Project } from "@/lib/api";
import { errorText } from "./providerModel";

export interface DeleteTarget {
  /** Provider name. */
  label: string;
  rows: LLMProvider[];
  wholeProvider: boolean;
}

interface DeleteModelsDialogProps {
  target: DeleteTarget;
  projects: Project[];
  onClose: () => void;
  /** Called after a delete, when the button that opened the dialog no longer exists. */
  focusAfterDelete: () => void;
}

export function DeleteModelsDialog({ target, projects, onClose, focusAfterDelete }: DeleteModelsDialogProps) {
  const { remove } = useLLMProviderMutations();
  const [rows, setRows] = useState(target.rows);
  const [open, setOpen] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string>();
  const deletedRef = useRef(false);

  const ids = new Set(rows.map((row) => row.provider_id));
  const pinned = projects.filter((project) => ids.has(project.llm_config?.provider_id ?? ""));
  const name = target.wholeProvider ? target.label : target.rows[0].model;

  const confirm = async () => {
    setDeleting(true);
    setError(undefined);
    let left = rows;
    try {
      // One at a time: deleting the default makes the server promote another row, which must not race with its own deletion.
      for (const row of rows) {
        await remove.mutateAsync(row.provider_id);
        deletedRef.current = true;
        left = left.filter((item) => item !== row);
        if (left.length) setRows(left);
      }
      toast.success(`Deleted ${name}`);
      setOpen(false);
    } catch (reason) {
      setError(`${left[0].model} was not deleted. ${errorText(reason, "Try again.")}`);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(next) => !deleting && setOpen(next)}>
      <AlertDialogContent
        className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-lg"
        onCloseAutoFocus={(event) => {
          if (deletedRef.current) {
            event.preventDefault();
            focusAfterDelete();
          }
          onClose();
        }}
      >
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle className="[overflow-wrap:anywhere]">
            {target.wholeProvider ? `Delete provider ${name}?` : `Delete model ${name}?`}
          </AlertDialogTitle>
          <AlertDialogDescription className="[overflow-wrap:anywhere]">
            {target.wholeProvider
              ? "This removes the provider, its saved key and every model listed here. You cannot undo it."
              : `This removes the model from ${target.label}. You cannot undo it.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="min-w-0 space-y-3 text-sm">
          {target.wholeProvider ? (
            <ul className="divide-y rounded-md border">
              {rows.map((row) => <li key={row.provider_id} className="break-all px-3 py-2 font-mono">{row.model}</li>)}
            </ul>
          ) : null}
          {rows.some((row) => row.is_default) ? (
            <p>This includes the default model. The next model that is on, by priority, becomes the default.</p>
          ) : null}
          {pinned.length ? (
            <p className="break-words">
              Pinned projects will use the default model instead: {pinned.map((project) => project.name).join(", ")}.
            </p>
          ) : null}
          {error ? <p role="alert" className="text-destructive [overflow-wrap:anywhere]">{error}</p> : null}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
          <Button variant="destructive" disabled={deleting} onClick={confirm}>
            {deleting ? "Deleting..." : target.wholeProvider ? "Delete provider" : "Delete model"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
