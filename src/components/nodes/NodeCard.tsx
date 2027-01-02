import { Pencil } from "lucide-react";
import { Link } from "react-router-dom";

import { RuntimeTag } from "@/components/nodes/RuntimeTag";
import { RunStatus } from "@/components/state/RunStatus";
import { Button } from "@/components/ui/button";
import type { Node } from "@/lib/api";

interface NodeCardProps {
  node: Node;
  editTo: string;
  onDelete: () => void;
}

/** One tool as a list row. Render inside a `ul`. */
export function NodeCard({ node, editTo, onDelete }: NodeCardProps) {
  const inputs = Object.entries(node.node_schema?.inputs ?? {});
  const optional = node.node_schema?.optional ?? [];

  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="min-w-0 break-all font-mono text-sm font-medium">{node.name}</h3>
          <RuntimeTag runtime={node.runtime} />
          {node.is_root ? <span className="text-xs font-medium">Starts first</span> : null}
          {node.requires_approval ? (
            <RunStatus tone="warning" className="text-xs">
              Needs approval
            </RunStatus>
          ) : null}
        </div>
        <p className="max-w-3xl break-words text-sm text-muted-foreground">{node.description}</p>
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {inputs.length > 0 ? (
            <>
              <span>Inputs:</span>
              {inputs.map(([name, type]) => (
                <span key={name} className="break-all font-mono">
                  <span className="text-foreground">{name}</span> {type}
                  {optional.includes(name) ? " (optional)" : ""}
                </span>
              ))}
            </>
          ) : (
            "No inputs"
          )}
        </p>
      </div>
      <div className="flex shrink-0 gap-2 self-start">
        <Button asChild variant="outline" size="sm">
          <Link to={editTo} aria-label={`Edit tool ${node.name}`}>
            <Pencil aria-hidden="true" />
            Edit
          </Link>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-destructive"
          aria-label={`Delete tool ${node.name}`}
          onClick={onDelete}
        >
          Delete
        </Button>
      </div>
    </li>
  );
}
