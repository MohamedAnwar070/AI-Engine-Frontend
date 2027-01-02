import { type DragEvent, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { Section } from "@/components/layout/Section";
import { ConfirmDialog } from "@/components/share/ConfirmDialog";
import { GraphModeNotice } from "@/components/share/GraphModeNotice";
import { AsyncState } from "@/components/state/AsyncState";
import { RunStatus } from "@/components/state/RunStatus";
import { Button } from "@/components/ui/button";
import { DOCUMENT_EXTENSIONS, type DocumentUploads, useDeleteDocument, useDocuments } from "@/domain/documents";
import type { ProjectDocument } from "@/lib/api";
import { fullTime, timeAgo } from "@/lib/time";
import { cn } from "@/lib/utils";

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  const kilobytes = bytes / 1024;
  return kilobytes < 1024 ? `${Math.round(kilobytes)} KB` : `${(kilobytes / 1024).toFixed(1)} MB`;
}

interface DocumentsPanelProps {
  projectId: string;
  isGraph: boolean;
  uploads: DocumentUploads;
}

export function DocumentsPanel({ projectId, isGraph, uploads }: DocumentsPanelProps) {
  const documentsQuery = useDocuments(projectId);
  const deleteDocument = useDeleteDocument(projectId);
  const [toDelete, setToDelete] = useState<ProjectDocument | null>(null);
  const documents = documentsQuery.data;

  return (
    <Section
      title="Documents"
      description="Files the assistant can search to answer questions. It names the file it used under the answer."
    >
      <div className="space-y-4">
        {isGraph ? null : (
          <GraphModeNotice projectId={projectId} title="Documents are used in Graph mode">
            This project uses Classic mode, which does not search documents. You can add files now, and they are used
            once the project is in Graph mode.
          </GraphModeNotice>
        )}

        <DropArea onFiles={uploads.upload} />

        {uploads.uploads.length ? (
          <ul aria-label="Uploads" className="divide-y rounded-lg border bg-card">
            {uploads.uploads.map(({ id, filename, error }) => (
              <li key={id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-medium [overflow-wrap:anywhere]">{filename}</p>
                  {error ? (
                    <p role="alert" className="text-sm [overflow-wrap:anywhere]">
                      <RunStatus tone="error">Not added.</RunStatus> {error}
                    </p>
                  ) : (
                    <p role="status" className="text-sm text-muted-foreground">
                      Uploading...
                    </p>
                  )}
                </div>
                {error ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="shrink-0 self-start sm:self-center"
                    aria-label={`Dismiss the message about ${filename}`}
                    onClick={() => uploads.dismiss(id)}
                  >
                    Dismiss
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        {documentsQuery.isLoading ? (
          <p role="status" className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
            Loading documents...
          </p>
        ) : !documents ? (
          <AsyncState
            title="Documents could not be loaded"
            description={documentsQuery.error?.message || "The request failed."}
            actionLabel="Retry"
            onAction={() => documentsQuery.refetch()}
          />
        ) : documents.length ? (
          <>
            {documentsQuery.isError ? (
              <p role="status" className="text-sm">
                The latest refresh failed, so this list may be out of date.
              </p>
            ) : null}
            <ul aria-label="Documents" className="divide-y rounded-lg border bg-card">
              {documents.map((document) => (
                <DocumentRow key={document.document_id} document={document} onDelete={() => setToDelete(document)} />
              ))}
            </ul>
          </>
        ) : (
          <AsyncState
            tone="empty"
            title="No documents yet"
            description="Add a price list, a policy or a manual, and the assistant can answer from it."
          />
        )}
      </div>

      {toDelete ? (
        <ConfirmDialog
          title={`Delete ${toDelete.filename}?`}
          description={<p>The file and its text are removed, and the assistant can no longer use them. You cannot undo this.</p>}
          confirmLabel="Delete document"
          pendingLabel="Deleting..."
          onConfirm={async () => {
            await deleteDocument.mutateAsync(toDelete.document_id);
            toast.success("Document deleted");
          }}
          onClose={() => setToDelete(null)}
        />
      ) : null}
    </Section>
  );
}

function DropArea({ onFiles }: { onFiles: (files: File[]) => void }) {
  const helpId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isOver, setIsOver] = useState(false);

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setIsOver(false);
    const files = Array.from(event.dataTransfer.files);
    if (files.length) onFiles(files);
  };

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setIsOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as globalThis.Node | null)) setIsOver(false);
      }}
      onDrop={drop}
      className={cn(
        "flex flex-col items-start gap-3 rounded-lg border border-dashed border-input p-5",
        isOver && "border-foreground bg-accent",
      )}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={DOCUMENT_EXTENSIONS.join(",")}
        aria-label="Documents to add"
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
      <Button type="button" aria-describedby={helpId} onClick={() => inputRef.current?.click()}>
        Choose files
      </Button>
      <div id={helpId} className="max-w-prose space-y-1 text-sm text-muted-foreground">
        <p>Or drop files here. PDF, DOCX, TXT, MD and CSV work, up to 10 MB each. A PDF can have up to 300 pages.</p>
        <p>
          Scanned pages do not work, because they are pictures without text. Use a version where you can select the
          text.
        </p>
      </div>
    </div>
  );
}

function DocumentRow({ document, onDelete }: { document: ProjectDocument; onDelete: () => void }) {
  const { filename, status, error, page_count: pages, embedding_model: model } = document;
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1">
        <h3 className="text-sm font-medium [overflow-wrap:anywhere]">{filename}</h3>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span role="status">
            <RunStatus tone={status === "ready" ? "success" : status === "failed" ? "error" : "neutral"}>
              {status === "ready" ? "Ready" : status === "failed" ? "Failed" : "Processing"}
            </RunStatus>
          </span>
          {status === "ready" ? (
            <span className="tabular-nums">
              {pages != null ? `${pages} ${pages === 1 ? "page" : "pages"}` : "Page count not available"}
            </span>
          ) : null}
          <span className="tabular-nums">{formatSize(document.size)}</span>
          <time title={fullTime(document.created_at)}>Added {timeAgo(document.created_at)}</time>
          {document.uploaded_by_visitor ? <span>Added by a visitor, used only in their chat</span> : null}
        </p>
        {status === "failed" ? (
          <p className="text-sm [overflow-wrap:anywhere]">
            {error || "The file could not be read."} Delete it, or upload a corrected file.
          </p>
        ) : null}
        {status === "ready" && model === null ? (
          <p className="max-w-prose text-xs text-muted-foreground">
            Word search only: the assistant finds this file by the words in it, not by meaning. No provider could prepare
            it for search by meaning. To try again, delete it and upload it again.
          </p>
        ) : null}
      </div>
      <Button
        size="sm"
        variant="ghost"
        className="shrink-0 self-start text-destructive"
        aria-label={`Delete document ${filename}`}
        onClick={onDelete}
      >
        Delete
      </Button>
    </li>
  );
}
