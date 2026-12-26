import { type ChangeEventHandler, type FormEvent, useRef, useState } from "react";
import { toast } from "sonner";

import { PageContainer } from "@/components/layout/PageContainer";
import { Section } from "@/components/layout/Section";
import { RunStatus, type StatusTone } from "@/components/state/RunStatus";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useHealthStatus } from "@/domain/settings";
import { useDataWorkflows } from "@/domain/workflows";
import { api, type HealthResponse } from "@/lib/api";
import { type FontSize, getFontSize, getTheme, setFontSize, setTheme, type Theme } from "@/lib/theme";

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
const reasonOf = (error: unknown) => (error instanceof Error && error.message ? error.message : "Try again.");

export default function Settings() {
  return (
    <PageContainer title="Settings" description="Appearance and the API address are saved in this browser only.">
      <div className="max-w-3xl space-y-8">
        <AppearanceSettings />
        <ApiSettings />
        <WorkspaceSettings />
      </div>
    </PageContainer>
  );
}

function AppearanceSettings() {
  const [theme, setThemeChoice] = useState<Theme>(getTheme);
  const [fontSize, setFontSizeChoice] = useState<FontSize>(getFontSize);

  return (
    <Section title="Appearance" description="Changes apply right away.">
      <div className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="theme">Theme</Label>
          <Select
            value={theme}
            onValueChange={(value) => {
              setTheme(value as Theme);
              setThemeChoice(value as Theme);
            }}
          >
            <SelectTrigger id="theme">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="light">Light</SelectItem>
              <SelectItem value="dark">Dark</SelectItem>
              <SelectItem value="auto">Match system</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="font-size">Text size</Label>
          <Select
            value={fontSize}
            onValueChange={(value) => {
              setFontSize(value as FontSize);
              setFontSizeChoice(value as FontSize);
            }}
          >
            <SelectTrigger id="font-size">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="small">Small</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="large">Large</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </Section>
  );
}

const HEALTH: Record<string, { tone: StatusTone; label: string }> = {
  healthy: { tone: "success", label: "Connected" },
  degraded: { tone: "warning", label: "Connected, but something needs attention" },
  unhealthy: { tone: "error", label: "Connected, but the API reports it is unhealthy" },
};

