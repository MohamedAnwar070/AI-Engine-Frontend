import { Link } from "react-router-dom";

import { AsyncState } from "@/components/state/AsyncState";
import { TestRunMonitor } from "@/components/testing/TestRunMonitor";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useProjects } from "@/domain/projects";

import { ChecksPanel } from "./ChecksPanel";
import { ConversationPanel, DecisionsPanel } from "./LogPanels";
import { PresetsPanel } from "./PresetsPanel";
import { QueryRegion } from "./QueryRegion";
import { RunsPanel } from "./RunsPanel";
import { VersionsPanel } from "./VersionsPanel";

interface ProjectPanelProps {
  projectId: string;
  onProjectChange: (projectId: string) => void;
}

export function ProjectPanel({ projectId, onProjectChange }: ProjectPanelProps) {
  const projects = useProjects();

  return (
    <QueryRegion
      query={projects}
      loading="Loading projects"
      errorTitle="Projects did not load"
      isEmpty={(data) => data.length === 0}
      empty={
        <AsyncState
          tone="empty"
          title="No projects yet"
          description="Create a project first. Its runs, tests and checks are then available here."
          action={
            <Button asChild variant="outline">
              <Link to="/projects/new">Create project</Link>
            </Button>
          }
        />
      }
    >
      {(data) => (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="w-full min-w-0 space-y-2 sm:max-w-sm">
              <Label htmlFor="operations-project">Project shown in the tabs below</Label>
              <Select value={projectId} onValueChange={onProjectChange}>
                <SelectTrigger id="operations-project">
                  <SelectValue placeholder="Choose a project" />
                </SelectTrigger>
                <SelectContent>
                  {data.map((project) => (
                    <SelectItem key={project.project_api_id} value={project.project_api_id}>
                      {project.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {projectId ? (
              <Button asChild variant="outline" className="self-start sm:self-auto">
                <Link to={`/projects/${projectId}`}>Open project</Link>
              </Button>
            ) : null}
          </div>

          {projectId ? (
            <Tabs defaultValue="runs">
              <TabsList aria-label="Project details">
                <TabsTrigger value="runs">Runs</TabsTrigger>
                <TabsTrigger value="tests">Tests</TabsTrigger>
                <TabsTrigger value="decisions">Tool decisions</TabsTrigger>
                <TabsTrigger value="checks">Checks and graph</TabsTrigger>
                <TabsTrigger value="versions">Versions</TabsTrigger>
                <TabsTrigger value="conversation">Conversation</TabsTrigger>
                <TabsTrigger value="presets">Presets</TabsTrigger>
              </TabsList>
              <TabsContent value="runs">
                <RunsPanel projectId={projectId} />
              </TabsContent>
              {/* Tests and presets stay mounted so a running test or a half-written preset survives a tab change. */}
              <TabsContent value="tests" forceMount className="data-[state=inactive]:hidden">
                <TestRunMonitor projectId={projectId} />
              </TabsContent>
              <TabsContent value="decisions">
                <DecisionsPanel projectId={projectId} />
              </TabsContent>
              <TabsContent value="checks">
                <ChecksPanel projectId={projectId} />
              </TabsContent>
              <TabsContent value="versions">
                <VersionsPanel key={projectId} projectId={projectId} />
              </TabsContent>
              <TabsContent value="conversation">
                <ConversationPanel projectId={projectId} />
              </TabsContent>
              <TabsContent value="presets" forceMount className="data-[state=inactive]:hidden">
                <PresetsPanel projectId={projectId} />
              </TabsContent>
            </Tabs>
          ) : (
            <AsyncState
              tone="empty"
              title="No project chosen"
              description="Choose a project above to see its runs, tests, tool decisions, checks, versions, last conversation and presets."
            />
          )}
        </div>
      )}
    </QueryRegion>
  );
}
