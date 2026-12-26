import { useState } from "react";
import { toast } from "sonner";

import { AsyncState } from "@/components/state/AsyncState";
import { Button } from "@/components/ui/button";
import { useLLMProviderMutations } from "@/domain/llmProviders";
import { useProjects } from "@/domain/projects";
import type { Project } from "@/lib/api";
import { SelectField } from "./Field";
import { errorText, type ProviderGroup } from "./providerModel";

export function PinnedProjects({ group }: { group: ProviderGroup }) {
  const projectsQuery = useProjects();
  const { bindProject, unbindProject } = useLLMProviderMutations();
  const [choice, setChoice] = useState("");
  const [error, setError] = useState<string>();

  const projects = projectsQuery.data ?? [];
  const rowById = new Map(group.rows.map((row) => [row.provider_id, row]));
  const bound = projects.filter((project) => rowById.has(project.llm_config?.provider_id ?? ""));
  const unbound = projects.filter((project) => !project.llm_config?.provider_id);
  const target = group.rows.find((row) => row.is_active) ?? group.rows[0];

  const pin = async () => {
    if (!choice) {
      setError("Choose a project first.");
      return;
    }
    setError(undefined);
    try {
      await bindProject.mutateAsync({ providerId: target.provider_id, projectId: choice });
      toast.success(`Project pinned to ${target.model}`);
      setChoice("");
    } catch (reason) {
      setError(errorText(reason, "The project was not pinned. Try again."));
    }
  };

  const unpin = async (project: Project) => {
    const providerId = project.llm_config?.provider_id;
    if (!providerId) return;
    try {
      await unbindProject.mutateAsync({ providerId, projectId: project.project_api_id });
      toast.success(`${project.name} now uses the default model`);
    } catch (reason) {
      toast.error(errorText(reason, `${project.name} was not unpinned. Try again.`));
    }
  };

  return (
    <div className="space-y-3">
      <div>
        <h4 className="text-sm font-medium">Pinned projects</h4>
        <p className="text-sm text-muted-foreground">A pinned project uses only the model it is pinned to. Other projects use the default.</p>
      </div>
      {projectsQuery.isLoading ? (
        <p role="status" className="text-sm text-muted-foreground">Loading projects...</p>
      ) : !projectsQuery.data ? (
        <AsyncState
          title="Projects did not load"
          description={errorText(projectsQuery.error, "The server did not answer.")}
          actionLabel="Retry"
          onAction={() => projectsQuery.refetch()}
        />
      ) : (
        <>
          {bound.length ? (
            <ul className="divide-y border-y">
              {bound.map((project) => (
                <li key={project.project_api_id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0 text-sm">
                    <p className="break-words">{project.name}</p>
                    <p className="break-all font-mono text-xs text-muted-foreground">
                      {rowById.get(project.llm_config?.provider_id ?? "")?.model}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Unpin ${project.name}`}
                    disabled={unbindProject.isPending}
                    onClick={() => unpin(project)}
                  >
                    {unbindProject.isPending && unbindProject.variables?.projectId === project.project_api_id ? "Unpinning..." : "Unpin"}
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">No projects are pinned to this provider.</p>
          )}
          {unbound.length ? (
            <SelectField
              label="Pin a project"
              value={choice}
              onValueChange={setChoice}
              placeholder="Choose a project"
              options={unbound.map((project) => ({ value: project.project_api_id, label: project.name }))}
              hint={
                <>
                  It will use <span className="font-mono">{target.model}</span>.
                </>
              }
              error={error}
              action={
                <Button variant="outline" disabled={bindProject.isPending} onClick={pin}>
                  {bindProject.isPending ? "Pinning..." : "Pin project"}
                </Button>
              }
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              {projects.length ? "Every project is already pinned. Unpin one to move it here." : "There are no projects to pin yet."}
            </p>
          )}
        </>
      )}
    </div>
  );
}
