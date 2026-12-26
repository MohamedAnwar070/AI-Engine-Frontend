import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { Section } from "@/components/layout/Section";
import { AsyncState } from "@/components/state/AsyncState";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useNodeVersions, useRollbackNodeVersion } from "@/domain/intelligence";
import { useProjectNodes } from "@/domain/nodes";
import type { NodeVersion } from "@/lib/api";
import { fullTime, timeAgo } from "@/lib/time";

import { errorText } from "./format";
import { QueryRegion } from "./QueryRegion";

export function VersionsPanel({ projectId }: { projectId: string }) {
  const [toolId, setToolId] = useState("");
  const tools = useProjectNodes(projectId);
  const versions = useNodeVersions(toolId || undefined);
  const rollback = useRollbackNodeVersion(projectId);

  const handleRestore = async (version: NodeVersion) => {
    try {
      await rollback.mutateAsync({ nodeId: version.node_id, versionId: version.version_id });
      toast.success(`${version.name} restored to version ${version.version_number}`);
    } catch (error) {
      toast.error(`Could not restore version ${version.version_number}: ${errorText(error)}`);
    }
  };

  return (
    <Section title="Tool versions" description="Restore an earlier version of a tool.">
      <QueryRegion
        query={tools}
        loading="Loading tools"
        errorTitle="Tools did not load"
        isEmpty={(data) => data.length === 0}
        empty={
          <AsyncState
            tone="empty"
            title="This project has no tools"
            description="Versions are saved when a tool is created or changed."
            action={
              <Button asChild variant="outline">
                <Link to={`/projects/${projectId}/nodes/new`}>Add a tool</Link>
              </Button>
            }
          />
        }
      >
        {(data) => (
          <div className="space-y-4">
            <div className="max-w-sm space-y-2">
              <Label htmlFor="versions-tool">Tool</Label>
              <Select value={toolId} onValueChange={setToolId}>
                <SelectTrigger id="versions-tool">
                  <SelectValue placeholder="Choose a tool" />
                </SelectTrigger>
                <SelectContent>
                  {data.map((tool) => (
                    <SelectItem key={tool.node_id} value={tool.node_id} className="font-mono">
                      {tool.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {!toolId ? (
              <p className="text-sm text-muted-foreground">Choose a tool to see its saved versions.</p>
            ) : (
              <QueryRegion
                query={versions}
                loading="Loading versions"
                errorTitle="Versions did not load"
                errorHint="The server could not return this tool's version list. The tool itself has not changed."
                isEmpty={(items) => items.length === 0}
                empty={<AsyncState tone="empty" title="No saved versions" description="A version is saved each time this tool is changed." />}
              >
                {(items) => (
                  <ul className="divide-y rounded-lg border bg-card">
                    {items.map((version) => {
                      const isRestoring = rollback.isPending && rollback.variables?.versionId === version.version_id;
                      return (
                        <li key={version.version_id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
                          <div className="min-w-0">
                            <p className="break-words text-sm font-medium">
                              Version {version.version_number}: <span className="font-mono">{version.name}</span>
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground" title={fullTime(version.created_at)}>
                              Saved: {timeAgo(version.created_at)}
                            </p>
                          </div>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                size="sm"
                                variant="outline"
                                aria-label={`Restore version ${version.version_number} of ${version.name}`}
                                disabled={rollback.isPending}
                              >
                                {isRestoring ? "Restoring..." : "Restore"}
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Restore version {version.version_number}?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  This replaces the tool's current name, description, inputs, outputs, code and dependencies with version{" "}
                                  {version.version_number}. The project uses the restored tool from its next run.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Keep current version</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleRestore(version)}>
                                  Restore version {version.version_number}
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </QueryRegion>
            )}
          </div>
        )}
      </QueryRegion>
    </Section>
  );
}
