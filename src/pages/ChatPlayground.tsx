import { Link, useNavigate, useParams } from "react-router-dom";

import { ChatConversationPanel } from "@/components/chat/ChatConversationPanel";
import { PageContainer } from "@/components/layout/PageContainer";
import { Section } from "@/components/layout/Section";
import { RuntimeTag } from "@/components/nodes/RuntimeTag";
import { AsyncState } from "@/components/state/AsyncState";
import { PageSkeleton } from "@/components/state/PageSkeleton";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useChatSession } from "@/domain/chat";
import { useProjectNodes } from "@/domain/nodes";
import { useProject, useProjects } from "@/domain/projects";
import type { Project } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function ChatPlayground() {
  const { id } = useParams();
  const projectQuery = useProject(id);
  const project = projectQuery.data;

  if (projectQuery.isLoading) {
    return <PageSkeleton title="Chat" description="Loading project" rows={2} />;
  }

  if (!project) {
    return (
      <PageContainer title="Chat" back={{ to: "/projects", label: "Projects" }}>
        <AsyncState
          title="Could not load this project"
          description={projectQuery.error?.message || "It may have been deleted. Go back to Projects and choose another."}
          actionLabel="Retry"
          onAction={() => projectQuery.refetch()}
        />
      </PageContainer>
    );
  }

  // The key gives each project its own chat state, so a late reply cannot land in another project.
  return <ProjectChat key={project.project_api_id} project={project} />;
}

function ProjectChat({ project }: { project: Project }) {
  const projectId = project.project_api_id;
  const navigate = useNavigate();
  const projectsQuery = useProjects();
  const chatSession = useChatSession(projectId);

  const listed = projectsQuery.data ?? [];
  const projects = listed.some((item) => item.project_api_id === projectId) ? listed : [project, ...listed];

  return (
    <PageContainer
      title={`Chat with ${project.name}`}
      description="Send test messages and see which tools run."
      back={{ to: `/projects/${projectId}`, label: project.name }}
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-0 flex-1 basis-56 space-y-1.5 sm:max-w-sm">
              <Label htmlFor="chat-project">Project</Label>
              <Select
                value={projectId}
                onValueChange={(nextId) => {
                  if (nextId === projectId) return;
                  chatSession.resetSession();
                  navigate(`/projects/${nextId}/chat`);
                }}
              >
                <SelectTrigger id="chat-project">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {projects.map((item) => (
                    <SelectItem key={item.project_api_id} value={item.project_api_id}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              variant="outline"
              disabled={chatSession.isSending || chatSession.isResolvingApproval}
              onClick={chatSession.resetSession}
            >
              Start new conversation
            </Button>
          </div>
          {projectsQuery.isError ? (
            <p role="alert" className="text-sm">
              Could not load your other projects.{" "}
              <Button variant="link" className="px-1" onClick={() => projectsQuery.refetch()}>
                Retry
              </Button>
            </p>
          ) : null}
          <ChatConversationPanel
            projectId={projectId}
            messages={chatSession.messages}
            onSend={(message) => chatSession.sendMessage(message)}
            isSending={chatSession.isSending}
            heightClassName="h-[calc(100dvh-5rem)] min-h-[18rem] lg:h-[calc(100dvh-16rem)]"
            pendingApproval={chatSession.pendingApproval}
            onResolveApproval={chatSession.resolveApproval}
            isResolvingApproval={chatSession.isResolvingApproval}
          />
        </div>
        <ProjectTools project={project} />
      </div>
    </PageContainer>
  );
}

function ProjectTools({ project }: { project: Project }) {
  const { hasPermissions } = useAuth();
  const nodesQuery = useProjectNodes(project.project_api_id);
  const nodes = nodesQuery.data;

  return (
    <Section title="Tools in this project" className="min-w-0">
      {nodesQuery.isLoading ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading tools
        </p>
      ) : !nodes ? (
        <AsyncState
          title="Could not load the tools"
          description={nodesQuery.error?.message || "You can still chat."}
          actionLabel="Retry"
          onAction={() => nodesQuery.refetch()}
        />
      ) : nodes.length === 0 ? (
        <AsyncState
          tone="empty"
          title="No tools yet"
          description="Add a tool so the project can look things up or take actions."
          action={
            hasPermissions(["nodes:write"]) ? (
              <Button asChild variant="outline">
                <Link to={`/projects/${project.project_api_id}/nodes/new`}>Add tool</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {nodes.map((node) => {
            const inputs = Object.keys(node.node_schema.inputs);
            return (
              <li key={node.node_id} className="px-3 py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 break-all font-mono text-sm font-medium">{node.name}</p>
                  <RuntimeTag runtime={node.runtime} />
                </div>
                <p className="mt-1 break-words text-xs text-muted-foreground">
                  {inputs.length ? `Inputs: ${inputs.join(", ")}` : "No inputs"}
                </p>
                {node.requires_approval ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {project.engine_mode === "graph"
                      ? "Asks for approval before it runs"
                      : "Runs without approval, because this project uses Classic mode"}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
