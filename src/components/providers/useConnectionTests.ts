import { useState } from "react";
import { toast } from "sonner";

import { useLLMProviderMutations } from "@/domain/llmProviders";
import type { LLMProvider } from "@/lib/api";
import { errorText } from "./providerModel";

export interface ConnectionTests {
  isTesting: (providerId: string) => boolean;
  /** Set when the test request itself was rejected. The server does not store those. */
  requestError: (providerId: string) => string | undefined;
  run: (row: LLMProvider) => Promise<void>;
}

export function useConnectionTests(): ConnectionTests {
  const { test } = useLLMProviderMutations();
  const [testing, setTesting] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});

  const run = async (row: LLMProvider) => {
    const id = row.provider_id;
    setTesting((current) => [...current, id]);
    setErrors((current) => ({ ...current, [id]: undefined }));
    try {
      const result = await test.mutateAsync(id);
      if (result.ok) {
        toast.success(`${row.model} replied in ${Math.round(result.latency_ms)} ms`);
      } else {
        toast.error(`${row.model} failed its test. The error is shown with the model.`);
      }
    } catch (error) {
      setErrors((current) => ({ ...current, [id]: errorText(error, "The test request failed. Try again.") }));
      toast.error(`${row.model} could not be tested. The error is shown with the model.`);
    } finally {
      setTesting((current) => current.filter((item) => item !== id));
    }
  };

  return { isTesting: (id) => testing.includes(id), requestError: (id) => errors[id], run };
}
