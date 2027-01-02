import { Fragment, useEffect, useId, useRef, useState, type ChangeEventHandler } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { ChatConversationPanel } from "@/components/chat/ChatConversationPanel";
import { DocumentsPanel } from "@/components/documents/DocumentsPanel";
import { PageContainer } from "@/components/layout/PageContainer";
import { Section } from "@/components/layout/Section";
import { NodeCard } from "@/components/nodes/NodeCard";
import { OpenApiImportDialog } from "@/components/openapi/OpenApiImportDialog";
import { ConfirmDialog } from "@/components/share/ConfirmDialog";
import { SharePanel } from "@/components/share/SharePanel";
import { AsyncState } from "@/components/state/AsyncState";
import { PageSkeleton } from "@/components/state/PageSkeleton";
import { RunStatus, type StatusTone } from "@/components/state/RunStatus";
import { TestRunMonitor } from "@/components/testing/TestRunMonitor";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useChatSession } from "@/domain/chat";
import { useDocumentUploads } from "@/domain/documents";
import { useLLMProviders } from "@/domain/llmProviders";
import { useExecutionHistory, useNodeMutations, useProjectNodes } from "@/domain/nodes";
import { buildProjectPackage, downloadJson, normalizePackage } from "@/domain/packageFormat";
import { getEffectiveModelName, getPinnedProvider, useProject, useProjectMutations } from "@/domain/projects";
import { queryKeys } from "@/domain/queryKeys";
import { api, type ExecutionHistoryItem, type Node } from "@/lib/api";
import { fullTime, timeAgo } from "@/lib/time";

const RUN_STATUS: Record<ExecutionHistoryItem["metadata"]["status"], { tone: StatusTone; label: string }> = {
  success: { tone: "success", label: "Succeeded" },
  cached: { tone: "success", label: "Reused saved result" },
  error: { tone: "error", label: "Failed" },
  timeout: { tone: "error", label: "Timed out" },
};

const RUN_SOURCE: Record<ExecutionHistoryItem["source"], string> = { api: "API", chat: "Chat", test: "Test run" };

const RUN_COLUMNS = ["Status", "Tool", "Source", "Duration", "Attempts", "Time", "Result"];

