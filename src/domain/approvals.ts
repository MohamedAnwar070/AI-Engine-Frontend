import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { api, type WaitingApproval } from "@/lib/api";
import { queryKeys } from "@/domain/queryKeys";

const approvalsKey = ["approvals"] as const;

/** The API returns at most this many, so a full list means "this many or more". */
export const APPROVALS_LIMIT = 100;

/** Shared by the page and the navigation. Polling pauses while the tab is hidden. */
export function useApprovals() {
  return useQuery({
    queryKey: approvalsKey,
    queryFn: () => api.getApprovals(),
    refetchInterval: 10_000,
    refetchOnWindowFocus: "always",
  });
}

export interface RunningDecision {
  item: WaitingApproval;
  approved: boolean;
}

/**
 * Decisions run at page level. The API drops an action from the list as soon as
 * it is decided, while the tool may still be running, so the card is kept until then.
 */
export function useApprovalDecisions() {
  const queryClient = useQueryClient();
  const [running, setRunning] = useState<Record<string, RunningDecision>>({});

  const decide = async (item: WaitingApproval, approved: boolean, reason: string) => {
    const { approval_id } = item.approval;
    setRunning((current) => ({ ...current, [approval_id]: { item, approved } }));
    try {
      const response = await api.resumeAgentRun(item.conversation_id, {
        approved,
        approval_id,
        reason: approved ? undefined : reason.trim(),
      });
      await queryClient.cancelQueries({ queryKey: approvalsKey });
      queryClient.setQueryData<WaitingApproval[]>(approvalsKey, (list) =>
        list?.filter((entry) => entry.approval.approval_id !== approval_id),
      );
      return response;
    } finally {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: approvalsKey }),
        queryClient.invalidateQueries({ queryKey: queryKeys.conversation(item.conversation_id) }),
      ]);
      setRunning(({ [approval_id]: _done, ...rest }) => rest);
    }
  };

  return { running, decide };
}
