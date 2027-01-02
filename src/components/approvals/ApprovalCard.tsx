import { useId, useState } from "react";
import { formatDistanceToNowStrict } from "date-fns";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { WaitingApproval } from "@/lib/api";
import { fullTime, parseServerTime } from "@/lib/time";

/** "doctor_id" and "doctorId" both become "Doctor id". */
function toLabel(key: string) {
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim().toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : key;
}

function ArgumentValue({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span className="text-muted-foreground">Not set</span>;
  if (value === "") return <span className="text-muted-foreground">Empty text</span>;
  return <>{typeof value === "object" ? JSON.stringify(value, null, 2) : String(value)}</>;
}

function waitingFor(requestedAt: string) {
  const date = parseServerTime(requestedAt);
  return Number.isNaN(date.getTime()) ? "Waiting time not available" : `Waiting ${formatDistanceToNowStrict(date)}`;
}

interface ApprovalCardProps {
  item: WaitingApproval;
  /** Set while a decision is being sent. */
  sending?: "approve" | "reject";
  canOpenProject: boolean;
  onDecide: (approved: boolean, reason: string) => void;
}

export function ApprovalCard({ item, sending, canOpenProject, onDecide }: ApprovalCardProps) {
  const [reason, setReason] = useState("");
  const id = useId();
  const { approval } = item;
  const calls = approval.tool_calls ?? [];
  const who = item.requested_by || (item.from_link ? "Someone using a share link" : "Someone using the project chat");
  const agent = approval.agent && approval.agent !== "agent" ? `The agent ${approval.agent}` : "The assistant";
  const projectName = item.project_name || "Project name not available";

  return (
    <article aria-labelledby={`${id}-title`} className="rounded-lg border bg-card">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 pt-4">
        <h2 id={`${id}-title`} className="min-w-0 break-words text-base">
          {who}
        </h2>
        <p className="text-sm text-muted-foreground" title={fullTime(approval.requested_at)}>
          {waitingFor(approval.requested_at)}
        </p>
        <p className="w-full min-w-0 break-words text-sm text-muted-foreground">
          Project:{" "}
          {canOpenProject ? (
            <Link
              to={`/projects/${item.project_api_id}`}
              className="text-foreground underline underline-offset-4 hover:no-underline"
            >
              {projectName}
            </Link>
          ) : (
            <span className="text-foreground">{projectName}</span>
          )}
        </p>
      </header>

      <div className="px-4 py-3">
        <h3 className="text-sm font-medium">Their message</h3>
        <p className="mt-1 max-w-prose whitespace-pre-wrap break-words text-sm">
          {item.last_message || <span className="text-muted-foreground">Not available</span>}
        </p>
      </div>

      <div className="border-t px-4 py-3">
        <h3 className="text-sm font-medium">
          {agent} wants to run {calls.length > 1 ? `${calls.length} tools. One decision covers all of them.` : "this tool"}
        </h3>
        <ul className="divide-y">
          {calls.map((call) => {
            const args = Object.entries(call.args ?? {});
            return (
              <li key={call.id} className="py-3 last:pb-0">
                <p className="break-all font-mono text-sm font-semibold">{call.name}</p>
                {args.length === 0 ? (
                  <p className="mt-1 text-sm text-muted-foreground">No input values</p>
                ) : (
                  <dl className="mt-1 space-y-1 text-sm">
                    {args.map(([key, value]) => (
                      <div key={key} className="sm:grid sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-x-4">
                        <dt title={key} className="break-words text-muted-foreground">
                          {toLabel(key)}
                        </dt>
                        <dd className="min-w-0 whitespace-pre-wrap break-words font-medium">
                          <ArgumentValue value={value} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-3 border-t p-4">
        <div className="max-w-prose space-y-1.5">
          <Label htmlFor={`${id}-reason`}>Reason for rejecting (optional)</Label>
          <Textarea
            id={`${id}-reason`}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            disabled={!!sending}
            maxLength={500}
            rows={1}
            className="min-h-11 lg:min-h-9"
            aria-describedby={`${id}-hint`}
          />
          <p id={`${id}-hint`} className="text-xs text-muted-foreground">
            Used only when you reject. The assistant reads it and may repeat it in its answer.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={!!sending}
            aria-describedby={`${id}-title`}
            onClick={() => onDecide(true, reason)}
          >
            {sending === "approve" ? "Running" : "Approve and run"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!!sending}
            aria-describedby={`${id}-title`}
            onClick={() => onDecide(false, reason)}
          >
            {sending === "reject" ? "Rejecting" : "Reject"}
          </Button>
        </div>
      </div>
    </article>
  );
}
