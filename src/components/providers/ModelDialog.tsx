import { type FormEvent, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLLMProviderMutations } from "@/domain/llmProviders";
import type { LLMProvider, LLMProviderKey } from "@/lib/api";
import { TextField } from "./Field";
import { errorText, modelIdHint, needsKey, type ProviderGroup } from "./providerModel";

interface ModelDialogProps {
  group: ProviderGroup;
  /** The model being edited. Leave out to add one. */
  row?: LLMProvider;
  initialModel?: string;
  onClose: () => void;
}

type FormErrors = Partial<Record<"model" | "temperature" | "maxTokens" | "priority" | "context" | "form", string>>;

function inRange(text: string, min: number, max: number, whole: boolean): boolean {
  const value = Number(text);
  return text.trim() !== "" && Number.isFinite(value) && value >= min && value <= max && (!whole || Number.isInteger(value));
}

export function ModelDialog({ group, row, initialModel = "", onClose }: ModelDialogProps) {
  const { create, update } = useLLMProviderMutations();
  const [model, setModel] = useState(row?.model ?? initialModel);
  const [temperature, setTemperature] = useState(String(row?.default_temperature ?? 0.4));
  const [maxTokens, setMaxTokens] = useState(String(row?.default_max_tokens ?? 1024));
  const [priority, setPriority] = useState(String(row?.priority ?? 100));
  const [context, setContext] = useState(row?.limits?.context_window ? String(row.limits.context_window) : "");
  const [errors, setErrors] = useState<FormErrors>({});
  const keySource = group.rows.find((item) => item.has_api_key);
  const saving = create.isPending || update.isPending;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found: FormErrors = {};
    if (!model.trim()) found.model = "Enter a model id.";
    if (!inRange(temperature, 0, 2, false)) found.temperature = "Enter a number from 0 to 2.";
    if (!inRange(maxTokens, 1, 128000, true)) found.maxTokens = "Enter a whole number from 1 to 128000.";
    if (!inRange(priority, 0, 10000, true)) found.priority = "Enter a whole number from 0 to 10000.";
    if (context.trim() && !inRange(context, 1, Number.MAX_SAFE_INTEGER, true)) {
      found.context = "Enter a whole number above 0, or leave it empty.";
    }
    setErrors(found);
    if (Object.keys(found).length) return;

    const contextWindow = context.trim() ? Number(context) : null;
    const shared = {
      model: model.trim(),
      default_temperature: Number(temperature),
      default_max_tokens: Number(maxTokens),
      priority: Number(priority),
    };
    try {
      if (row) {
        await update.mutateAsync({
          providerId: row.provider_id,
          payload: { ...shared, limits: { ...(row.limits || {}), context_window: contextWindow } },
        });
        toast.success("Model saved");
      } else {
        // The server reuses a key only for the same provider and address, so both come from the row that has it.
        const source = keySource ?? group.rows[0];
        const created = await create.mutateAsync({
          ...shared,
          name: `${group.label}: ${shared.model}`,
          provider: group.provider as LLMProviderKey,
          base_url: source.base_url,
          api_key_env: source.api_key_env,
          ...(keySource ? { copy_key_from: keySource.provider_id } : {}),
          auth_type: group.authType,
          auth_header: source.auth_header,
          auth_query_param: source.auth_query_param,
          api_format: group.apiFormat,
          tier: group.tier,
          limits_note: "",
          ...(contextWindow ? { limits: { context_window: contextWindow } } : {}),
        });
        if (needsKey(created)) {
          toast.warning(`Model added, but it has no API key. Enter one in the settings for ${group.label}.`);
        } else {
          toast.success("Model added");
        }
      }
      onClose();
    } catch (error) {
      setErrors({ form: errorText(error, "The model was not saved. Try again.") });
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent>
        <DialogHeader className="min-w-0 pr-8 text-left">
          <DialogTitle>{row ? "Edit model" : "Add model"}</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            {row
              ? `Changes apply to this model in ${group.label}.`
              : `Uses the endpoint, auth type${keySource ? " and API key" : ""} of ${group.label}.${
                  keySource || group.authType === "none" ? "" : " No API key is saved there yet, so add one in its settings."
                }`}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="min-w-0 space-y-4">
          <TextField
            label="Model id"
            value={model}
            onValueChange={setModel}
            hint={modelIdHint(group.provider)}
            error={errors.model}
            className="font-mono"
            autoComplete="off"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Temperature" type="number" step="0.1" min={0} max={2} value={temperature} onValueChange={setTemperature} error={errors.temperature} />
            <TextField label="Max output tokens" type="number" min={1} max={128000} value={maxTokens} onValueChange={setMaxTokens} error={errors.maxTokens} />
            <TextField label="Priority" type="number" min={0} max={10000} value={priority} onValueChange={setPriority} hint="Lower numbers are tried first." error={errors.priority} />
            <TextField label="Context window (optional)" inputMode="numeric" value={context} onValueChange={setContext} placeholder="200000" hint="In tokens." error={errors.context} />
          </div>
          {errors.form ? <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">{errors.form}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : row ? "Save changes" : "Add model"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