function HealthDetails({ health }: { health: HealthResponse }) {
  const status = HEALTH[health.status] ?? { tone: "neutral" as const, label: `Connected, status ${health.status}` };
  const rows = [
    ["Database", health.mongodb],
    ["Redis", health.redis],
    ["LLM", [health.llm_provider, health.llm_status].filter(Boolean).join(", ")],
    ["Tool runtimes", health.runtimes?.supported?.join(", ")],
  ];
  return (
    <>
      <RunStatus tone={status.tone}>{status.label}</RunStatus>
      <dl className="mt-2 space-y-1 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-words">{value || "Not available"}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function ApiSettings() {
  const [apiUrl, setApiUrl] = useState(() => api.getBaseUrl());
  const [checkedUrl, setCheckedUrl] = useState<string | null>(null);
  const [urlMissing, setUrlMissing] = useState(false);
  // Checks run only when asked for, through refetch.
  const healthQuery = useHealthStatus(false);

  const saveUrl = () => {
    const missing = !apiUrl.trim();
    setUrlMissing(missing);
    if (missing) return false;
    api.setBaseUrl(apiUrl);
    return true;
  };

  const checkConnection = () => {
    if (!saveUrl()) return;
    setCheckedUrl(apiUrl);
    void healthQuery.refetch();
  };

  const handleSave = (event: FormEvent) => {
    event.preventDefault();
    if (saveUrl()) toast.success("API address saved");
  };

  return (
    <Section title="API address" description="The server this app sends its requests to.">
      <form onSubmit={handleSave} noValidate className="rounded-lg border bg-card">
        <div className="space-y-1.5 p-4">
          <Label htmlFor="api-url">Address</Label>
          <Input
            id="api-url"
            type="url"
            autoComplete="off"
            value={apiUrl}
            onChange={(event) => {
              setApiUrl(event.target.value);
              setUrlMissing(false);
            }}
            placeholder="http://localhost:8000"
            aria-invalid={urlMissing}
            aria-describedby={urlMissing ? "api-url-error api-url-help" : "api-url-help"}
            className="font-mono"
          />
          {urlMissing ? (
            <p id="api-url-error" role="alert" className="text-sm text-destructive">
              Enter the address of your API server.
            </p>
          ) : null}
          <p id="api-url-help" className="text-xs text-muted-foreground">
            Leave off the slash at the end. Checking the connection also saves the address.
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <Button type="submit">Save address</Button>
            <Button type="button" variant="outline" onClick={checkConnection} disabled={healthQuery.isFetching}>
              {healthQuery.isFetching ? "Checking" : "Check connection"}
            </Button>
          </div>
        </div>
        <div role="status" className="border-t p-4">
          {healthQuery.isFetching ? (
            <p className="text-sm text-muted-foreground">Checking the connection</p>
          ) : checkedUrl !== apiUrl ? (
            <RunStatus tone="neutral">Not checked yet</RunStatus>
          ) : healthQuery.isError ? (
            <>
              <RunStatus tone="error">Could not reach the API</RunStatus>
              <p className="mt-1 text-sm text-muted-foreground">
                Check the address and that the server is running, then check again. {healthQuery.error?.message}
              </p>
            </>
          ) : healthQuery.data ? (
            <HealthDetails health={healthQuery.data} />
          ) : null}
        </div>
      </form>
    </Section>
  );
}

function WorkspaceSettings() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const { exportProjects, importProjects } = useDataWorkflows();

  const handleExport = async () => {
    try {
      const payload = await exportProjects.mutateAsync();
      const count = Array.isArray(payload.projects) ? payload.projects.length : payload.project ? 1 : 0;
      if (!count) {
        toast.info("There are no projects to export");
        return;
      }

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `perfect-engine-workspace-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${plural(count, "project")}`);
    } catch (error) {
      toast.error(`Could not export the workspace. ${reasonOf(error)}`);
    }
  };

  const handleImportFile: ChangeEventHandler<HTMLInputElement> = async (event) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setSkipped([]);

    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error("The file is not valid JSON. Choose a file exported from Perfect Engine.");
      }
      const result = await importProjects.mutateAsync(parsed);
      setSkipped(result.results.flatMap((entry) => entry.node_errors.map((message) => `${entry.name}: ${message}`)));
      toast.success(
        `Imported ${plural(result.projects_imported, "project")} and ${plural(result.nodes_created, "tool")}` +
          (result.nodes_skipped ? `. ${plural(result.nodes_skipped, "tool")} skipped` : ""),
      );
    } catch (error) {
      toast.error(`Could not import the file. ${reasonOf(error)}`);
    } finally {
      input.value = "";
    }
  };

  return (
    <Section title="Workspace" description="Back up your projects, or copy them to another server.">
      <div className="divide-y rounded-lg border bg-card">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h3 className="text-sm font-medium">Export</h3>
            <p id="export-help" className="mt-0.5 max-w-prose text-sm text-muted-foreground">
              Downloads your projects and tools as one JSON file. MCP server settings are left out. Secrets typed
              straight into tool code or headers are included, so store the file safely.
            </p>
          </div>
          <Button
            variant="outline"
            className="shrink-0"
            onClick={handleExport}
            disabled={exportProjects.isPending}
            aria-describedby="export-help"
          >
            {exportProjects.isPending ? "Exporting" : "Export workspace"}
          </Button>
        </div>
        <div className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h3 className="text-sm font-medium">Import</h3>
              <p id="import-help" className="mt-0.5 max-w-prose text-sm text-muted-foreground">
                Adds the projects in an exported file as new projects. Your existing projects are not changed, so
                importing the same file twice creates a second copy.
              </p>
            </div>
            <Button
              variant="outline"
              className="shrink-0"
              onClick={() => fileInputRef.current?.click()}
              disabled={importProjects.isPending}
              aria-describedby="import-help"
            >
              {importProjects.isPending ? "Importing" : "Import from file"}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              aria-label="Workspace file"
              className="hidden"
              onChange={handleImportFile}
            />
          </div>
          {skipped.length ? (
            <div role="alert" className="mt-3 rounded-md bg-destructive-surface p-3 text-sm">
              <p className="font-medium">These tools were not imported</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {skipped.map((message, index) => (
                  <li key={index} className="break-words">
                    {message}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </Section>
  );
}
