import { APPROVALS_LIMIT, useApprovals } from "@/domain/approvals";

/** "Approvals" plus the number waiting. Shows no number until the API has sent one. */
export function ApprovalsNavLabel() {
  const count = useApprovals().data?.length ?? 0;
  return (
    <>
      <span>Approvals</span>
      {count > 0 ? (
        <span className="ml-auto text-xs font-semibold tabular-nums">
          {count >= APPROVALS_LIMIT ? `${APPROVALS_LIMIT}+` : count}
          <span className="sr-only"> waiting</span>
        </span>
      ) : null}
    </>
  );
}
