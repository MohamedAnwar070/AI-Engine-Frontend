import { useEffect, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";

import { ChatInput } from "@/components/chat/ChatInput";
import { ChatMessage } from "@/components/chat/ChatMessage";
import { Button } from "@/components/ui/button";
import { useExecutionHistory, useProjectNodes } from "@/domain/nodes";
import type { ConversationMessage, PendingApproval } from "@/lib/api";
import { cn } from "@/lib/utils";

interface ChatConversationPanelProps {
  messages: ConversationMessage[];
  onSend: (message: string) => Promise<unknown> | void;
  isSending?: boolean;
  placeholder?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  disabled?: boolean;
  heightClassName?: string;
  /** Pass this to show each tool's input and runtime. Without it the input reads "Not available". */
  projectId?: string;
  /** Graph mode: tool call(s) waiting for an operator decision. */
  pendingApproval?: PendingApproval | null;
  onResolveApproval?: (decision: { approved: boolean; reason?: string }) => Promise<unknown>;
  isResolvingApproval?: boolean;
}

const reasonOf = (error: unknown) => (error instanceof Error && error.message ? error.message : "Try again.");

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

function ApprovalCard({
  approval,
  isResolving,
  onDecide,
}: {
  approval: PendingApproval;
  isResolving?: boolean;
  onDecide: (approved: boolean) => void;
}) {
  const [choice, setChoice] = useState<"approve" | "reject" | null>(null);
  const calls = approval.tool_calls ?? [];
  const decide = (approved: boolean) => {
    setChoice(approved ? "approve" : "reject");
    onDecide(approved);
  };

  return (
    <div
      role="alert"
      className="mx-3 mb-3 flex max-h-[60%] min-h-0 shrink-0 flex-col rounded-md border border-warning bg-warning-surface sm:mx-4"
    >
      <div className="shrink-0 px-4 pt-3">
        <p className="flex items-center gap-2 font-semibold text-warning">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {calls.length > 1 ? `Approve these ${calls.length} tools?` : "Approve this tool?"}
        </p>
        <p className="mt-0.5 text-sm">
          {approval.agent && approval.agent !== "agent" ? `The agent ${approval.agent}` : "The assistant"} wants to run{" "}
          {calls.length > 1 ? "them with these values. One decision covers all of them." : "it with these values."}
        </p>
      </div>
      <ul tabIndex={0} aria-label="Tools waiting for approval" className="min-h-0 divide-y overflow-y-auto px-4 py-1">
        {calls.map((call) => {
          const args = Object.entries(call.args ?? {});
          return (
            <li key={call.id} className="py-2">
              <p className="break-all font-mono text-sm font-semibold">{call.name}</p>
              {args.length === 0 ? (
                <p className="mt-1 text-sm">No input values</p>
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
      <div className="flex shrink-0 flex-wrap gap-2 px-4 pb-3 pt-2">
        <Button type="button" disabled={isResolving} onClick={() => decide(true)}>
          {isResolving && choice === "approve" ? "Running" : "Approve and run"}
        </Button>
        <Button type="button" variant="outline" disabled={isResolving} onClick={() => decide(false)}>
          {isResolving && choice === "reject" ? "Rejecting" : "Reject"}
        </Button>
      </div>
    </div>
  );
}

export function ChatConversationPanel({
  messages,
  onSend,
  isSending,
  placeholder = "Ask something your project should handle",
  emptyTitle = "No messages yet",
  emptyDescription = "Send a message to see how the project replies and which tools it runs.",
  disabled,
  heightClassName = "h-[70dvh] min-h-[18rem]",
  projectId,
  pendingApproval,
  onResolveApproval,
  isResolvingApproval,
}: ChatConversationPanelProps) {
  const logRef = useRef<HTMLDivElement>(null);
  const [sent, setSent] = useState<{ text: string; at: string } | null>(null);

  const hasToolRun = messages.some((message) => message.execution_metadata);
  const historyQuery = useExecutionHistory(projectId, 50, { enabled: hasToolRun });
  const nodesQuery = useProjectNodes(projectId);
  const inputNote = historyQuery.isFetching ? "Loading" : historyQuery.isError ? "Could not load the input" : "Not available";

  // The first message of a conversation is not in the history until the reply arrives.
  const last = messages[messages.length - 1];
  const unsaved = isSending && sent && !(last?.role === "user" && last.content === sent.text) ? sent : null;

  const send = async (message: string) => {
    setSent({ text: message, at: new Date().toISOString() });
    try {
      await onSend(message);
    } catch (error) {
      toast.error(`No reply received. ${reasonOf(error)}`);
      throw error;
    } finally {
      setSent(null);
    }
  };

  const resolve = async (approved: boolean) => {
    try {
      await onResolveApproval?.({ approved });
      // The buttons are gone now, so keep keyboard focus in the conversation.
      logRef.current?.focus();
    } catch (error) {
      toast.error(`Could not finish the ${approved ? "approval" : "rejection"}. ${reasonOf(error)}`);
    }
  };

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, isSending, pendingApproval]);

  return (
    <section
      aria-label="Chat"
      className={cn("flex max-h-[calc(100dvh-4.5rem)] min-w-0 flex-col rounded-lg border bg-card", heightClassName)}
    >
      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        aria-label="Conversation"
        tabIndex={0}
        className="min-h-0 flex-1 space-y-5 overflow-y-auto rounded-t-lg p-3 focus-visible:-outline-offset-2 sm:p-4"
      >
        {messages.length === 0 && !unsaved ? (
          <div>
            <p className="font-medium">{emptyTitle}</p>
            <p className="mt-1 max-w-prose text-sm text-muted-foreground">{emptyDescription}</p>
          </div>
        ) : null}
        {messages.map((message, index) => (
          <ChatMessage
            key={`${message.timestamp}-${index}`}
            {...message}
            toolInput={
              historyQuery.data?.find((run) => run.execution_id === message.execution_metadata?.execution_id)?.input_data
            }
            toolInputNote={inputNote}
            toolRuntime={
              message.node_executed
                ? nodesQuery.data?.find((node) => node.name === message.node_executed)?.runtime
                : undefined
            }
          />
        ))}
        {unsaved ? <ChatMessage role="user" content={unsaved.text} timestamp={unsaved.at} /> : null}
      </div>

      <p role="status" className="shrink-0 px-3 text-sm text-muted-foreground sm:px-4">
        {isSending ? <span className="block pb-3">Waiting for a reply</span> : null}
      </p>

      {pendingApproval ? (
        <ApprovalCard approval={pendingApproval} isResolving={isResolvingApproval} onDecide={resolve} />
      ) : null}

      {disabled ? (
        <p className="shrink-0 border-t p-4 text-sm text-muted-foreground">Choose a project to start chatting.</p>
      ) : (
        <ChatInput
          onSend={send}
          isLoading={isSending}
          blockedReason={pendingApproval ? "Approve or reject the tool above to continue." : undefined}
          placeholder={placeholder}
        />
      )}
    </section>
  );
}
