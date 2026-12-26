import { Section } from "@/components/layout/Section";
import { AsyncState } from "@/components/state/AsyncState";
import { useConversationRecovery, useGovernanceAudits, useToolAudits } from "@/domain/intelligence";
import { fullTime, timeAgo } from "@/lib/time";

import { QueryRegion } from "./QueryRegion";
import { ToolName } from "./ToolName";

export function DecisionsPanel({ projectId }: { projectId: string }) {
  const audits = useToolAudits(projectId, 15);

  return (
    <Section
      title="Tool decisions"
      description="Which tool was chosen for each recent message. The match score compares the message's words with the tool's; it is not the model's confidence."
    >
      <QueryRegion
        query={audits}
        loading="Loading tool decisions"
        errorTitle="Tool decisions did not load"
        isEmpty={(data) => data.length === 0}
        empty={
          <AsyncState
            tone="empty"
            title="No decisions yet"
            description="Send this project a message in chat or run a test. The choice made for each message is listed here."
          />
        }
      >
        {(data) => (
          <ul className="divide-y rounded-lg border bg-card">
            {data.map((audit) => (
              <li key={audit.audit_id} className="px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  {audit.node_name ? (
                    <ToolName name={audit.node_name} />
                  ) : (
                    <p className="text-sm font-medium">{audit.llm_action === "chat" ? "Replied without a tool" : audit.llm_action}</p>
                  )}
                  <p className="text-xs text-muted-foreground" title={fullTime(audit.created_at)}>
                    {timeAgo(audit.created_at)}
                  </p>
                </div>
                <p className="mt-1 line-clamp-3 break-words text-sm">{audit.user_message}</p>
                <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {audit.node_name ? <li>Keyword match {Math.round(audit.confidence_score * 100)}%</li> : null}
                  <li>{audit.fallback_used ? "Fallback used: the model picked no tool" : "No fallback"}</li>
                  {audit.recovery_used ? <li>Continued an earlier conversation</li> : null}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </QueryRegion>
    </Section>
  );
}

export function ConversationPanel({ projectId }: { projectId: string }) {
  const recovery = useConversationRecovery(projectId);

  return (
    <Section title="Conversation recovery" description="The most recent saved conversation for this project, and where it stopped.">
      <QueryRegion
        query={recovery}
        loading="Loading the last conversation"
        errorTitle="The last conversation did not load"
        isEmpty={(data) => !data.recovered}
        empty={
          <AsyncState tone="empty" title="No saved conversation" description="Send this project a message in chat, and that conversation appears here." />
        }
      >
        {(data) => (
          <dl className="divide-y rounded-lg border bg-card text-sm">
            <div className="grid gap-x-6 gap-y-1 px-4 py-3 sm:grid-cols-[12rem_1fr]">
              <dt className="font-medium">Last user message</dt>
              <dd className="min-w-0 whitespace-pre-wrap break-words">{data.latest_user_message || "Not available"}</dd>
            </div>
            <div className="grid gap-x-6 gap-y-1 px-4 py-3 sm:grid-cols-[12rem_1fr]">
              <dt className="font-medium">Last tool used</dt>
              <dd className="min-w-0">{data.latest_node ? <ToolName name={data.latest_node} /> : "No tool used"}</dd>
            </div>
            <div className="grid gap-x-6 gap-y-1 px-4 py-3 sm:grid-cols-[12rem_1fr]">
              <dt className="font-medium">Conversation ID</dt>
              <dd className="min-w-0 break-all font-mono">{data.conversation_id || "Not available"}</dd>
            </div>
          </dl>
        )}
      </QueryRegion>
    </Section>
  );
}

export function GovernancePanel() {
  const audits = useGovernanceAudits(20);

  return (
    <Section title="Governance log" description="The last 20 recorded events across all projects, and who caused them.">
      <QueryRegion
        query={audits}
        loading="Loading the governance log"
        errorTitle="The governance log did not load"
        isEmpty={(data) => data.length === 0}
        empty={
          <AsyncState tone="empty" title="Nothing recorded yet" description="Events such as restoring a tool version are recorded here." />
        }
      >
        {(data) => (
          <ul className="divide-y rounded-lg border bg-card">
            {data.map((audit) => (
              <li key={audit.audit_id} className="flex flex-col gap-x-6 gap-y-1 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="break-words font-mono text-sm font-medium">{audit.action}</p>
                  <p className="mt-0.5 break-all text-xs text-muted-foreground">
                    {audit.resource_type} {audit.resource_id || ""}
                  </p>
                </div>
                <div className="min-w-0 text-xs text-muted-foreground sm:text-right">
                  <p className="break-words">{audit.actor_email || "System"}</p>
                  <p className="mt-0.5" title={fullTime(audit.created_at)}>
                    {timeAgo(audit.created_at)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </QueryRegion>
    </Section>
  );
}