function RunsTable({ runs }: { runs: ExecutionHistoryItem[] }) {
  const baseId = useId();
  const [openRuns, setOpenRuns] = useState<string[]>([]);

  const toggle = (runId: string) =>
    setOpenRuns((current) => (current.includes(runId) ? current.filter((id) => id !== runId) : [...current, runId]));

  return (
    <div className="rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {RUN_COLUMNS.map((column) => (
              <TableHead key={column} scope="col" className="h-10 whitespace-nowrap px-3">
                {column}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {runs.map((run) => {
            const { status, duration_ms: duration, attempts } = run.metadata;
            const view = RUN_STATUS[status] ?? { tone: "neutral" as const, label: status || "Not available" };
            const isOpen = openRuns.includes(run.execution_id);
            const resultId = `${baseId}-${run.execution_id}`;
            const Chevron = isOpen ? ChevronDown : ChevronRight;
            return (
              <Fragment key={run.execution_id}>
                <TableRow>
                  <TableCell className="whitespace-nowrap px-3 py-2">
                    <RunStatus tone={view.tone}>{view.label}</RunStatus>
                  </TableCell>
                  <TableCell className="px-3 py-2 font-mono">{run.node_name}</TableCell>
                  <TableCell className="whitespace-nowrap px-3 py-2">{RUN_SOURCE[run.source] ?? run.source}</TableCell>
                  <TableCell className="whitespace-nowrap px-3 py-2 tabular-nums">
                    {Number.isFinite(duration) ? `${Math.round(duration)} ms` : "Not available"}
                  </TableCell>
                  <TableCell className="px-3 py-2 tabular-nums">{attempts ?? "Not available"}</TableCell>
                  <TableCell className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                    <time title={fullTime(run.created_at)}>{timeAgo(run.created_at)}</time>
                  </TableCell>
                  <TableCell className="px-3 py-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => toggle(run.execution_id)}
                      aria-expanded={isOpen}
                      aria-controls={isOpen ? resultId : undefined}
                      aria-label={`Result of ${run.node_name}, ${timeAgo(run.created_at)}`}
                    >
                      <Chevron aria-hidden="true" />
                      Result
                    </Button>
                  </TableCell>
                </TableRow>
                {isOpen ? (
                  <TableRow id={resultId} className="hover:bg-transparent">
                    <TableCell colSpan={RUN_COLUMNS.length} className="px-3 pb-3 pt-0">
                      <pre
                        tabIndex={0}
                        role="region"
                        aria-label={`Result of ${run.node_name}`}
                        className="max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-md border bg-muted p-3 font-mono text-xs"
                      >
                        {JSON.stringify(run.result, null, 2) ?? "No result returned"}
                      </pre>
                    </TableCell>
                  </TableRow>
                ) : null}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

export default function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isImportingApi, setIsImportingApi] = useState(false);
  const [toolToDelete, setToolToDelete] = useState<Node | null>(null);
  const [isDeletingProject, setIsDeletingProject] = useState(false);
  const tabsRef = useRef<HTMLDivElement>(null);

  const queryClient = useQueryClient();
  const projectQuery = useProject(id);
  const nodesQuery = useProjectNodes(id);
  const providersQuery = useLLMProviders();
  const providers = providersQuery.data;
  const chatSession = useChatSession(id);
  const { createNode, deleteNode } = useNodeMutations(id);
  const { deleteProject } = useProjectMutations();
  const documentUploads = useDocumentUploads(id);

  // The row of tabs scrolls sideways on a phone, and a button can open a tab that is out of view.
  useEffect(() => {
    const list = tabsRef.current;
    const tab = list?.querySelector<HTMLElement>('[role="tab"][data-state="active"]');
    if (!list || !tab) return;
    const [listBox, tabBox] = [list.getBoundingClientRect(), tab.getBoundingClientRect()];
    if (tabBox.left < listBox.left) list.scrollLeft -= listBox.left - tabBox.left;
    else if (tabBox.right > listBox.right) list.scrollLeft += tabBox.right - listBox.right;
  }, [activeTab]);

  // Only fetch/poll executions while that tab is open (not on Chat/Overview)
  const executionHistoryQuery = useExecutionHistory(id, 20, {
    enabled: activeTab === "executions",
    poll: activeTab === "executions",
    pollIntervalMs: 15000,
  });

  const project = projectQuery.data;
  const nodes = nodesQuery.data || [];
  const rootNode = nodes.find((node) => node.is_root);

  const handleExportProject = async () => {
    if (!project || !id) return;
    setIsExporting(true);
    try {
      let payload: Record<string, unknown>;
      try {
        payload = await api.exportProject(id);
      } catch (error) {
        // Without the tool list this would write a file that silently has no tools.
        if (!nodesQuery.data) throw error;
        payload = buildProjectPackage(project, nodesQuery.data) as unknown as Record<string, unknown>;
      }
      const safeName = project.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
      downloadJson(`perfect-engine-${safeName || id}.json`, payload);
      toast.success("Project exported");
    } catch {
      toast.error("The project could not be exported. Try again.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportButtonClick = () => fileInputRef.current?.click();

  const handleImportFileChange: ChangeEventHandler<HTMLInputElement> = (event) => {
    const file = event.target.files?.[0];
    if (!file || !id) return;

    setIsImporting(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = JSON.parse(String(reader.result));

        // Full package with project+nodes → create NEW project(s) via API
        const looksLikeFullPackage =
          (data?.project && data?.nodes) ||
          (Array.isArray(data?.projects) && data.projects.length > 0);

        if (looksLikeFullPackage && data?.project?.llm_prompt) {
          const result = await api.importPackage(data);
          await queryClient.invalidateQueries({ queryKey: queryKeys.projects });
          const first = result.results[0];
          toast.success(
            first
              ? `Imported project "${first.name}" with ${first.nodes_created} tool${first.nodes_created === 1 ? "" : "s"}`
              : `Imported ${result.projects_imported} project${result.projects_imported === 1 ? "" : "s"}`,
          );
          if (first?.project_api_id) {
            navigate(`/projects/${first.project_api_id}`);
          }
          return;
        }

        // Nodes-only merge into current project
        const entries = normalizePackage(
          data.nodes
            ? { project: { name: project?.name || "temp", description: "x", llm_prompt: project?.llm_prompt || "x", llm_config: project?.llm_config }, nodes: data.nodes }
            : data,
        );
        const importedNodes = entries[0]?.nodes || [];
        if (!importedNodes.length) {
          toast.error("No tools found in that file. Choose a project package or a file with a list of tools.");
          return;
        }

        let createdCount = 0;
        let skipped = 0;
        for (const node of importedNodes) {
          try {
            await createNode.mutateAsync({
              project_api_id: id,
              name: node.name,
              description: node.description,
              node_schema: node.node_schema,
              runtime: node.runtime,
              tool_code: node.tool_code,
              http_config: node.http_config ?? null,
              is_root: Boolean(node.is_root),
              dependencies: node.dependencies,
              requires_approval: node.requires_approval,
            });
            createdCount += 1;
          } catch {
            skipped += 1;
          }
        }

        await queryClient.invalidateQueries({ queryKey: queryKeys.nodes(id) });
        if (createdCount > 0) {
          toast.success(
            `Imported ${createdCount} tool${createdCount === 1 ? "" : "s"} into this project${skipped ? `. ${skipped} could not be added.` : ""}`,
          );
        } else {
          toast.error("No tools were imported. The server rejected every tool in that file.");
        }
      } catch (err) {
        toast.error(
          err instanceof SyntaxError
            ? "That file is not valid JSON. Choose a file exported from Perfect Engine."
            : err instanceof Error
              ? err.message
              : "The file could not be imported.",
        );
      } finally {
        setIsImporting(false);
        event.target.value = "";
      }
    };

    reader.onerror = () => {
      toast.error("The file could not be read. Try choosing it again.");
      setIsImporting(false);
      event.target.value = "";
    };
    reader.readAsText(file);
  };

  const back = { to: "/projects", label: "Projects" };

  if (projectQuery.isLoading || nodesQuery.isLoading) {
    return <PageSkeleton title="Project" description="Loading project" rows={4} />;
  }

  if (!project) {
    return (
      <PageContainer title="Project" back={back}>
        <AsyncState
          title="The project could not be loaded"
          description={projectQuery.error?.message || "It may have been deleted."}
          actionLabel="Retry"
          onAction={() => projectQuery.refetch()}
        />
      </PageContainer>
    );
  }

  const isGraph = project.engine_mode === "graph";
  const nodesFailed = !nodesQuery.data;
  const runs = executionHistoryQuery.data;
  const editToolPath = (nodeId: string) => `/projects/${id}/nodes/${nodeId}/edit`;

  const toolUsers = toolToDelete
    ? [
        ...(project.agents ?? [])
          .filter((agent) => agent.node_names.includes(toolToDelete.name))
          .map((agent) => `agent ${agent.name}`),
        ...nodes
          .filter((node) => node.node_id !== toolToDelete.node_id && node.dependencies?.includes(toolToDelete.name))
          .map((node) => `tool ${node.name}`),
      ]
    : [];

  const pinnedProvider = getPinnedProvider(project, providers);
  const isPinned = Boolean(project.llm_config?.provider_id?.trim());
  const providerLabel = !isPinned
    ? "Default providers, in order"
    : pinnedProvider
      ? pinnedProvider.name
      : providersQuery.isLoading
        ? "Loading provider..."
        : providersQuery.isError
          ? "Provider details could not be loaded"
          : "The chosen provider is off or was removed, so the default is used";

  const details = [
    {
      label: "Model",
      value: <span className="font-mono">{getEffectiveModelName(project, providers) || "Not available"}</span>,
    },
    { label: "Provider", value: providerLabel },
    { label: "Mode", value: isGraph ? "Graph: several tool calls per message" : "Classic: one tool call per message" },
    {
      label: "Starts first",
      value: nodesFailed ? (
        "Not available"
      ) : rootNode ? (
        <Link
          to={editToolPath(rootNode.node_id)}
          className="inline-flex min-h-11 items-center font-mono underline underline-offset-4 hover:no-underline lg:min-h-0"
        >
          {rootNode.name}
        </Link>
      ) : (
        "No tool chosen"
      ),
    },
    { label: "Created", value: <time title={fullTime(project.created_at)}>{timeAgo(project.created_at)}</time> },
  ];

  return (
    <PageContainer
      title={project.name}
      description={project.description}
      back={back}
      actions={
        <>
          {activeTab === "overview" ? <Button onClick={() => setActiveTab("chat")}>Test in chat</Button> : null}
          <Button asChild variant="outline">
            <Link to={`/projects/${id}/edit`}>Edit project</Link>
          </Button>
          <Button variant="outline" onClick={handleExportProject} disabled={isExporting}>
            {isExporting ? "Exporting..." : "Export"}
          </Button>
          <Button variant="outline" onClick={handleImportButtonClick} disabled={isImporting || createNode.isPending}>
            {isImporting ? "Importing..." : "Import tools"}
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            aria-label="Import file"
            className="hidden"
            onChange={handleImportFileChange}
          />
        </>
      }
    >
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList ref={tabsRef} aria-label="Project sections">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="nodes">{nodesFailed ? "Tools" : `Tools (${nodes.length})`}</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="chat">Chat</TabsTrigger>
          <TabsTrigger value="testing">Test runs</TabsTrigger>
          <TabsTrigger value="executions">Runs</TabsTrigger>
          <TabsTrigger value="share">Share</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-8">
          <Section title="Setup">
            <dl className="divide-y rounded-lg border bg-card text-sm">
              {details.map(({ label, value }) => (
                <div key={label} className="grid gap-x-4 gap-y-0.5 px-4 py-2.5 sm:grid-cols-[10rem_minmax(0,1fr)]">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 break-words">{value}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section title="System prompt" description="Instructions the model gets with every message.">
            <pre
              tabIndex={0}
              role="region"
              aria-label="System prompt text"
              className="max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded-lg border bg-card p-4 font-mono text-sm leading-relaxed"
            >
              {project.llm_prompt || "Not available"}
            </pre>
          </Section>

          <Section title="Delete project" description="Removes the project and everything stored for it. You cannot undo this.">
            <Button variant="outline" className="text-destructive" onClick={() => setIsDeletingProject(true)}>
              Delete project
            </Button>
          </Section>
        </TabsContent>

        <TabsContent value="nodes">
          <Section
            title="Tools"
            description="What the model can call in this project. Import from API file creates tools from an OpenAPI file. Import tools adds tools exported from Perfect Engine, and imports a full project package as a new project."
            actions={
              <>
                <Button variant="outline" onClick={() => setIsImportingApi(true)}>
                  Import from API file
                </Button>
                <Button asChild>
                  <Link to={`/projects/${id}/nodes/new`}>New tool</Link>
                </Button>
              </>
            }
          >
            {nodesFailed ? (
              <AsyncState
                title="Tools could not be loaded"
                description={nodesQuery.error?.message || "The request failed."}
                actionLabel="Retry"
                onAction={() => nodesQuery.refetch()}
              />
            ) : nodes.length === 0 ? (
              <AsyncState
                tone="empty"
                title="No tools yet"
                description="The model can only answer from its prompt until you add a tool. Use New tool to write one, or Import from API file to create tools from the file that describes your API."
              />
            ) : (
              <>
                {!isGraph && nodes.some((node) => node.requires_approval) ? (
                  <p className="mb-3 text-sm text-muted-foreground">
                    This project uses classic mode, which does not pause for approval. Switch it to graph mode in Edit
                    project if tools must wait for a person.
                  </p>
                ) : null}
                <ul className="divide-y rounded-lg border bg-card">
                  {nodes.map((node) => (
                    <NodeCard
                      key={node.node_id}
                      node={node}
                      editTo={editToolPath(node.node_id)}
                      onDelete={() => setToolToDelete(node)}
                    />
                  ))}
                </ul>
              </>
            )}
          </Section>
        </TabsContent>

        <TabsContent value="documents">
          <DocumentsPanel projectId={id!} isGraph={isGraph} uploads={documentUploads} />
        </TabsContent>

        <TabsContent value="share">
          <SharePanel projectId={id!} isGraph={isGraph} />
        </TabsContent>

        <TabsContent value="chat">
          <ChatConversationPanel
            projectId={id}
            messages={chatSession.messages}
            onSend={(message) => chatSession.sendMessage(message)}
            isSending={chatSession.isSending}
            placeholder="Type a message"
            emptyTitle="No messages yet"
            emptyDescription="Send a message to see how this project answers and which tools it calls."
            pendingApproval={chatSession.pendingApproval}
            onResolveApproval={chatSession.resolveApproval}
            isResolvingApproval={chatSession.isResolvingApproval}
          />
        </TabsContent>

        <TabsContent value="testing">
          <TestRunMonitor projectId={id!} />
        </TabsContent>

        <TabsContent value="executions">
          <Section
            title="Recent runs"
            description="The last 20 tool runs. The list refreshes every 15 seconds while this tab is open."
          >
            {executionHistoryQuery.isLoading ? (
              <p role="status" className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
                Loading runs...
              </p>
            ) : !runs ? (
              <AsyncState
                title="Runs could not be loaded"
                description={executionHistoryQuery.error?.message || "The request failed."}
                actionLabel="Retry"
                onAction={() => executionHistoryQuery.refetch()}
              />
            ) : (
              <>
                {executionHistoryQuery.isError ? (
                  <p role="status" className="mb-3 text-sm">
                    The latest refresh failed, so this list may be out of date.
                  </p>
                ) : null}
                {runs.length > 0 ? (
                  <RunsTable runs={runs} />
                ) : (
                  <AsyncState
                    tone="empty"
                    title="No runs yet"
                    description="A run appears here each time a tool is called. Send a message that needs a tool to see one."
                    actionLabel="Open chat"
                    onAction={() => setActiveTab("chat")}
                  />
                )}
              </>
            )}
          </Section>
        </TabsContent>
      </Tabs>

      {isImportingApi ? (
        <OpenApiImportDialog projectId={id!} isGraph={isGraph} onClose={() => setIsImportingApi(false)} />
      ) : null}
      {toolToDelete ? (
        <ConfirmDialog
          title={`Delete tool ${toolToDelete.name}?`}
          description={
            <>
              <p>The assistant can no longer call it. Its earlier runs stay in the list of runs. You cannot undo this.</p>
              {toolUsers.length ? <p>These still name it, so check them afterwards: {toolUsers.join(", ")}.</p> : null}
            </>
          }
          confirmLabel="Delete tool"
          pendingLabel="Deleting..."
          onConfirm={async () => {
            await deleteNode.mutateAsync(toolToDelete.node_id);
            toast.success("Tool deleted");
          }}
          onClose={() => setToolToDelete(null)}
        />
      ) : null}
      {isDeletingProject ? (
        <ConfirmDialog
          title={`Delete project ${project.name}?`}
          description={
            <>
              <p>This removes, for good:</p>
              <ul className="list-disc pl-5">
                <li>
                  {nodesFailed ? "all tools" : `${nodes.length} ${nodes.length === 1 ? "tool" : "tools"}`} and their
                  earlier versions
                </li>
                <li>all share links, which stop working at once</li>
                <li>all documents, also those added by visitors</li>
                <li>all chats, runs, test runs and saved prompts</li>
              </ul>
              <p>Export the project first if you may need its prompt and tools again.</p>
            </>
          }
          typeToConfirm={project.name}
          confirmLabel="Delete project"
          pendingLabel="Deleting..."
          onConfirm={async () => {
            await deleteProject.mutateAsync(project.project_api_id);
            toast.success("Project deleted");
            navigate("/projects", { replace: true });
            // Once this page is gone, so it does not ask for the deleted project again.
            setTimeout(() => queryClient.removeQueries({ queryKey: queryKeys.project(id) }), 0);
          }}
          onClose={() => setIsDeletingProject(false)}
        />
      ) : null}
    </PageContainer>
  );
}
