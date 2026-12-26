import type { NodeRuntime } from "@/lib/api";

const LABELS: Record<NodeRuntime, string> = { javascript: "JavaScript", python: "Python", http: "HTTP" };

/** The product's recurring mark: where a tool runs, set in mono next to its name. */
export function RuntimeTag({ runtime = "javascript" }: { runtime?: NodeRuntime }) {
  return (
    <span className="inline-flex shrink-0 rounded-sm border px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
      {LABELS[runtime]}
    </span>
  );
}
