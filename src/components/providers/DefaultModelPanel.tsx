import { Section } from "@/components/layout/Section";
import { RunStatus } from "@/components/state/RunStatus";
import { Button } from "@/components/ui/button";
import type { LLMProvider } from "@/lib/api";
import { getActiveDefault, needsKey, type ProviderGroup } from "./providerModel";
import { TestResult } from "./TestResult";
import type { ConnectionTests } from "./useConnectionTests";

interface DefaultModelPanelProps {
  providers: LLMProvider[];
  groups: ProviderGroup[];
  tests: ConnectionTests;
}

export function DefaultModelPanel({ providers, groups, tests }: DefaultModelPanelProps) {
  const current = getActiveDefault(providers);
  const marked = providers.find((row) => row.is_default);
  const group = groups.find((item) => item.rows.some((row) => row.provider_id === current?.provider_id));
  const testing = current ? tests.isTesting(current.provider_id) : false;

  return (
    <Section title="Default model" description="Chats use this model unless their project is pinned to another one.">
      <div className="rounded-lg border bg-card p-4">
        {current ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-2">
              <div>
                <p className="break-all font-mono text-base font-medium">{current.model}</p>
                <p className="break-words text-sm text-muted-foreground">{group?.label ?? current.name}</p>
              </div>
              {needsKey(current) ? <RunStatus tone="warning">No API key. Add one in this provider's settings.</RunStatus> : null}
              <TestResult row={current} tests={tests} />
              {marked && marked.provider_id !== current.provider_id ? (
                <p className="text-sm text-muted-foreground">
                  <span className="break-all font-mono">{marked.model}</span> is set as default but is off, so chats use this model instead.
                </p>
              ) : null}
            </div>
            <Button variant="outline" className="shrink-0" disabled={testing} onClick={() => tests.run(current)}>
              {testing ? "Testing..." : "Test connection"}
            </Button>
          </div>
        ) : (
          <div>
            <RunStatus tone="warning">No model is on</RunStatus>
            <p className="mt-1 text-sm text-muted-foreground">Turn on a provider below so chats have a model to use.</p>
          </div>
        )}
      </div>
    </Section>
  );
}
