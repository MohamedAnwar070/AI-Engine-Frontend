import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Section } from "@/components/layout/Section";
import { errorText, formatMs, plural } from "@/components/operations/format";
import { ToolName } from "@/components/operations/ToolName";
import { AsyncState } from "@/components/state/AsyncState";
import { RunStatus } from "@/components/state/RunStatus";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useProjectTestRun, useProjectTestRunner } from "@/domain/settings";
import type { ProjectTestQueuedResponse, ProjectTestResponse, ProjectTestRunResponse } from "@/lib/api";
import { timeAgo } from "@/lib/time";

interface TestRunMonitorProps {
  projectId: string;
}

/** What the last "Run test" produced. Carries its project so it is never shown under another one. */
type Outcome =
  | { kind: "running"; projectId: string }
  | { kind: "queued"; projectId: string; testRunId: string }
  | { kind: "finished"; projectId: string; result: ProjectTestResponse }
  | { kind: "error"; projectId: string; message: string };

function isQueuedResponse(result: ProjectTestResponse | ProjectTestQueuedResponse): result is ProjectTestQueuedResponse {
  return "test_run_id" in result;
}

function TestResults({ result }: { result: ProjectTestResponse }) {
  return (
    <div className="space-y-3">
      <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {result.failed_tests > 0 ? (
          <RunStatus tone="error">
            {result.failed_tests} of {plural(result.total_tests, "message")} failed
          </RunStatus>
        ) : (
          <RunStatus tone="success">{plural(result.successful_tests, "message")} ran without errors</RunStatus>
        )}
        <span className="text-sm text-muted-foreground">Total time: {formatMs(result.duration_ms)}</span>
      </div>
      <ol className="divide-y rounded-lg border bg-card">
        {result.test_results.map((test) => (
          <li key={test.test_number} className="space-y-2 px-4 py-3">
            <div className="flex items-start justify-between gap-4">
              <p className="min-w-0 break-words text-sm font-medium">{test.user_message}</p>
              <RunStatus tone={test.success ? "success" : "error"} className="shrink-0">
                {test.success ? "Ran" : "Failed"}
              </RunStatus>
            </div>
            {test.error ? <p className="break-words text-sm text-destructive">{test.error}</p> : null}
            {test.bot_response ? (
              <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{test.bot_response}</p>
            ) : null}
            {test.node_executed ? <ToolName name={test.node_executed} /> : null}
            {test.execution_metadata ? (
              <p className="text-xs text-muted-foreground">
                Tool run time {formatMs(test.execution_metadata.duration_ms)}, {plural(test.execution_metadata.attempts, "attempt")}
              </p>
            ) : null}
            {test.node_result != null ? (
              <details>
                <summary className="flex min-h-11 w-fit items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground lg:min-h-8">
                  Tool result
                </summary>
                <pre
                  tabIndex={0}
                  aria-label={`Tool result for message ${test.test_number}`}
                  className="mt-1 max-h-80 overflow-auto rounded-md border bg-muted p-3 font-mono text-xs"
                >
                  {JSON.stringify(test.node_result, null, 2)}
                </pre>
              </details>
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  );
}

function QueuedRun({ run }: { run: ProjectTestRunResponse }) {
  const isWaiting = run.status === "queued" || run.status === "running";
  return (
    <div className="space-y-3">
      {isWaiting ? (
        <div role="status" className="text-sm">
          <RunStatus tone="neutral">{run.status === "queued" ? "Waiting to start" : "Running"}</RunStatus>
          <p className="mt-1 text-muted-foreground">
            {run.successful_tests + run.failed_tests} of {plural(run.total_tests, "message")} finished. Queued: {timeAgo(run.queued_at)}.
          </p>
        </div>
      ) : null}
      {run.status === "failed" || run.error ? (
        <div role="alert" className="text-sm">
          <RunStatus tone="error">The test run failed</RunStatus>
          <p className="mt-1 break-words">{run.error || "The server gave no reason. Run the test again."}</p>
        </div>
      ) : null}
      {run.result ? (
        <TestResults result={run.result} />
      ) : run.status === "completed" ? (
        <AsyncState
          tone="empty"
          title="The run finished without details"
          description={`${run.successful_tests} ran and ${run.failed_tests} failed, but the server did not return the individual results.`}
        />
      ) : null}
    </div>
  );
}

export function TestRunMonitor({ projectId }: TestRunMonitorProps) {
  const [messagesInput, setMessagesInput] = useState("");
  const [showNodeExecution, setShowNodeExecution] = useState(true);
  const [executionMode, setExecutionMode] = useState<"sync" | "async" | "auto">("auto");
  const [inputError, setInputError] = useState("");
  const [lastOutcome, setLastOutcome] = useState<Outcome | null>(null);

  const outcome = lastOutcome?.projectId === projectId ? lastOutcome : null;
  const testRunner = useProjectTestRunner(projectId);
  const queuedRun = useProjectTestRun(projectId, outcome?.kind === "queued" ? outcome.testRunId : null);

  const parsedMessages = useMemo(
    () => messagesInput.split("\n").map((value) => value.trim()).filter(Boolean),
    [messagesInput],
  );

  const handleRunTests = async () => {
    if (parsedMessages.length === 0) {
      setInputError("Add at least one test message.");
      document.getElementById("test-messages")?.focus();
      return;
    }
    setInputError("");
    setLastOutcome({ kind: "running", projectId });

    try {
      const result = await testRunner.mutateAsync({
        test_messages: parsedMessages,
        show_node_execution: showNodeExecution,
        execution_mode: executionMode,
      });

      if (isQueuedResponse(result)) {
        setLastOutcome({ kind: "queued", projectId, testRunId: result.test_run_id });
        toast.success(`${plural(result.total_tests, "test message")} queued`);
        return;
      }

      setLastOutcome({ kind: "finished", projectId, result });
      if (result.failed_tests > 0) {
        toast.error(`${result.failed_tests} of ${plural(result.total_tests, "test message")} failed`);
      } else {
        toast.success(`${plural(result.total_tests, "test message")} finished`);
      }
    } catch (error) {
      setLastOutcome({ kind: "error", projectId, message: errorText(error) });
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Section title="Run a test" description="Sends each message to the project and reports errors. It does not judge whether the answer is right.">
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="test-messages">Test messages</Label>
            <Textarea
              id="test-messages"
              value={messagesInput}
              onChange={(event) => {
                setMessagesInput(event.target.value);
                setInputError("");
              }}
              rows={8}
              aria-invalid={Boolean(inputError)}
              aria-describedby={inputError ? "test-messages-hint test-messages-error" : "test-messages-hint"}
            />
            <p id="test-messages-hint" className="text-xs text-muted-foreground">
              One message per line. {plural(parsedMessages.length, "message")} entered.
            </p>
            {inputError ? (
              <p id="test-messages-error" className="text-sm text-destructive">
                {inputError}
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="execution-mode">How to run</Label>
            <Select value={executionMode} onValueChange={(value) => setExecutionMode(value as typeof executionMode)}>
              <SelectTrigger id="execution-mode" aria-describedby="execution-mode-hint">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Automatic</SelectItem>
                <SelectItem value="sync">Run now and wait</SelectItem>
                <SelectItem value="async">Add to the queue</SelectItem>
              </SelectContent>
            </Select>
            <p id="execution-mode-hint" className="text-xs text-muted-foreground">
              Automatic runs short lists now and queues long ones.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Checkbox
              id="show-node-execution"
              checked={showNodeExecution}
              onCheckedChange={(checked) => setShowNodeExecution(checked === true)}
            />
            <Label htmlFor="show-node-execution" className="flex min-h-11 items-center font-normal lg:min-h-8">
              Include tool results
            </Label>
          </div>

          <Button onClick={handleRunTests} disabled={testRunner.isPending}>
            {testRunner.isPending ? "Running..." : "Run test"}
          </Button>
        </div>
      </Section>

      <Section title="Results">
        {!outcome ? (
          <AsyncState
            tone="empty"
            title="No results yet"
            description="Enter test messages and run them. The outcome of each message appears here."
          />
        ) : outcome.kind === "running" ? (
          <p role="status" className="text-sm text-muted-foreground">
            Running the test messages...
          </p>
        ) : outcome.kind === "error" ? (
          <AsyncState
            title="The test did not finish"
            description={
              <span className="break-words">Your messages are still in the form, so you can run them again. Reason: {outcome.message}</span>
            }
            actionLabel="Retry"
            onAction={handleRunTests}
          />
        ) : outcome.kind === "finished" ? (
          <TestResults result={outcome.result} />
        ) : queuedRun.data ? (
          <div className="space-y-3">
            {queuedRun.error ? (
              <p role="alert" className="text-sm text-destructive">
                Could not refresh this run. Showing the last known progress.
              </p>
            ) : null}
            <QueuedRun run={queuedRun.data} />
          </div>
        ) : queuedRun.error && !queuedRun.isFetching ? (
          <AsyncState
            title="Could not check the queued run"
            description={
              <span className="break-words">
                The messages were queued, but the server could not return their progress. The run may still finish. To see results directly,
                choose "Run now and wait" and run the test again. Reason: {errorText(queuedRun.error)}
              </span>
            }
            actionLabel="Check again"
            onAction={() => queuedRun.refetch()}
          />
        ) : (
          <p role="status" className="text-sm text-muted-foreground">
            Queued. Checking progress...
          </p>
        )}
      </Section>
    </div>
  );
}
