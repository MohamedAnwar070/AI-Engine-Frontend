import { useState } from "react";

import { AsyncState } from "@/components/state/AsyncState";
import { Button } from "@/components/ui/button";
import { useLLMProviderModels } from "@/domain/llmProviders";
import { TextField } from "./Field";
import { errorText } from "./providerModel";

interface ModelBrowserProps {
  providerId: string;
  onPick: (model: string) => void;
}

/** Model ids reported by the provider's own listing. Choosing one opens the add form with it filled in. */
export function ModelBrowser({ providerId, onPick }: ModelBrowserProps) {
  const query = useLLMProviderModels(providerId, true);
  const [filter, setFilter] = useState("");
  const models = query.data?.models;

  if (!models) {
    if (query.isFetching) return <p role="status" className="text-sm text-muted-foreground">Loading this provider's models...</p>;
    return (
      <AsyncState
        title="The provider's models did not load"
        description={`${errorText(query.error, "The provider did not answer.")} You can still add a model by typing its id.`}
        actionLabel="Retry"
        onAction={() => query.refetch()}
      />
    );
  }
  if (!models.length) {
    return (
      <AsyncState
        tone="empty"
        title="The provider listed no models"
        description="Add a model by typing its id instead."
        actionLabel={query.isFetching ? "Checking..." : "Check again"}
        onAction={() => query.refetch()}
      />
    );
  }

  const visible = models.filter((model) => model.toLowerCase().includes(filter.trim().toLowerCase()));
  return (
    <div className="space-y-3">
      <TextField
        label="Filter offered models"
        type="search"
        value={filter}
        onValueChange={setFilter}
        hint={`${visible.length} of ${models.length} shown`}
      />
      {visible.length ? (
        <ul className="max-h-72 divide-y overflow-y-auto rounded-md border">
          {visible.map((model) => (
            <li key={model} className="flex items-center justify-between gap-3 py-1 pl-3 pr-1">
              <span className="min-w-0 break-all font-mono text-sm">{model}</span>
              <Button size="sm" variant="ghost" aria-label={`Add ${model}`} onClick={() => onPick(model)}>Add</Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="break-words text-sm text-muted-foreground">No models match "{filter}". Clear the filter to see all of them.</p>
      )}
    </div>
  );
}
