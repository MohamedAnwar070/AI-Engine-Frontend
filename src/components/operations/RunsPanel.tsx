import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Section } from "@/components/layout/Section";
import { AsyncState } from "@/components/state/AsyncState";
import { RunStatus, type StatusTone } from "@/components/state/RunStatus";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useReplayExecution } from "@/domain/intelligence";
import { useExecutionHistory, useProjectNodes } from "@/domain/nodes";
import type { ExecutionHistoryItem, ExecutionMetadata } from "@/lib/api";
import { fullTime, timeAgo } from "@/lib/time";

import { errorText, formatMs } from "./format";
import { QueryRegion } from "./QueryRegion";
import { ToolName } from "./ToolName";

const RUN_LIMIT = 15;

const STATUS: Record<ExecutionMetadata["status"], { tone: StatusTone; text: string }> = {
  success: { tone: "success", text: "Succeeded" },
  cached: { tone: "neutral", text: "Cached result" },
  error: { tone: "error", text: "Failed" },
  timeout: { tone: "error", text: "Timed out" },
};

const didFail = (status: ExecutionMetadata["status"]) => status === "error" || status === "timeout";

export function RunsPanel({ projectId }: { projectId: string }) {
  const [failedOnly, setFailedOnly] = useState(false);
  const runs = useExecutionHistory(projectId, RUN_LIMIT, { enabled: true, poll: true, pollIntervalMs: 20000 });
  const tools = useProjectNodes(projectId);
  const replay = useReplayExecution();
  const runtimes = useMemo(
    () => new Map((tools.data || []).map((tool) => [tool.node_id, tool.runtime ?? "javascript"])),
    [tools.data],
  );

  const handleReplay = async (run: ExecutionHistoryItem) => {
    try {
      const result = await replay.mutateAsync(run.execution_id);
      if (didFail(result.metadata.status)) {
        toast.error(`${run.node_name} ran again and failed. Open the newest run for details.`);
      } else {
        toast.success(`${run.node_name} ran again`);
      }
    } catch (error) {
      toast.error(`Could not run ${run.node_name} again: ${errorText(error)}`);
    }
  };

  return (
    <Section
      title="Recent runs"
      description={`The last ${RUN_LIMIT} tool runs, checked every 20 seconds. "Run again" calls the tool with the same input, so anything it changes will be changed again.`}
      actions={
        <Button size="sm" variant="outline" disabled={runs.isFetching} onClick={() => runs.refetch()}>
          {runs.isFetching ? "Refreshing..." : "Refresh"}
        </Button>
      }
    >
      <QueryRegion
        query={runs}
        loading="Loading runs"
        errorTitle="Runs did not load"
        isEmpty={(data) => data.length === 0}
        empty={
          <AsyncState
            tone="empty"
            title="No runs yet"
            description="Send this project a message in chat, or use the Tests tab. Each tool it calls is listed here."
          />
        }
      >
        {(data) => {
          const visible = failedOnly ? data.filter((run) => didFail(run.metadata.status)) : data;
          return (
            <>
              <div className="mb-2 flex items-center gap-2">
                <Checkbox id="runs-failed-only" checked={failedOnly} onCheckedChange={(checked) => setFailedOnly(checked === true)} />
                <Label htmlFor="runs-failed-only" className="flex min-h-11 items-center font-normal lg:min-h-8">
                  Failed runs only
                </Label>
              </div>
              {visible.length === 0 ? (
                <AsyncState
                  tone="empty"
                  title="No failures in these runs"
                  description="None of the runs loaded here failed or timed out. Older runs are not shown."
                  actionLabel="Show all runs"
                  onAction={() => setFailedOnly(false)}
                />
              ) : (
                <ul className="divide-y rounded-lg border bg-card">
                  {visible.map((run) => {
                    const status = STATUS[run.metadata.status] ?? { tone: "neutral" as const, text: run.metadata.status };
                    const isReplaying = replay.isPending && replay.variables === run.execution_id;
                    return (
                      <li key={run.execution_id} className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                          <div className="min-w-0 flex-1 basis-48">
                            <ToolName name={run.node_name} runtime={runtimes.get(run.node_id)} />
                            <p className="mt-0.5 text-xs text-muted-foreground" title={fullTime(run.created_at)}>
                              {timeAgo(run.created_at)}, from {run.source}, {formatMs(run.metadata.duration_ms)}
                            </p>
                          </div>
                          <RunStatus tone={status.tone}>{status.text}</RunStatus>
                          <Button
                            size="sm"
                            variant="outline"
                            aria-label={isReplaying ? `Running ${run.node_name}` : `Run again: ${run.node_name}`}
                            disabled={replay.isPending}
                            onClick={() => handleReplay(run)}
                          >
                            {isReplaying ? "Running..." : "Run again"}
                          </Button>
                        </div>
                        <details className="mt-1">
                          <summary className="flex min-h-11 w-fit items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground lg:min-h-8">
                            Input and result
                          </summary>
                          <pre
                            tabIndex={0}
                            aria-label={`Input and result of ${run.node_name}`}
                            className="mt-1 max-h-80 overflow-auto rounded-md border bg-muted p-3 font-mono text-xs"
                          >
                            {JSON.stringify({ input: run.input_data, result: run.result }, null, 2)}
                          </pre>
                        </details>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          );
        }}
      </QueryRegion>
    </Section>
  );
}
