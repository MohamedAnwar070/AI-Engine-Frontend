import { type FormEvent, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLLMCatalog, useLLMProviderMutations } from "@/domain/llmProviders";
import type { LLMCatalogEntry, LLMProviderKey, LLMProviderPayload } from "@/lib/api";
import { SelectField, TextField } from "./Field";
import { OutLink } from "./OutLink";
import {
  API_FORMAT_OPTIONS,
  type ApiFormat,
  AUTH_OPTIONS,
  type AuthType,
  errorText,
  modelIdHint,
  PROVIDER_OPTIONS,
  type Tier,
  TIER_OPTIONS,
} from "./providerModel";

const NO_PRESET = "none";

function formFrom(preset?: LLMCatalogEntry): LLMProviderPayload {
  return {
    name: preset?.label ?? "",
    provider: (preset?.provider as LLMProviderKey) || "custom",
    // The catalog's custom entry carries a placeholder model id.
    model: preset && !preset.model.startsWith("openai/your-") ? preset.model : "",
    base_url: preset?.base_url ?? "",
    api_key_env: preset?.api_key_env ?? "",
    api_key: "",
    auth_type: "bearer",
    api_format: "chat-completions",
    default_temperature: preset?.suggested_temperature ?? 0.4,
    default_max_tokens: preset?.suggested_max_tokens ?? 1024,
    is_active: true,
    priority: 100,
    tier: preset?.tier ?? "paid",
    docs_url: preset?.docs_url ?? "",
    limits_note: preset?.limits_note ?? "",
  };
}

type FormErrors = Partial<Record<"name" | "model" | "base_url" | "form", string>>;

export function AddProviderDialog({ onClose }: { onClose: () => void }) {
  const catalogQuery = useLLMCatalog();
  const { create } = useLLMProviderMutations();
  const [presetKey, setPresetKey] = useState(NO_PRESET);
  const [form, setForm] = useState<LLMProviderPayload>(() => formFrom());
  const [errors, setErrors] = useState<FormErrors>({});

  const catalog = catalogQuery.data?.providers ?? [];
  const preset = catalog.find((entry) => entry.key === presetKey);
  const change = (patch: Partial<LLMProviderPayload>) => setForm((current) => ({ ...current, ...patch }));

  const choosePreset = (key: string) => {
    setPresetKey(key);
    setForm(formFrom(catalog.find((entry) => entry.key === key)));
    setErrors({});
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found: FormErrors = {};
    if (!form.name.trim()) found.name = "Enter a name.";
    if (!form.model.trim()) found.model = "Enter a model id.";
    if (form.provider === "custom" && !(form.base_url || "").trim()) found.base_url = "A custom endpoint needs a base URL.";
    setErrors(found);
    if (Object.keys(found).length) return;
    try {
      await create.mutateAsync(form);
      toast.success("Provider added. Test it to check the connection.");
      onClose();
    } catch (error) {
      setErrors({ form: errorText(error, "The provider was not saved. Try again.") });
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !create.isPending && onClose()}>
      <DialogContent>
        <DialogHeader className="pr-8 text-left">
          <DialogTitle>Add provider</DialogTitle>
          <DialogDescription>Start from the catalog or enter a custom endpoint. You can add more models to it later.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="min-w-0 space-y-4">
          <SelectField
            label="Start from"
            value={presetKey}
            onValueChange={choosePreset}
            options={[
              { value: NO_PRESET, label: "Blank custom endpoint" },
              ...catalog.map((entry) => ({ value: entry.key, label: entry.label })),
            ]}
            hint={catalogQuery.isLoading ? "Loading the catalog..." : "Choosing one replaces the fields below."}
          />
          {catalogQuery.isError && !catalogQuery.data ? (
            <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
              <p>The catalog did not load. You can still enter a provider by hand.</p>
              <Button type="button" size="sm" variant="outline" disabled={catalogQuery.isFetching} onClick={() => catalogQuery.refetch()}>
                {catalogQuery.isFetching ? "Loading..." : "Retry"}
              </Button>
            </div>
          ) : null}
          {preset?.limits_note ? <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{preset.limits_note}</p> : null}

          <TextField label="Name" value={form.name} onValueChange={(name) => change({ name })} error={errors.name} autoComplete="off" />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Provider"
              value={form.provider}
              onValueChange={(value) => change({ provider: value as LLMProviderKey })}
              options={PROVIDER_OPTIONS}
            />
            <SelectField label="Tier" value={form.tier ?? "paid"} onValueChange={(value) => change({ tier: value as Tier })} options={TIER_OPTIONS} />
          </div>
          <TextField
            label="Model id"
            value={form.model}
            onValueChange={(model) => change({ model })}
            hint={modelIdHint(form.provider)}
            error={errors.model}
            className="font-mono"
            autoComplete="off"
          />
          <TextField
            label={form.provider === "custom" ? "Base URL" : "Base URL (optional)"}
            type="url"
            value={form.base_url ?? ""}
            onValueChange={(base_url) => change({ base_url })}
            placeholder="https://api.example.com/v1"
            hint="The root only, without the path for the API format."
            error={errors.base_url}
            className="font-mono"
          />
          <TextField
            label="API key"
            type="password"
            autoComplete="new-password"
            value={form.api_key ?? ""}
            onValueChange={(api_key) => change({ api_key })}
            hint="Stored encrypted. Leave empty to use the environment variable below."
          />
          {preset?.get_key_url ? <OutLink href={preset.get_key_url}>Get an API key</OutLink> : null}
          <TextField
            label="API key environment variable (optional)"
            value={form.api_key_env ?? ""}
            onValueChange={(api_key_env) => change({ api_key_env })}
            hint="Name of a variable set on the server."
            className="font-mono"
            autoComplete="off"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="API format"
              value={form.api_format ?? "chat-completions"}
              onValueChange={(value) => change({ api_format: value as ApiFormat })}
              options={API_FORMAT_OPTIONS}
            />
            <SelectField
              label="Auth type"
              value={form.auth_type ?? "bearer"}
              onValueChange={(value) => change({ auth_type: value as AuthType })}
              options={AUTH_OPTIONS}
            />
          </div>
          {errors.form ? <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">{errors.form}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={create.isPending} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={create.isPending}>{create.isPending ? "Saving..." : "Save provider"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
