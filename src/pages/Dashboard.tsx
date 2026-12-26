import { Link } from "react-router-dom";

import { PageContainer } from "@/components/layout/PageContainer";
import { Section } from "@/components/layout/Section";
import { AsyncState } from "@/components/state/AsyncState";
import { PageSkeleton } from "@/components/state/PageSkeleton";
import { RunStatus } from "@/components/state/RunStatus";
import { Button } from "@/components/ui/button";
import { useProjects } from "@/domain/projects";
import { useDashboardStats } from "@/domain/settings";
import type { StatsResponse } from "@/lib/api";
import { timeAgo } from "@/lib/time";

const RECENT_LIMIT = 6;

function RunSummary({ stats }: { stats: StatsResponse }) {
  const waiting = stats.queued_test_runs + stats.running_test_runs;
  if (stats.total_executions === 0) {
    return <p className="text-sm text-muted-foreground">No tool has run yet. Open a project and send it a message.</p>;
  }
  const failed = stats.failed_executions;
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card p-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6">
      {failed > 0 ? (
        <RunStatus tone="error">
          {failed.toLocaleString()} of {stats.total_executions.toLocaleString()} tool runs failed
        </RunStatus>
      ) : (
        <RunStatus tone="success">All {stats.total_executions.toLocaleString()} tool runs succeeded</RunStatus>
      )}
      <p className="text-sm text-muted-foreground">Average run {Math.round(stats.average_latency_ms)} ms</p>
      {waiting > 0 ? <p className="text-sm text-muted-foreground">{waiting} test runs waiting</p> : null}
      {failed > 0 ? (
        <Button asChild variant="outline" className="sm:ml-auto">
          <Link to="/operations">See what failed</Link>
        </Button>
      ) : null}
    </div>
  );
}

export default function Dashboard() {
  const statsQuery = useDashboardStats();
  const projectsQuery = useProjects();

  if (projectsQuery.isLoading) {
    return <PageSkeleton title="Home" description="Loading your projects" />;
  }

  const recent = [...(projectsQuery.data || [])]
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, RECENT_LIMIT);

  return (
    <PageContainer
      title="Home"
      actions={
        <Button asChild>
          <Link to="/projects/new">New project</Link>
        </Button>
      }
    >
      <div className="space-y-8">
        <Section title="Tool runs">
          {statsQuery.data ? (
            <RunSummary stats={statsQuery.data} />
          ) : statsQuery.error ? (
            <AsyncState
              title="Run totals did not load"
              description={statsQuery.error.message}
              actionLabel="Retry"
              onAction={() => statsQuery.refetch()}
            />
          ) : (
            <p role="status" className="text-sm text-muted-foreground">
              Loading run totals...
            </p>
          )}
        </Section>

        <Section
          title="Recently changed projects"
          actions={
            recent.length > 0 ? (
              <Button asChild variant="ghost" size="sm">
                <Link to="/projects">All projects</Link>
              </Button>
            ) : null
          }
        >
          {projectsQuery.error ? (
            <AsyncState
              title="Projects did not load"
              description={projectsQuery.error.message}
              actionLabel="Retry"
              onAction={() => projectsQuery.refetch()}
            />
          ) : recent.length === 0 ? (
            <AsyncState
              tone="empty"
              title="No projects yet"
              description="A project is one assistant: its instructions, its model, and the tools it may call."
              action={
                <Button asChild variant="outline">
                  <Link to="/projects/new">Create your first project</Link>
                </Button>
              }
            />
          ) : (
            <ul className="divide-y rounded-lg border bg-card">
              {recent.map((project) => (
                <li key={project.project_api_id}>
                  <Link
                    to={`/projects/${project.project_api_id}`}
                    className="flex min-h-14 flex-col justify-center gap-x-4 px-4 py-3 transition-colors hover:bg-accent sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium" title={project.name}>
                        {project.name}
                      </span>
                      <span className="block truncate text-sm text-muted-foreground">{project.description}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      Changed {timeAgo(project.updated_at)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </PageContainer>
  );
}
