import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { EMPTY_SOURCE, MAX_SELECTED, type SourceDraft, suggestAuth, suggestBaseUrl } from "@/components/openapi/importModel";
import { OperationsStep } from "@/components/openapi/OperationsStep";
import { SettingsStep, type SettingsDraft } from "@/components/openapi/SettingsStep";
import { SourceStep } from "@/components/openapi/SourceStep";
import { RunStatus } from "@/components/state/RunStatus";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { queryKeys } from "@/domain/queryKeys";
import {
  api,
  type OpenApiImportOptions,
  type OpenApiImportResult,
  type OpenApiPreview,
  type OpenApiSource,
} from "@/lib/api";

const STEPS = ["Choose the API file", "Choose operations", "Connect to the API", "Result"];

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;

interface OpenApiImportDialogProps {
  projectId: string;
  isGraph: boolean;
  onClose: () => void;
}

export function OpenApiImportDialog({ projectId, isGraph, onClose }: OpenApiImportDialogProps) {
  const queryClient = useQueryClient();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(0);
  const [step, setStep] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [sourceDraft, setSourceDraft] = useState<SourceDraft>(EMPTY_SOURCE);
  const [read, setRead] = useState<{ source: OpenApiSource; preview: OpenApiPreview } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [settings, setSettings] = useState<SettingsDraft | null>(null);
  const [result, setResult] = useState<OpenApiImportResult | null>(null);

  const operations = useMemo(() => {
    const keys = new Set(selected);
    return read?.preview.operations.filter((operation) => keys.has(operation.key)) ?? [];
  }, [read, selected]);

  // The button that was pressed is gone after a step change, so focus moves to the new heading.
  useEffect(() => {
    if (step !== shownStep.current) headingRef.current?.focus();
    shownStep.current = step;
  }, [step]);

  const goTo = (next: number) => {
    setFailure(null);
    setStep(next);
  };

  const readFile = async (source: OpenApiSource) => {
    setFailure(null);
    setIsBusy(true);
    try {
      const preview = await api.previewOpenApi(projectId, source);
      const auth = suggestAuth(preview);
      setRead({ source, preview });
      setSelected(
        preview.operations
          .filter((operation) => operation.supported && !operation.changes_data)
          .slice(0, MAX_SELECTED)
          .map((operation) => operation.key),
      );
      setSettings({
        baseUrl: suggestBaseUrl(preview, source),
        authMode: auth.mode,
        authHeader: auth.header,
        authPrefix: auth.prefix,
        envName: "",
        bindings: {},
        approveChanges: true,
      });
      goTo(1);
    } catch (error) {
      setFailure(errorText(error, "The file could not be read. Try again."));
    } finally {
      setIsBusy(false);
    }
  };

  const importTools = async (options: Omit<OpenApiImportOptions, "selected">) => {
    if (!read) return;
    setFailure(null);
    setIsBusy(true);
    try {
      setResult(
        await api.importOpenApi(projectId, read.source, {
          ...options,
          selected: operations.map((operation) => operation.key),
        }),
      );
      goTo(3);
    } catch (error) {
      setFailure(errorText(error, "The tools were not created. Try again."));
    } finally {
      // Also after a failure: some tools may already have been created.
      queryClient.invalidateQueries({ queryKey: queryKeys.nodes(projectId) });
      setIsBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isBusy && onClose()}>
      <DialogContent
        className="max-w-3xl"
        // A stray click must not throw away the choices made so far.
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader className="pr-8 text-left">
          <DialogTitle>Import from API file</DialogTitle>
          <DialogDescription>Creates tools that call your API, from the file that describes it.</DialogDescription>
        </DialogHeader>

        <div className="min-w-0 space-y-4">
          <h3 ref={headingRef} tabIndex={-1} className="text-sm outline-none">
            Step {step + 1} of {STEPS.length}: {STEPS[step]}
          </h3>

          {step === 0 ? (
            <SourceStep
              draft={sourceDraft}
              onChange={setSourceDraft}
              isReading={isBusy}
              failure={failure}
              onRead={readFile}
              onCancel={onClose}
            />
          ) : null}
          {step === 1 && read ? (
            <OperationsStep
              preview={read.preview}
              selected={selected}
              onChange={setSelected}
              onBack={() => goTo(0)}
              onNext={() => goTo(2)}
            />
          ) : null}
          {step === 2 && read && settings ? (
            <SettingsStep
              preview={read.preview}
              operations={operations}
              isGraph={isGraph}
              draft={settings}
              onChange={setSettings}
              isImporting={isBusy}
              failure={failure}
              onBack={() => goTo(1)}
              onImport={importTools}
            />
          ) : null}
          {step === 3 && result ? <ResultStep result={result} onClose={onClose} /> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ResultStep({ result: { created, skipped }, onClose }: { result: OpenApiImportResult; onClose: () => void }) {
  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <h4 className="text-sm">
          {created.length ? (
            <RunStatus tone="success">
              {created.length} {created.length === 1 ? "tool" : "tools"} created
            </RunStatus>
          ) : (
            "No tools were created"
          )}
        </h4>
        {created.length ? (
          <ul className="max-h-60 divide-y overflow-y-auto rounded-md border bg-card">
            {created.map((name) => (
              <li key={name} className="break-all px-3 py-2 font-mono text-sm">
                {name}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      {skipped.length ? (
        <section className="space-y-2">
          <h4 className="text-sm">
            {skipped.length} {skipped.length === 1 ? "operation" : "operations"} skipped
          </h4>
          <ul className="max-h-60 divide-y overflow-y-auto rounded-md border bg-card">
            {skipped.map(({ name, reason }) => (
              <li key={name} className="px-3 py-2 text-sm">
                <span className="break-all font-mono">{name}</span>
                <p className="text-muted-foreground [overflow-wrap:anywhere]">{reason}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {created.length ? (
        <p className="text-sm text-muted-foreground">
          Read the description of each tool once. The assistant uses it to decide when to call the tool.
        </p>
      ) : null}
      <DialogFooter>
        <Button type="button" onClick={onClose}>
          Done
        </Button>
      </DialogFooter>
    </div>
  );
}
