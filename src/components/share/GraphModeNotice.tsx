import { type ReactNode, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useProjectMutations } from "@/domain/projects";

/** Shown in a Classic project, next to something only Graph mode can do. */
export function GraphModeNotice({ projectId, title, children }: { projectId: string; title: string; children: ReactNode }) {
  const { switchToGraph } = useProjectMutations();
  const [isSwitching, setIsSwitching] = useState(false);

  const change = async () => {
    setIsSwitching(true);
    try {
      await switchToGraph(projectId);
      toast.success("This project now uses Graph mode");
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : "The mode was not changed. Try again.");
    } finally {
      setIsSwitching(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border bg-card p-4 text-sm">
      <div className="max-w-prose space-y-1.5">
        <h3 className="font-medium">{title}</h3>
        <p className="text-muted-foreground">{children}</p>
        <p className="text-muted-foreground">
          In Graph mode the assistant can use several tools for one message, and tools marked as needing approval wait
          for a person. It needs a provider that uses the OpenAI Chat Completions format. Nothing else in the project
          changes, and you can switch back in Edit project.
        </p>
      </div>
      <Button type="button" onClick={change} disabled={isSwitching}>
        {isSwitching ? "Switching..." : "Switch to Graph mode"}
      </Button>
    </div>
  );
}
