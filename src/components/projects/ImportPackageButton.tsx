import { useRef, type ChangeEventHandler } from "react";
import { useNavigate } from "react-router-dom";
import { Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useDataWorkflows } from "@/domain/workflows";

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** Imports a project package from a JSON file, then opens the first imported project. */
export function ImportPackageButton({ onImportedWithoutId }: { onImportedWithoutId: () => void }) {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { importProjects } = useDataWorkflows();

  const handleFileChange: ChangeEventHandler<HTMLInputElement> = (event) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        let parsed: unknown;
        try {
          parsed = JSON.parse(String(reader.result));
        } catch {
          throw new Error(`${file.name} is not valid JSON. Choose a package exported from Perfect Engine.`);
        }
        const result = await importProjects.mutateAsync(parsed);
        const first = result.results[0];
        toast.success(
          `Imported ${plural(result.projects_imported, "project")} and ${plural(result.nodes_created, "tool")}` +
            (result.nodes_skipped ? ` (${result.nodes_skipped} skipped)` : ""),
        );
        if (first?.project_api_id) {
          navigate(`/projects/${first.project_api_id}`);
        } else {
          onImportedWithoutId();
        }
      } catch (err) {
        toast.error(err instanceof Error && err.message ? err.message : "The package could not be imported. Try again.");
      } finally {
        input.value = "";
      }
    };
    reader.onerror = () => {
      toast.error("The file could not be read. Choose it again.");
      input.value = "";
    };
    reader.readAsText(file);
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-label="Project package file"
        onChange={handleFileChange}
      />
      <Button
        type="button"
        variant="outline"
        onClick={() => fileInputRef.current?.click()}
        disabled={importProjects.isPending}
      >
        <Upload aria-hidden="true" />
        {importProjects.isPending ? "Importing..." : "Import package"}
      </Button>
    </>
  );
}
