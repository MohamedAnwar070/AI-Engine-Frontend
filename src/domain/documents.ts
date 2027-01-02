import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, type ProjectDocument } from "@/lib/api";

const documentsKey = (projectId?: string) => ["documents", projectId] as const;

export const DOCUMENT_EXTENSIONS = [".pdf", ".docx", ".txt", ".md", ".csv"];
const MAX_BYTES = 10 * 1024 * 1024;

export function useDocuments(projectId: string) {
  return useQuery({
    queryKey: documentsKey(projectId),
    queryFn: () => api.getDocuments(projectId),
    refetchInterval: (query) =>
      query.state.data?.some((document) => document.status === "processing") ? 3000 : false,
  });
}

export function useDeleteDocument(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (documentId: string) => api.deleteDocument(projectId, documentId),
    onSuccess: (_result, documentId) => {
      queryClient.setQueryData<ProjectDocument[]>(documentsKey(projectId), (current) =>
        current?.filter((document) => document.document_id !== documentId),
      );
      queryClient.invalidateQueries({ queryKey: documentsKey(projectId) });
    },
  });
}

/** A file that is on its way, or that the server did not accept. */
export interface PendingUpload {
  id: number;
  filename: string;
  error?: string;
}

function fileProblem(file: File): string | undefined {
  const name = file.name.toLowerCase();
  if (!DOCUMENT_EXTENSIONS.some((extension) => name.endsWith(extension))) {
    return "This file type is not supported. Choose a PDF, DOCX, TXT, MD or CSV file.";
  }
  if (file.size === 0) return "This file is empty.";
  if (file.size > MAX_BYTES) return "This file is larger than 10 MB.";
  return undefined;
}

let nextUploadId = 0;

export type DocumentUploads = ReturnType<typeof useDocumentUploads>;

/** Kept by the project page, so uploads and their errors survive a change of tab. */
export function useDocumentUploads(projectId?: string) {
  const queryClient = useQueryClient();
  const [uploads, setUploads] = useState<PendingUpload[]>([]);

  const dismiss = (id: number) => setUploads((current) => current.filter((upload) => upload.id !== id));

  const upload = async (files: File[]) => {
    if (!projectId) return;
    const entries = files.map((file) => {
      nextUploadId += 1;
      return { id: nextUploadId, filename: file.name, error: fileProblem(file), file };
    });
    setUploads((current) => [...current, ...entries.map(({ id, filename, error }) => ({ id, filename, error }))]);

    for (const { id, file, error } of entries) {
      if (error) continue;
      try {
        await api.uploadDocument(projectId, file);
        await queryClient.invalidateQueries({ queryKey: documentsKey(projectId) });
        dismiss(id);
      } catch (reason) {
        const message = reason instanceof Error && reason.message ? reason.message : "The upload failed. Try again.";
        setUploads((current) => current.map((item) => (item.id === id ? { ...item, error: message } : item)));
      }
    }
  };

  return { uploads, upload, dismiss };
}
