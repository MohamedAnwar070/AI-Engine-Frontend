import { Link } from "react-router-dom";

import { Section } from "@/components/layout/Section";
import { AsyncState } from "@/components/state/AsyncState";
import { RunStatus } from "@/components/state/RunStatus";
import { Button } from "@/components/ui/button";
import { useProjectGraph, useProjectSimulation } from "@/domain/intelligence";
import { useProjectNodes } from "@/domain/nodes";
import type { SimulationIssue } from "@/lib/api";

import { plural } from "./format";
import { GraphCanvas } from "./GraphCanvas";
import { QueryRegion } from "./QueryRegion";
import { ToolName } from "./ToolName";

const ISSUE_TEXT: Record<string, string> = {
  no_nodes: "This project has no tools.",
  missing_root: "No root tool is set, so there is no fallback when the model picks no tool.",
  multiple_roots: "More than one tool is marked as the root tool. Keep only one.",
  root_has_dependencies: "The root tool should not depend on other tools.",
  missing_tool_code: "This tool has no code to run.",
  cycle_detected: "This tool's dependencies loop back to itself.",
};

const LEVEL_TEXT: Record<SimulationIssue["level"], string> = { error: "Problem", warning: "Warning", info: "Note" };

export function ChecksPanel({ projectId }: { projectId: string }) {
  const graph = useProjectGraph(projectId);
  const simulation = useProjectSimulation(projectId);
  const tools = useProjectNodes(projectId);
  const toolsById = new Map((tools.data || []).map((tool) => [tool.node_id, tool]));

  // The server check looks for tool_code on every tool, but HTTP tools never have any.
  const isFalseAlarm = (issue: SimulationIssue) =>
    issue.code === "missing_tool_code" && !!issue.node_id && toolsById.get(issue.node_id)?.runtime === "http";

  return (
    <div className="space-y-8">
      <Section title="Setup checks" description="Looks at how the tools are configured. It does not run them.">
        <QueryRegion query={simulation} loading="Checking the project" errorTitle="The checks did not run">
          {({ issues }) => {
            const real = issues.filter((issue) => !isFalseAlarm(issue));
            const falseAlarms = issues.filter(isFalseAlarm);
            const errors = real.filter((issue) => issue.level === "error").length;
            return (
              <div className="space-y-3">
                {errors > 0 ? (
                  <RunStatus tone="warning">{plural(errors, "problem")} to fix</RunStatus>
                ) : real.length > 0 ? (
                  <RunStatus tone="warning">No problems, {plural(real.length, "warning or note", "warnings or notes")}</RunStatus>
                ) : (
                  <RunStatus tone="success">Checks finished, no problems found</RunStatus>
                )}
                {real.length > 0 ? (
                  <ul className="divide-y rounded-lg border bg-card">
                    {real.map((issue, index) => {
                      const tool = issue.node_id ? toolsById.get(issue.node_id) : undefined;
                      return (
                        <li key={`${issue.code}-${issue.node_id ?? ""}-${index}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                          <div className="min-w-0 flex-1 basis-56">
                            {tool ? <ToolName name={tool.name} runtime={tool.runtime ?? "javascript"} /> : null}
                            <p className="break-words text-sm">
                              <span className="font-medium">{LEVEL_TEXT[issue.level] ?? issue.level}:</span>{" "}
                              {ISSUE_TEXT[issue.code] ?? issue.message}
                            </p>
                            {issue.code === "missing_tool_code" && !tool ? (
                              <p className="text-sm text-muted-foreground">If this is an HTTP tool, ignore it: HTTP tools have no code.</p>
                            ) : null}
                          </div>
                          {tool ? (
                            <Button asChild size="sm" variant="outline">
                              <Link to={`/projects/${projectId}/nodes/${tool.node_id}/edit`} aria-label={`Edit tool ${tool.name}`}>
                                Edit tool
                              </Link>
                            </Button>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
                {falseAlarms.length > 0 ? (
                  <p className="max-w-prose break-words text-sm text-muted-foreground">
                    The server also reported missing code for{" "}
                    {falseAlarms.map((issue, index) => (
                      <span key={issue.node_id}>
                        {index > 0 ? ", " : ""}
                        <span className="font-mono">{toolsById.get(issue.node_id!)?.name}</span>
                      </span>
                    ))}
                    . You can ignore this: HTTP tools call a URL and have no code.
                  </p>
                ) : null}
              </div>
            );
          }}
        </QueryRegion>
      </Section>

      <Section title="Dependency graph" description="How this project's tools are connected, by setup and by what has run.">
        <QueryRegion
          query={graph}
          loading="Loading the graph"
          errorTitle="The graph did not load"
          isEmpty={(data) => data.nodes.length === 0}
          empty={
            <AsyncState
              tone="empty"
              title="No tools to show"
              description="Add a tool to this project and it appears in the graph."
              action={
                <Button asChild variant="outline">
                  <Link to={`/projects/${projectId}/nodes/new`}>Add a tool</Link>
                </Button>
              }
            />
          }
        >
          {(data) => <GraphCanvas graph={data} />}
        </QueryRegion>
      </Section>
    </div>
  );
}
