import { type FormEvent, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useLLMProviderMutations } from "@/domain/llmProviders";
import type { LLMProviderPayload } from "@/lib/api";
import { SelectField, TextField } from "./Field";
import { OutLink } from "./OutLink";
import { API_FORMAT_OPTIONS, type ApiFormat, AUTH_OPTIONS, type AuthType, errorText, type ProviderGroup, settleAll } from "./providerModel";

type SettingField = "base_url" | "api_key" | "auth_type" | "api_format";

function keyHintText(group: ProviderGroup): string {
  const unsetVariable = group.rows.find((row) => !row.has_api_key && row.api_key_env)?.api_key_env;
  const saved = group.keyHint
    ? `Current key: ${group.keyHint}. Enter a new one to replace it.`
    : unsetVariable
      ? `No key saved, and ${unsetVariable} is not set on the server.`
      : "No key saved.";
  return `${saved} A new key is stored encrypted and applied to every model listed for this provider.`;
}

/** Endpoint, format, auth and key. Each change is written to every model in the group. */
export function ProviderSettings({ group }: { group: ProviderGroup }) {
  const { update } = useLLMProviderMutations();
  const [baseUrl, setBaseUrl] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [authType, setAuthType] = useState<AuthType | null>(null);
  const [apiFormat, setApiFormat] = useState<ApiFormat | null>(null);
  const [saving, setSaving] = useState<SettingField | null>(null);
  const [errors, setErrors] = useState<Partial<Record<SettingField, string>>>({});

  const apply = async (field: SettingField, payload: Partial<LLMProviderPayload>, done: string) => {
    setSaving(field);
    setErrors((current) => ({ ...current, [field]: undefined }));
    try {
      await settleAll(group.rows.map((row) => update.mutateAsync({ providerId: row.provider_id, payload })));
      toast.success(done);
      return true;
    } catch (error) {
      setErrors((current) => ({ ...current, [field]: errorText(error, "Not saved. Try again.") }));
      return false;
    } finally {
      setSaving(null);
    }
  };

  const saveBaseUrl = (event: FormEvent) => {
    event.preventDefault();
    const value = (baseUrl ?? group.baseUrl).trim();
    if (!value) {
      setErrors((current) => ({ ...current, base_url: "Enter a base URL." }));
      return;
    }
    void apply("base_url", { base_url: value }, "Base URL saved");
  };

  const saveKey = async (event: FormEvent) => {
    event.preventDefault();
    if (!apiKey.trim()) {
      setErrors((current) => ({ ...current, api_key: "Enter a key first." }));
      return;
    }
    if (await apply("api_key", { api_key: apiKey.trim() }, "API key saved")) setApiKey("");
  };

  const saveAuth = async (value: AuthType) => {
    setAuthType(value);
    if (!(await apply("auth_type", { auth_type: value }, "Auth type saved"))) setAuthType(null);
  };

  const saveFormat = async (value: ApiFormat) => {
    setApiFormat(value);
    if (!(await apply("api_format", { api_format: value }, "API format saved"))) setApiFormat(null);
  };

  return (
    <div className="space-y-4">
      {group.isCustom ? (
        <form onSubmit={saveBaseUrl} noValidate>
          <TextField
            label="Base URL"
            type="url"
            value={baseUrl ?? group.baseUrl}
            onValueChange={setBaseUrl}
            placeholder="https://api.example.com/v1"
            className="font-mono"
            hint="The root only. The path for the API format below is added to it."
            error={errors.base_url}
            action={
              <Button type="submit" variant="outline" disabled={saving !== null}>
                {saving === "base_url" ? "Saving..." : "Save URL"}
              </Button>
            }
          />
        </form>
      ) : (
        <TextField label="Base URL" value={group.baseUrl || "Not available"} readOnly className="font-mono" hint="Fixed for this provider." />
      )}

      <form onSubmit={saveKey} noValidate>
        <TextField
          label="API key"
          type="password"
          autoComplete="new-password"
          value={apiKey}
          onValueChange={setApiKey}
          hint={keyHintText(group)}
          error={errors.api_key}
          action={
            <Button type="submit" variant="outline" disabled={saving !== null}>
              {saving === "api_key" ? "Saving..." : "Save key"}
            </Button>
          }
        />
      </form>

      <div className="grid gap-4 md:grid-cols-2">
        <SelectField
          label="API format"
          value={apiFormat ?? group.apiFormat}
          onValueChange={(value) => saveFormat(value as ApiFormat)}
          options={API_FORMAT_OPTIONS}
          disabled={saving !== null}
          hint={saving === "api_format" ? "Saving..." : "Saved as soon as you choose."}
          error={errors.api_format}
        />
        <SelectField
          label="Auth type"
          value={authType ?? group.authType}
          onValueChange={(value) => saveAuth(value as AuthType)}
          options={AUTH_OPTIONS}
          disabled={saving !== null}
          hint={saving === "auth_type" ? "Saving..." : "Saved as soon as you choose."}
          error={errors.auth_type}
        />
      </div>

      {group.getKeyUrl || group.docsUrl ? (
        <div className="flex flex-wrap gap-x-4">
          {group.getKeyUrl ? <OutLink href={group.getKeyUrl}>Get an API key</OutLink> : null}
          {group.docsUrl ? <OutLink href={group.docsUrl}>Provider docs</OutLink> : null}
        </div>
      ) : null}
    </div>
  );
}
