import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { RunStatus } from "@/components/state/RunStatus";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLLMProviderMutations } from "@/domain/llmProviders";
import type { LLMProvider, Project } from "@/lib/api";
import { errorText, formatContext, needsKey } from "./providerModel";
import { TestResult } from "./TestResult";
import type { ConnectionTests } from "./useConnectionTests";

interface ModelRowProps {
  row: LLMProvider;
  pinned: Project[];
  tests: ConnectionTests;
  onEdit: () => void;
  onDelete: () => void;
}

export function ModelRow({ row, pinned, tests, onEdit, onDelete }: ModelRowProps) {
  const { setDefault } = useLLMProviderMutations();
  const context = formatContext(row.limits?.context_window);
  const testing = tests.isTesting(row.provider_id);

  const makeDefault = async () => {
    try {
      await setDefault.mutateAsync(row.provider_id);
      toast.success(`${row.model} is now the default`);
    } catch (error) {
      toast.error(errorText(error, "The default was not changed. Try again."));
    }
  };

  return (
    <li className="flex flex-col gap-3 p-4 md:flex-row md:items-start md:justify-between">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 break-all font-mono text-sm font-medium">{row.model}</span>
          {row.is_default ? <Badge variant="secondary">Default</Badge> : null}
          {row.is_active ? null : <Badge variant="outline">Off</Badge>}
          {context ? <span className="text-xs text-muted-foreground">{context} token context</span> : null}
        </div>
        {needsKey(row) ? <RunStatus tone="warning">No API key</RunStatus> : null}
        <TestResult row={row} tests={tests} />
        {pinned.length ? (
          <p className="break-words text-xs text-muted-foreground">
            Pinned projects: {pinned.map((project) => project.name).join(", ")}
            {row.is_active ? "" : ". They use the default model while this one is off."}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {row.is_default ? null : (
          <Button size="sm" variant="ghost" disabled={setDefault.isPending} aria-label={`Set as default: ${row.model}`} onClick={makeDefault}>
            {setDefault.isPending ? "Setting..." : "Set as default"}
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={testing} aria-label={`Test ${row.model}`} onClick={() => tests.run(row)}>
          {testing ? "Testing..." : "Test"}
        </Button>
        <Button size="icon" variant="ghost" aria-label={`Edit model ${row.model}`} onClick={onEdit}>
          <Pencil aria-hidden="true" />
        </Button>
        <Button size="icon" variant="ghost" aria-label={`Delete model ${row.model}`} onClick={onDelete}>
          <Trash2 aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
}
