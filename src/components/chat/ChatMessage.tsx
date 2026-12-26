import { RuntimeTag } from "@/components/nodes/RuntimeTag";
import { RunStatus, type StatusTone } from "@/components/state/RunStatus";
import type { ExecutionMetadata, NodeRuntime } from "@/lib/api";
import { fullTime, timeAgo } from "@/lib/time";
import { cn } from "@/lib/utils";

interface ChatMessageProps {
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: string;
  node_executed?: string | null;
  node_result?: unknown;
  execution_metadata?: ExecutionMetadata | null;
  /** What the tool was called with. The chat reply does not include it, so it comes from run history. */
  toolInput?: Record<string, unknown>;
  /** Shown when toolInput is missing. */
  toolInputNote?: string;
  toolRuntime?: NodeRuntime;
}

const RUN_STATUS: Record<ExecutionMetadata["status"], { tone: StatusTone; label: string }> = {
  success: { tone: "success", label: "Ran" },
  cached: { tone: "neutral", label: "Used a cached result" },
  error: { tone: "error", label: "Failed" },
  timeout: { tone: "error", label: "Timed out" },
};

const formatDuration = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);

function Data({ label, value, missing }: { label: string; value: unknown; missing: string }) {
  return (
    <div>
      <p className="mb-1 text-xs text-muted-foreground">{label}</p>
      {value === undefined || value === null ? (
        <p className="text-sm">{missing}</p>
      ) : (
        <pre
          tabIndex={0}
          role="region"
          aria-label={label}
          className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted p-2 font-mono text-xs"
        >
          {typeof value === "string" ? value : JSON.stringify(value, null, 2)}
        </pre>
      )}
    </div>
  );
}

function ToolRun({
  name,
  result,
  metadata,
  input,
  inputNote = "Not available",
  runtime,
}: {
  name?: string | null;
  result: unknown;
  metadata?: ExecutionMetadata | null;
  input?: Record<string, unknown>;
  inputNote?: string;
  runtime?: NodeRuntime;
}) {
  const status = metadata ? RUN_STATUS[metadata.status] : undefined;
  return (
    <div className="mt-3 rounded-md border">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
        <span className="min-w-0 break-all font-mono text-sm font-medium">{name || "Unnamed tool"}</span>
        {runtime ? <RuntimeTag runtime={runtime} /> : null}
        <RunStatus tone={status?.tone ?? "neutral"}>{status?.label ?? "Status not available"}</RunStatus>
        <span className="text-sm text-muted-foreground">
          {metadata ? formatDuration(metadata.duration_ms) : "Duration not available"}
          {metadata && metadata.attempts > 1 ? `, ${metadata.attempts} attempts` : ""}
        </span>
      </div>
      <details className="border-t">
        <summary className="px-3 py-3 text-sm lg:py-1.5">Input and result</summary>
        <div className="space-y-3 px-3 pb-3">
          <Data label="Input" value={input} missing={inputNote} />
          <Data label="Result" value={result} missing="No result returned" />
        </div>
      </details>
    </div>
  );
}

export function ChatMessage({
  role,
  content,
  timestamp,
  node_executed,
  node_result,
  execution_metadata,
  toolInput,
  toolInputNote,
  toolRuntime,
}: ChatMessageProps) {
  if (role === "system") {
    return (
      <details className="rounded-md border border-dashed">
        <summary className="px-3 py-3 text-sm text-muted-foreground lg:py-1.5">System message</summary>
        <p className="whitespace-pre-wrap break-words px-3 pb-3 text-sm text-muted-foreground">{content}</p>
      </details>
    );
  }

  const isUser = role === "user";

  return (
    <div className={cn("min-w-0", isUser && "ml-6 rounded-md bg-muted p-3 sm:ml-16")}>
      <p className="mb-1 flex flex-wrap items-baseline gap-x-2 text-sm">
        <span className="font-semibold">{isUser ? "You" : "Assistant"}</span>
        <time dateTime={timestamp} title={fullTime(timestamp)} className="text-xs text-muted-foreground">
          {timeAgo(timestamp)}
        </time>
      </p>
      <p className="max-w-prose whitespace-pre-wrap break-words text-sm leading-relaxed">
        {content || <span className="text-muted-foreground">The reply had no text.</span>}
      </p>
      {node_executed || execution_metadata ? (
        <ToolRun
          name={node_executed}
          result={node_result}
          metadata={execution_metadata}
          input={toolInput}
          inputNote={toolInputNote}
          runtime={toolRuntime}
        />
      ) : null}
    </div>
  );
}
