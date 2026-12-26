import { useState } from "react";

import { Section } from "@/components/layout/Section";
import { AsyncState } from "@/components/state/AsyncState";
import { RunStatus, type StatusTone } from "@/components/state/RunStatus";
import { Button } from "@/components/ui/button";
import { useControlPlaneOverview } from "@/domain/intelligence";
import { useDashboardStats, useHealthStatus } from "@/domain/settings";
import { fullTime, timeAgo } from "@/lib/time";

import { formatMs, plural } from "./format";
import { QueryRegion } from "./QueryRegion";
import { ToolName } from "./ToolName";

const SHORT_LIST = 5;

const HEALTH: Record<string, { tone: StatusTone; text: string }> = {
  healthy: { tone: "success", text: "Backend healthy" },
  degraded: { tone: "warning", text: "Backend degraded" },
  unhealthy: { tone: "error", text: "Backend unhealthy" },
};

function HealthLine() {
  const { data, error, isFetching, refetch } = useHealthStatus(true);
  const stats = useDashboardStats();
  const waiting = stats.data ? stats.data.queued_test_runs + stats.data.running_test_runs : 0;

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
      {data && !error ? (
        <>
          <RunStatus tone={HEALTH[data.status]?.tone ?? "neutral"}>
            {HEALTH[data.status]?.text ?? `Backend status: ${data.status}`}
          </RunStatus>
          <span className="text-muted-foreground">Database: {data.mongodb}</span>
          {data.llm_status ? (
            <span className="min-w-0 break-words text-muted-foreground">Model provider: {data.llm_status}</span>
          ) : null}
        </>
      ) : error && !isFetching ? (
        <>
          <RunStatus tone="error">Backend health check failed</RunStatus>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Check again
          </Button>
        </>
      ) : (
        <span role="status" className="text-muted-foreground">
          Checking the backend...
        </span>
      )}
      {stats.data ? (
        <>
          {stats.data.total_executions > 0 ? (
            <span className="text-muted-foreground">
              {stats.data.failed_executions.toLocaleString()} of {plural(stats.data.total_executions, "tool run")} failed
            </span>
          ) : null}
          {waiting > 0 ? <span className="text-muted-foreground">{plural(waiting, "test run")} waiting or running</span> : null}
        </>
      ) : stats.error && !stats.isFetching ? (
        <span className="flex flex-wrap items-center gap-2 text-muted-foreground">
          Run totals did not load
          <Button size="sm" variant="outline" onClick={() => stats.refetch()}>
            Retry run totals
          </Button>
        </span>
      ) : null}
    </div>
  );
}

export function OverviewPanel({ onInspect }: { onInspect: (projectId: string) => void }) {
  const overview = useControlPlaneOverview();
  const [showAllTools, setShowAllTools] = useState(false);

  return (
    <div className="space-y-8">
      <HealthLine />

      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="Failing tools" description="Failed and timed out runs, counted by tool name across every project.">
          <QueryRegion
            query={overview}
            loading="Loading failing tools"
            errorTitle="Failing tools did not load"
            isEmpty={(data) => data.failed_nodes.length === 0}
            empty={
              <AsyncState tone="empty" title="No failed tool runs" description="A tool appears here after one of its runs fails or times out." />
            }
          >
            {({ failed_nodes }) => (
              <>
                <ul id="failing-tools" className="divide-y rounded-lg border bg-card">
                  {(showAllTools ? failed_nodes : failed_nodes.slice(0, SHORT_LIST)).map((tool) => (
                    <li key={tool.node_name} className="flex min-h-14 items-center justify-between gap-4 px-4 py-3">
                      <div className="min-w-0">
                        <ToolName name={tool.node_name} />
                        <p className="mt-0.5 text-xs text-muted-foreground" title={fullTime(tool.latest_failure_at)}>
                          Last failure: {timeAgo(tool.latest_failure_at)}
                        </p>
                      </div>
                      <RunStatus tone="error" className="shrink-0">
                        {tool.failures.toLocaleString()} failed
                      </RunStatus>
                    </li>
                  ))}
                </ul>
                {failed_nodes.length > SHORT_LIST ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mt-2"
                    aria-expanded={showAllTools}
                    aria-controls="failing-tools"
                    onClick={() => setShowAllTools((value) => !value)}
                  >
                    {showAllTools ? "Show fewer tools" : `Show all ${failed_nodes.length} tools`}
                  </Button>
                ) : null}
              </>
            )}
          </QueryRegion>
        </Section>

        <Section
          title="Weakest projects"
          description="Score out of 100: the success rate, minus points for failed and slow runs. Projects that have never run a tool are left out."
        >
          <QueryRegion
            query={overview}
            loading="Loading project scores"
            errorTitle="Project scores did not load"
            isEmpty={(data) => !data.project_health.some((project) => project.last_activity_at)}
            empty={
              <AsyncState
                tone="empty"
                title="No project has run a tool yet"
                description="Open a project and send it a message. Its score appears here after its first tool run."
              />
            }
          >
            {({ project_health }) => (
              <ul className="divide-y rounded-lg border bg-card">
                {project_health
                  .filter((project) => project.last_activity_at)
                  .slice(0, SHORT_LIST)
                  .map((project) => (
                    <li key={project.project_api_id} className="flex min-h-14 items-center justify-between gap-4 px-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium" title={project.project_name}>
                          {project.project_name}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Score {Math.round(project.health_score)}, {plural(project.failed_runs, "failed run")}, average{" "}
                          {formatMs(project.avg_latency_ms)}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Inspect ${project.project_name}`}
                        onClick={() => onInspect(project.project_api_id)}
                      >
                        Inspect
                      </Button>
                    </li>
                  ))}
              </ul>
            )}
          </QueryRegion>
        </Section>
      </div>

      {overview.data ? (
        <Section title="Across all projects">
          <dl className="divide-y rounded-lg border bg-card text-sm">
            {[
              {
                label: "Fallback rate",
                value: `${overview.data.conversation_quality.fallback_rate}%`,
                note: "How often the model picked no tool and a fallback tool ran instead. If this is high, make the tool descriptions clearer.",
              },
              {
                label: "Average tool run time",
                value: formatMs(overview.data.llm_average_latency_ms),
                note: "Time spent running tools. The model's own response time is not included.",
              },
              {
                label: "Estimated cost",
                value: `$${overview.data.llm_cost_estimate_usd.toFixed(4)}`,
                note: "A rough guess from the size of tool results. Check your provider for actual billing.",
              },
              {
                label: "Conversations with carried-over context",
                value: `${overview.data.conversation_quality.recovered_conversations.toLocaleString()} of ${overview.data.conversation_quality.total_conversations.toLocaleString()}`,
                note: "Conversations that were reset or kept context from an earlier one.",
              },
            ].map((row) => (
              <div key={row.label} className="grid gap-x-6 gap-y-1 px-4 py-3 sm:grid-cols-[14rem_7rem_1fr]">
                <dt className="font-medium">{row.label}</dt>
                <dd className="tabular-nums">{row.value}</dd>
                <dd className="text-muted-foreground">{row.note}</dd>
              </div>
            ))}
          </dl>
        </Section>
      ) : null}
    </div>
  );
}
