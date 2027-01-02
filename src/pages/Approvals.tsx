import { useRef, useState } from "react";

import { ApprovalCard } from "@/components/approvals/ApprovalCard";
import { PageContainer } from "@/components/layout/PageContainer";
import { AsyncState } from "@/components/state/AsyncState";
import { PageSkeleton } from "@/components/state/PageSkeleton";
import { Button } from "@/components/ui/button";
import { APPROVALS_LIMIT, useApprovalDecisions, useApprovals } from "@/domain/approvals";
import type { WaitingApproval } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { parseServerTime } from "@/lib/time";

const requestedAt = (item: WaitingApproval) => parseServerTime(item.approval.requested_at).getTime();

const descriptionOf = (count: number) => {
  if (count === 0) return "Actions the assistant may not run until a person approves them.";
  if (count >= APPROVALS_LIMIT) return `The ${APPROVALS_LIMIT} oldest actions waiting for a decision. More appear as you decide.`;
  return count === 1 ? "1 action is waiting for a decision." : `${count} actions are waiting for a decision, oldest first.`;
};

export default function Approvals() {
  const { hasPermissions } = useAuth();
  const query = useApprovals();
  const { running, decide } = useApprovalDecisions();
  const [result, setResult] = useState<{ failed: boolean; text: string } | null>(null);
  const resultRef = useRef<HTMLParagraphElement>(null);

  if (query.isLoading) return <PageSkeleton title="Approvals" description="Loading approvals" rows={3} />;

  // An action being decided can already be gone from the API's list. Keep its card in place.
  const listed = query.data ?? [];
  const listedIds = new Set(listed.map((item) => item.approval.approval_id));
  const items = [
    ...listed,
    ...Object.values(running)
      .map((entry) => entry.item)
      .filter((item) => !listedIds.has(item.approval.approval_id)),
  ].sort((a, b) => requestedAt(a) - requestedAt(b));

  const handleDecision = async (item: WaitingApproval, approved: boolean, reason: string) => {
    setResult(null);
    try {
      const response = await decide(item, approved, reason);
      const done = approved ? "Approved." : "Rejected.";
      setResult({
        failed: false,
        text:
          response.status === "awaiting_approval"
            ? `${done} The assistant now asks for another action, listed below.`
            : `${done} The assistant has answered.`,
      });
    } catch (error) {
      const reasonText = error instanceof Error && error.message ? error.message : "Try again.";
      setResult({ failed: true, text: `Could not finish the ${approved ? "approval" : "rejection"}. ${reasonText}` });
    }
    // The button that had focus is gone. Leave focus alone if the person has moved on, for example to another card.
    if (!document.activeElement || document.activeElement === document.body) resultRef.current?.focus();
  };

  return (
    <PageContainer title="Approvals" description={query.data ? descriptionOf(listed.length) : undefined}>
      <p
        ref={resultRef}
        role="status"
        tabIndex={-1}
        className={
          result
            ? `mb-4 break-words rounded-md border px-4 py-3 text-sm ${
                result.failed ? "border-destructive bg-destructive-surface text-destructive" : "bg-card"
              }`
            : "sr-only"
        }
      >
        {result?.text}
      </p>

      {query.isError && query.data ? (
        <p role="alert" className="mb-4 text-sm">
          Could not check for new approvals, so this list may be out of date. {query.error.message}{" "}
          <Button variant="link" className="px-1" onClick={() => query.refetch()}>
            Retry
          </Button>
        </p>
      ) : null}

      {!query.data ? (
        <AsyncState
          title="Could not load the approvals"
          description={query.error?.message || "Check that the backend is running."}
          actionLabel="Retry"
          onAction={() => query.refetch()}
        />
      ) : items.length === 0 ? (
        <AsyncState
          tone="empty"
          title="Nothing is waiting for approval"
          description="When a tool is set to ask for approval, the assistant stops before running it and the request appears here. You can turn this on for a tool in a project that uses Graph mode. This page checks for new requests every 10 seconds."
        />
      ) : (
        <ul className="space-y-4">
          {items.map((item) => {
            const current = running[item.approval.approval_id];
            return (
              <li key={item.approval.approval_id}>
                <ApprovalCard
                  item={item}
                  sending={current ? (current.approved ? "approve" : "reject") : undefined}
                  canOpenProject={hasPermissions(["projects:read"])}
                  onDecide={(approved, reason) => void handleDecision(item, approved, reason)}
                />
              </li>
            );
          })}
        </ul>
      )}
    </PageContainer>
  );
}
