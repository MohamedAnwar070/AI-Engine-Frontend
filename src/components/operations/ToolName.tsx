import { RuntimeTag } from "@/components/nodes/RuntimeTag";
import type { NodeRuntime } from "@/lib/api";

/** Pass `runtime` only when it is known; a tool that no longer exists has none. */
export function ToolName({ name, runtime }: { name: string; runtime?: NodeRuntime }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="min-w-0 truncate font-mono text-sm font-medium" title={name}>
        {name}
      </span>
      {runtime ? <RuntimeTag runtime={runtime} /> : null}
    </span>
  );
}
