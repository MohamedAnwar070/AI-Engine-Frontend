import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, type LLMProvider, type Project, type ProjectPayload } from "@/lib/api";
import { queryKeys } from "@/domain/queryKeys";

type ProviderSummary = Pick<LLMProvider, "provider_id" | "name" | "model" | "is_active" | "is_default">;

/** The provider this project is pinned to. An inactive one is skipped by the backend, so it does not count. */
export function getPinnedProvider(project: Pick<Project, "llm_config">, providers?: ProviderSummary[]) {
  const pinnedId = project.llm_config?.provider_id?.trim();
  if (!pinnedId || !providers) return undefined;
  return providers.find((p) => p.provider_id === pinnedId && p.is_active);
}

/**
 * The model a chat in this project will try first, matching the backend's
 * resolve_providers_for_project: the pinned provider, else the default one.
 * The stored model_name is only used when no provider is connected.
 */
export function getEffectiveModelName(project: Pick<Project, "llm_config">, providers?: ProviderSummary[]): string {
  const provider = getPinnedProvider(project, providers) ?? providers?.find((p) => p.is_default && p.is_active);
  return provider?.model || project.llm_config?.model_name || "";
}

export function getEffectiveProviderLabel(project: Pick<Project, "llm_config">, providers?: ProviderSummary[]): string {
  const pinned = getPinnedProvider(project, providers);
  if (pinned) return `Pinned to ${pinned.name}`;
  if (project.llm_config?.provider_id) return "Pinned provider is off or removed, using the default";
  return "Default provider";
}

export function useProjects() {
  return useQuery({
    queryKey: queryKeys.projects,
    queryFn: () => api.getProjects(),
  });
}

export function useProject(projectId?: string) {
  return useQuery({
    queryKey: queryKeys.project(projectId),
    queryFn: () => api.getProject(projectId!),
    enabled: !!projectId,
  });
}

export function useProjectMutations() {
  const queryClient = useQueryClient();

  const createProject = useMutation({
    mutationFn: (payload: ProjectPayload) => api.createProject(payload),
    onSuccess: (createdProject) => {
      queryClient.setQueryData<Project[]>(queryKeys.projects, (current = []) => [createdProject, ...current]);
      queryClient.setQueryData(queryKeys.project(createdProject.project_api_id), createdProject);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects });
    },
  });

  const updateProject = useMutation({
    mutationFn: ({ projectId, payload }: { projectId: string; payload: ProjectPayload }) => api.updateProject(projectId, payload),
    onMutate: async ({ projectId, payload }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.project(projectId) });
      await queryClient.cancelQueries({ queryKey: queryKeys.projects });

      const previousProject = queryClient.getQueryData<Project>(queryKeys.project(projectId));
      const previousProjects = queryClient.getQueryData<Project[]>(queryKeys.projects);

      if (previousProject) {
        queryClient.setQueryData(queryKeys.project(projectId), {
          ...previousProject,
          ...payload,
          llm_config: payload.llm_config,
          updated_at: new Date().toISOString(),
        });
      }

      if (previousProjects) {
        queryClient.setQueryData(
          queryKeys.projects,
          previousProjects.map((project) =>
            project.project_api_id === projectId
              ? { ...project, ...payload, llm_config: payload.llm_config, updated_at: new Date().toISOString() }
              : project,
          ),
        );
      }

      return { previousProject, previousProjects, projectId };
    },
    onError: (_error, _variables, context) => {
      if (!context) return;
      queryClient.setQueryData(queryKeys.project(context.projectId), context.previousProject);
      queryClient.setQueryData(queryKeys.projects, context.previousProjects);
    },
    onSuccess: (project) => {
      queryClient.setQueryData(queryKeys.project(project.project_api_id), project);
      queryClient.setQueryData<Project[]>(queryKeys.projects, (current = []) =>
        current.map((item) => (item.project_api_id === project.project_api_id ? project : item)),
      );
    },
    onSettled: (_data, _error, variables) => {
      // Server is the source of truth (it syncs model_name from provider).
      // Force a refetch so list badges + detail LLM MODEL card converge
      // even if the optimistic payload diverged.
      queryClient.invalidateQueries({ queryKey: queryKeys.projects });
      if (variables?.projectId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.project(variables.projectId) });
      }
    },
  });

  /** The API replaces the whole project, so everything else is sent back as it is stored now. */
  const switchToGraph = async (projectId: string) => {
    const project = await api.getProject(projectId);
    return updateProject.mutateAsync({
      projectId,
      payload: {
        name: project.name,
        description: project.description,
        llm_prompt: project.llm_prompt,
        llm_config: project.llm_config,
        agents: project.agents ?? [],
        mcp_servers: project.mcp_servers ?? [],
        engine_mode: "graph",
      },
    });
  };

  const deleteProject = useMutation({
    mutationFn: (projectId: string) => api.deleteProject(projectId),
    onSuccess: (_result, projectId) => {
      queryClient.setQueryData<Project[]>(queryKeys.projects, (current) =>
        current?.filter((project) => project.project_api_id !== projectId),
      );
      queryClient.invalidateQueries({ queryKey: queryKeys.projects });
      queryClient.invalidateQueries({ queryKey: queryKeys.stats });
    },
  });

  return { createProject, updateProject, switchToGraph, deleteProject };
}
