import { useRef, useState } from "react";
import { Paperclip, X } from "lucide-react";

import { RunStatus } from "@/components/state/RunStatus";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { PublicDocument } from "@/lib/publicApi";

import { FILE_TYPES, type useVisitorFiles } from "./useVisitorFiles";

type VisitorFilesState = ReturnType<typeof useVisitorFiles>;

export function AttachButton({ onAdd, disabled }: { onAdd: VisitorFilesState["add"]; disabled: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        accept={FILE_TYPES.join(",")}
        aria-label="Files to attach"
        onChange={(event) => {
          const chosen = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (chosen.length) onAdd(chosen);
        }}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="-mr-3"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        <Paperclip aria-hidden="true" />
        Attach files
      </Button>
    </>
  );
}

function FileStatus({ file }: { file: PublicDocument }) {
  if (file.status === "ready") return <RunStatus tone="success">Ready to ask about</RunStatus>;
  if (file.status === "processing") return <RunStatus tone="neutral">Reading the file</RunStatus>;
  return (
    <>
      <RunStatus tone="error">Could not be read</RunStatus>
      {file.error ? <span className="block text-sm">{file.error}</span> : null}
    </>
  );
}

interface FileListProps {
  state: VisitorFilesState;
  disabled: boolean;
  /** The Remove button that opened the dialog goes away, so focus moves to the message box. */
  focusMessage: () => void;
}

export function FileList({ state, disabled, focusMessage }: FileListProps) {
  const { files, uploads, listError, load, remove, dismiss } = state;
  const [removing, setRemoving] = useState<PublicDocument | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const confirmRemove = async () => {
    if (!removing) return;
    setPendingId(removing.document_id);
    setRemoveError(null);
    setRemoveError(await remove(removing));
    setPendingId(null);
  };

  if (!files.length && !uploads.length && !listError) return null;

  return (
    <section aria-labelledby="visitor-files" className="mb-2 max-h-[min(30dvh,10rem)] overflow-y-auto rounded-md border bg-background px-3 py-2">
      <h2 id="visitor-files" className="text-sm">
        Your files
      </h2>
      {listError ? (
        <p role="alert" className="text-sm">
          {listError}{" "}
          <Button type="button" variant="link" size="sm" className="px-1" onClick={() => void load()}>
            Retry
          </Button>
        </p>
      ) : null}
      {removeError ? (
        <p role="alert" className="text-sm text-destructive">
          {removeError}
        </p>
      ) : null}
      <ul aria-live="polite" className="divide-y">
        {files.map((file) => (
          <li key={file.document_id} className="flex items-center gap-2 py-1">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium" title={file.filename}>
                {file.filename}
              </p>
              <FileStatus file={file} />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled || pendingId === file.document_id}
              aria-label={`Remove ${file.filename}`}
              onClick={() => setRemoving(file)}
            >
              {pendingId === file.document_id ? "Removing" : "Remove"}
            </Button>
          </li>
        ))}
        {uploads.map((entry) => (
          <li key={entry.key} className="flex items-center gap-2 py-1">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium" title={entry.filename}>
                {entry.filename}
              </p>
              {entry.error ? (
                <>
                  <RunStatus tone="error">Not attached</RunStatus>
                  <span className="block text-sm">{entry.error}</span>
                </>
              ) : (
                <RunStatus tone="neutral">Uploading</RunStatus>
              )}
            </div>
            {entry.error ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Dismiss the message about ${entry.filename}`}
                onClick={() => dismiss(entry.key)}
              >
                <X aria-hidden="true" />
              </Button>
            ) : null}
          </li>
        ))}
      </ul>

      <AlertDialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            focusMessage();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">Remove this file?</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              The assistant can no longer use {removing?.filename}. You can attach it again later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep file</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmRemove()}>Remove file</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
