import { useState } from "react";

import { RunStatus } from "@/components/state/RunStatus";
import { Button } from "@/components/ui/button";
import type { LLMProvider } from "@/lib/api";
import { fullTime, timeAgo } from "@/lib/time";
import type { ConnectionTests } from "./useConnectionTests";

const LONG_ERROR = 240;

function ErrorDetail({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const isLong = text.length > LONG_ERROR;
  return (
    <div className="mt-1">
      <p className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">
        {isLong && !expanded ? `${text.slice(0, LONG_ERROR)}...` : text}
      </p>
      {isLong ? (
        <Button variant="link" size="sm" className="px-0" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show less" : "Show full error"}
        </Button>
      ) : null}
    </div>
  );
}

/** Last connection test for one model: passed, failed with the server's text, or never run. */
export function TestResult({ row, tests }: { row: LLMProvider; tests: ConnectionTests }) {
  if (tests.isTesting(row.provider_id)) return <RunStatus tone="neutral">Testing...</RunStatus>;

  const requestError = tests.requestError(row.provider_id);
  if (requestError) {
    return (
      <div>
        <RunStatus tone="error">Test could not run</RunStatus>
        <ErrorDetail text={requestError} />
      </div>
    );
  }

  if (!row.last_test_status) return <RunStatus tone="neutral">Not tested yet</RunStatus>;

  const passed = row.last_test_status === "ok";
  const latency = row.last_latency_ms != null ? ` in ${Math.round(row.last_latency_ms)} ms` : "";
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-2">
        <RunStatus tone={passed ? "success" : "error"}>{passed ? `Test passed${latency}` : "Test failed"}</RunStatus>
        {row.last_tested_at ? (
          <span className="text-xs text-muted-foreground" title={fullTime(row.last_tested_at)}>
            {timeAgo(row.last_tested_at)}
          </span>
        ) : null}
      </div>
      {passed ? null : <ErrorDetail text={row.last_test_error || "The server gave no error text. Run the test again."} />}
    </div>
  );
}
