import { useId, useState } from "react";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useLLMProviderMutations } from "@/domain/llmProviders";
import type { LLMProvider, Project } from "@/lib/api";
import { ModelBrowser } from "./ModelBrowser";
import { ModelRow } from "./ModelRow";
import { PinnedProjects } from "./PinnedProjects";
import { errorText, type ProviderGroup, settleAll, TIER_OPTIONS } from "./providerModel";
import { ProviderSettings } from "./ProviderSettings";
import type { ConnectionTests } from "./useConnectionTests";

interface ProviderGroupPanelProps {
  group: ProviderGroup;
  projects: Project[];
  tests: ConnectionTests;
  onAddModel: (model?: string) => void;
  onEditModel: (row: LLMProvider) => void;
  onDelete: (rows: LLMProvider[], wholeProvider: boolean) => void;
}

export function ProviderGroupPanel({ group, projects, tests, onAddModel, onEditModel, onDelete }: ProviderGroupPanelProps) {
  const id = useId();
  const { update } = useLLMProviderMutations();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [toggling, setToggling] = useState(false);
  const listedBy = group.rows.find((row) => row.is_active) ?? group.rows[0];

  const toggle = async (enabled: boolean) => {
    setToggling(true);
    try {
      await settleAll(group.rows.map((row) => update.mutateAsync({ providerId: row.provider_id, payload: { is_active: enabled } })));
      toast.success(`${group.label} is ${enabled ? "on" : "off"}`);
    } catch (error) {
      toast.error(errorText(error, `${group.label} was not changed. Try again.`));
    } finally {
      setToggling(false);
    }
  };

  const tier = TIER_OPTIONS.find((option) => option.value === group.tier)?.label ?? group.tier;
  const SettingsIcon = settingsOpen ? ChevronDown : ChevronRight;

  return (
    <article aria-labelledby={`${id}-name`} className="rounded-lg border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b px-4 py-2">
        <div className="min-w-0">
          <h3 id={`${id}-name`} className="text-sm font-semibold [overflow-wrap:anywhere]">{group.label}</h3>
          <p className="text-xs text-muted-foreground">
            {tier}, {group.rows.length} {group.rows.length === 1 ? "model" : "models"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Label htmlFor={`${id}-on`} className="flex min-h-11 items-center lg:min-h-9">
            <span className="sr-only">{group.label}: </span>
            {toggling ? "Saving..." : group.enabled ? "On" : "Off"}
          </Label>
          <Switch id={`${id}-on`} checked={group.enabled} disabled={toggling} onCheckedChange={toggle} />
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={settingsOpen}
            aria-controls={settingsOpen ? `${id}-settings` : undefined}
            aria-label={`Settings for ${group.label}`}
            onClick={() => setSettingsOpen(!settingsOpen)}
          >
            <SettingsIcon aria-hidden="true" />
            Settings
          </Button>
        </div>
      </header>

      {settingsOpen ? (
        <div id={`${id}-settings`} className="space-y-6 border-b p-4">
          <ProviderSettings group={group} />
          <PinnedProjects group={group} />
          <Button
            variant="outline"
            className="text-destructive"
            aria-label={`Delete provider ${group.label}`}
            onClick={() => onDelete(group.rows, true)}
          >
            Delete provider
          </Button>
        </div>
      ) : null}

      <ul className="divide-y">
        {group.rows.map((row) => (
          <ModelRow
            key={row.provider_id}
            row={row}
            pinned={projects.filter((project) => project.llm_config?.provider_id === row.provider_id)}
            tests={tests}
            onEdit={() => onEditModel(row)}
            onDelete={() => onDelete([row], false)}
          />
        ))}
      </ul>

      <div className="space-y-3 border-t px-4 py-2">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" aria-label={`Add model to ${group.label}`} onClick={() => onAddModel()}>
            <Plus aria-hidden="true" />
            Add model
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={browsing}
            aria-label={`Browse models offered by ${group.label}`}
            onClick={() => setBrowsing(!browsing)}
          >
            {browsing ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
            Browse models
          </Button>
        </div>
        {browsing ? <ModelBrowser key={listedBy.provider_id} providerId={listedBy.provider_id} onPick={onAddModel} /> : null}
      </div>
    </article>
  );
}
