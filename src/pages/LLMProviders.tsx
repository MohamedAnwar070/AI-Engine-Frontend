import { useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";

import { PageContainer } from "@/components/layout/PageContainer";
import { Section } from "@/components/layout/Section";
import { AddProviderDialog } from "@/components/providers/AddProviderDialog";
import { DefaultModelPanel } from "@/components/providers/DefaultModelPanel";
import { DeleteModelsDialog, type DeleteTarget } from "@/components/providers/DeleteModelsDialog";
import { ModelDialog } from "@/components/providers/ModelDialog";
import { ProviderGroupPanel } from "@/components/providers/ProviderGroupPanel";
import { errorText, groupProviders, type ProviderGroup } from "@/components/providers/providerModel";
import { useConnectionTests } from "@/components/providers/useConnectionTests";
import { AsyncState } from "@/components/state/AsyncState";
import { PageSkeleton } from "@/components/state/PageSkeleton";
import { Button } from "@/components/ui/button";
import { useLLMCatalog, useLLMProviders } from "@/domain/llmProviders";
import { useProjects } from "@/domain/projects";
import type { LLMProvider } from "@/lib/api";

const TITLE = "LLM providers";
const DESCRIPTION = "Connect a language model and choose which one chats use.";

interface ModelDialogState {
  group: ProviderGroup;
  row?: LLMProvider;
  initialModel?: string;
}

export default function LLMProviders() {
  const providersQuery = useLLMProviders();
  const catalogQuery = useLLMCatalog();
  const projectsQuery = useProjects();
  const tests = useConnectionTests();

  const [addingProvider, setAddingProvider] = useState(false);
  const [modelDialog, setModelDialog] = useState<ModelDialogState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const providers = providersQuery.data;
  const catalog = catalogQuery.data?.providers;
  const groups = useMemo(() => groupProviders(providers ?? [], catalog ?? []), [providers, catalog]);
  const projects = projectsQuery.data ?? [];

  if (providersQuery.isLoading) {
    return <PageSkeleton title={TITLE} description="Loading providers" rows={3} />;
  }

  if (!providers) {
    return (
      <PageContainer title={TITLE} description={DESCRIPTION}>
        <AsyncState
          title="Providers did not load"
          description={errorText(providersQuery.error, "The server did not answer. Check that it is running, then retry.")}
          actionLabel="Retry"
          onAction={() => providersQuery.refetch()}
        />
      </PageContainer>
    );
  }

  const addButton = (
    <Button onClick={() => setAddingProvider(true)}>
      <Plus aria-hidden="true" />
      Add provider
    </Button>
  );

  return (
    <PageContainer title={TITLE} description={DESCRIPTION} actions={groups.length ? addButton : undefined}>
      <div ref={contentRef} tabIndex={-1} className="space-y-8 outline-none">
        {providersQuery.isError ? (
          <AsyncState
            title="This list may be out of date"
            description={`The last refresh failed. ${errorText(providersQuery.error, "The server did not answer.")}`}
            actionLabel="Retry"
            onAction={() => providersQuery.refetch()}
          />
        ) : null}

        {groups.length ? (
          <>
            <DefaultModelPanel providers={providers} groups={groups} tests={tests} />
            <Section title="Providers" description="Models under one provider share its endpoint settings.">
              <div className="space-y-4">
                {groups.map((group) => (
                  <ProviderGroupPanel
                    key={group.anchorId}
                    group={group}
                    projects={projects}
                    tests={tests}
                    onAddModel={(initialModel) => setModelDialog({ group, initialModel })}
                    onEditModel={(row) => setModelDialog({ group, row })}
                    onDelete={(rows, wholeProvider) => setDeleteTarget({ label: group.label, rows, wholeProvider })}
                  />
                ))}
              </div>
            </Section>
          </>
        ) : (
          <AsyncState
            tone="empty"
            title="No providers yet"
            description="Chats need a language model to answer. Add a provider with its API key, then test the connection."
            action={addButton}
          />
        )}
      </div>

      {addingProvider ? <AddProviderDialog onClose={() => setAddingProvider(false)} /> : null}
      {modelDialog ? <ModelDialog {...modelDialog} onClose={() => setModelDialog(null)} /> : null}
      {deleteTarget ? (
        <DeleteModelsDialog
          target={deleteTarget}
          projects={projects}
          onClose={() => setDeleteTarget(null)}
          focusAfterDelete={() => contentRef.current?.focus()}
        />
      ) : null}
    </PageContainer>
  );
}
