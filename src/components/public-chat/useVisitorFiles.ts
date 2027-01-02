import { useCallback, useEffect, useRef, useState } from "react";

import { publicApi, PublicApiError, type PublicDocument } from "@/lib/publicApi";

export const FILE_TYPES = [".pdf", ".docx", ".txt", ".md", ".csv"];
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const POLL_MS = 3000;

export interface FileUpload {
  key: string;
  filename: string;
  /** Set when the upload failed. */
  error?: string;
}

interface VisitorFilesOptions {
  sessionId: number;
  withSession: <T>(call: (token: string) => Promise<T>) => Promise<T>;
  /** Called with every API error, so an ended chat closes everywhere. */
  onError: (error: PublicApiError) => void;
}

function checkFile(file: File): string | null {
  if (!FILE_TYPES.some((type) => file.name.toLowerCase().endsWith(type))) {
    return "This file type is not supported. Choose a PDF, DOCX, TXT, MD or CSV file.";
  }
  if (file.size === 0) return "This file is empty.";
  if (file.size > MAX_FILE_BYTES) return "This file is larger than 10 MB.";
  return null;
}

export function useVisitorFiles({ sessionId, withSession, onError }: VisitorFilesOptions) {
  const [files, setFiles] = useState<PublicDocument[]>([]);
  const [uploads, setUploads] = useState<FileUpload[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const nextKey = useRef(0);
  /** The API takes one file at a time, so files chosen during an upload wait for it. */
  const queue = useRef<Promise<void>>(Promise.resolve());
  /** Raised by every change, so a list requested before it cannot undo it. */
  const change = useRef(0);

  const messageOf = useCallback(
    (caught: unknown) => {
      if (!(caught instanceof PublicApiError)) return "Something went wrong. Try again.";
      onError(caught);
      return caught.message;
    },
    [onError],
  );

  const load = useCallback(async () => {
    const seen = change.current;
    try {
      const list = await withSession(publicApi.getDocuments);
      if (seen !== change.current) return;
      setFiles(list);
      setListError(null);
    } catch (caught) {
      if (seen === change.current) setListError(`Could not check your files. ${messageOf(caught)}`);
    }
  }, [withSession, messageOf]);

  useEffect(() => {
    void load();
  }, [load, sessionId]);

  const isProcessing = files.some((file) => file.status === "processing");
  useEffect(() => {
    if (!isProcessing) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [isProcessing, load]);

  const upload = async (key: string, file: File) => {
    const problem = checkFile(file);
    const fail = (error: string) =>
      setUploads((current) => current.map((entry) => (entry.key === key ? { ...entry, error } : entry)));
    if (problem) {
      fail(problem);
      return;
    }
    try {
      const added = await withSession((token) => publicApi.uploadDocument(token, file));
      change.current += 1;
      setFiles((current) => [...current.filter((item) => item.document_id !== added.document_id), added]);
      setUploads((current) => current.filter((entry) => entry.key !== key));
    } catch (caught) {
      fail(messageOf(caught));
    }
  };

  const add = (chosen: File[]) => {
    const entries = chosen.map((file) => ({ key: String(nextKey.current++), file }));
    setUploads((current) => [
      ...current.filter((entry) => !entry.error),
      ...entries.map(({ key, file }) => ({ key, filename: file.name })),
    ]);
    for (const { key, file } of entries) queue.current = queue.current.then(() => upload(key, file));
  };

  /** Resolves to an error message, or null when the file is gone. */
  const remove = async (file: PublicDocument): Promise<string | null> => {
    try {
      await withSession((token) => publicApi.deleteDocument(token, file.document_id));
    } catch (caught) {
      const isGone = caught instanceof PublicApiError && caught.code === "document_not_found";
      if (!isGone) return `Could not remove ${file.filename}. ${messageOf(caught)}`;
    }
    change.current += 1;
    setFiles((current) => current.filter((item) => item.document_id !== file.document_id));
    return null;
  };

  const dismiss = (key: string) => setUploads((current) => current.filter((entry) => entry.key !== key));

  return { files, uploads, listError, load, add, remove, dismiss };
}
