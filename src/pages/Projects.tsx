import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";

import { PageContainer } from "@/components/layout/PageContainer";
import { ImportPackageButton } from "@/components/projects/ImportPackageButton";
import { AsyncState } from "@/components/state/AsyncState";
import { PageSkeleton } from "@/components/state/PageSkeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLLMProviders } from "@/domain/llmProviders";
import { getEffectiveModelName, getEffectiveProviderLabel, useProjects } from "@/domain/projects";
import type { LLMProvider, Project } from "@/lib/api";
import { fullTime, timeAgo } from "@/lib/time";

const PAGE_DESCRIPTION = "Each project is one assistant: its prompt, its model and its tools.";

export default function Projects() {
  const [searchQuery, setSearchQuery] = useState("");
  const projectsQuery = useProjects();
  const providersQuery = useLLMProviders();
  const providers = providersQuery.data || [];
  const projects = projectsQuery.data || [];

  if (projectsQuery.isLoading) {
    return <PageSkeleton title="Projects" description="Loading projects" rows={6} />;
  }

  if (projectsQuery.error) {
    return (
      <PageContainer title="Projects" description={PAGE_DESCRIPTION}>
        <AsyncState
          title="Projects could not be loaded"
          description="Check that the API is running and reachable, then try again."
          actionLabel="Retry"
          onAction={() => projectsQuery.refetch()}
        />
      </PageContainer>
    );
  }

  const actions = (
    <>
      <ImportPackageButton onImportedWithoutId={() => projectsQuery.refetch()} />
      <Button asChild>
        <Link to="/projects/new">
          <Plus aria-hidden="true" />
          New project
        </Link>
      </Button>
    </>
  );

  if (!projects.length) {
    return (
      <PageContainer title="Projects" description={PAGE_DESCRIPTION}>
        <AsyncState
          tone="empty"
          title="No projects yet"
          description="Create a project and add tools to it, or import a package: a JSON file that holds a project, its prompt and its tools."
          action={<div className="flex flex-wrap gap-2">{actions}</div>}
        />
      </PageContainer>
    );
  }

  const search = searchQuery.trim().toLowerCase();
  const filteredProjects = projects.filter(
    (project) => project.name.toLowerCase().includes(search) || project.description.toLowerCase().includes(search),
  );

  return (
    <PageContainer title="Projects" description={PAGE_DESCRIPTION} actions={actions}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="w-full space-y-2 sm:max-w-sm">
          <Label htmlFor="project-search">Search projects</Label>
          <Input
            id="project-search"
            type="search"
            placeholder="Name or description"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          {search ? `${filteredProjects.length} of ` : ""}
          {projects.length} {projects.length === 1 ? "project" : "projects"}
        </p>
      </div>

      {filteredProjects.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {filteredProjects.map((project) => (
            <ProjectRow key={project.project_api_id} project={project} providers={providers} />
          ))}
        </ul>
      ) : (
        <AsyncState
          tone="empty"
          title="No matching projects"
          description={
            <span className="break-words">No project name or description contains "{searchQuery.trim()}".</span>
          }
          actionLabel="Clear search"
          onAction={() => {
            setSearchQuery("");
            document.getElementById("project-search")?.focus();
          }}
        />
      )}
    </PageContainer>
  );
}

function ProjectRow({ project, providers }: { project: Project; providers: LLMProvider[] }) {
  const model = getEffectiveModelName(project, providers) || "Not available";

  return (
    <li className="grid gap-x-6 gap-y-1 px-4 py-2 md:grid-cols-[minmax(0,1fr)_12rem_4rem_10rem] md:items-center">
      <div className="min-w-0">
        <Link
          to={`/projects/${project.project_api_id}`}
          className="flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline lg:min-h-6"
        >
          <span className="min-w-0 break-words">{project.name}</span>
        </Link>
        <p className="truncate text-sm text-muted-foreground" title={project.description}>
          {project.description}
        </p>
      </div>
      <p className="truncate font-mono text-xs" title={`${model} (${getEffectiveProviderLabel(project, providers)})`}>
        <span className="sr-only">Model: </span>
        {model}
      </p>
      <p className="text-xs text-muted-foreground">
        <span className="sr-only">Mode: </span>
        {project.engine_mode === "graph" ? "Graph" : "Classic"}
      </p>
      <p className="text-xs text-muted-foreground" title={fullTime(project.created_at)}>
        <span className="md:sr-only">Created: </span>
        {timeAgo(project.created_at)}
      </p>
    </li>
  );
}
