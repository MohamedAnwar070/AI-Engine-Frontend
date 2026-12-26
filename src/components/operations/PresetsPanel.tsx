import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Section } from "@/components/layout/Section";
import { AsyncState } from "@/components/state/AsyncState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { usePromptPresetMutation, usePromptPresets } from "@/domain/intelligence";

import { errorText, plural } from "./format";
import { FormField } from "./FormField";
import { QueryRegion } from "./QueryRegion";

export function PresetsPanel({ projectId }: { projectId: string }) {
  const presets = usePromptPresets(projectId);
  const createPreset = usePromptPresetMutation(projectId);
  const [name, setName] = useState("");
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState("");
  const [errors, setErrors] = useState<{ name?: string; prompt?: string }>({});

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const found = {
      name: name.trim() ? undefined : "Enter a name.",
      prompt: prompt.trim() ? undefined : "Enter the prompt to save.",
    };
    setErrors(found);
    if (found.name || found.prompt) {
      document.getElementById(found.name ? "preset-name" : "preset-prompt")?.focus();
      return;
    }
    try {
      await createPreset.mutateAsync({
        name,
        prompt,
        test_messages: messages.split("\n").map((value) => value.trim()).filter(Boolean),
        tags: [],
      });
      toast.success("Preset saved");
      setName("");
      setPrompt("");
    } catch (error) {
      toast.error(`Could not save the preset: ${errorText(error)}`);
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <Section title="Prompt presets" description="Prompts saved for this project. Saving one does not change the project's instructions.">
        <QueryRegion
          query={presets}
          loading="Loading presets"
          errorTitle="Presets did not load"
          isEmpty={(data) => data.length === 0}
          empty={<AsyncState tone="empty" title="No presets yet" description="Fill in the new preset form to save the first one." />}
        >
          {(data) => (
            <ul className="divide-y rounded-lg border bg-card">
              {data.map((preset) => (
                <li key={preset.preset_id} className="px-4 py-3">
                  <p className="break-words text-sm font-medium">{preset.name}</p>
                  <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-sm text-muted-foreground">{preset.prompt}</p>
                  {preset.test_messages.length > 0 ? (
                    <p className="mt-1 text-xs text-muted-foreground">{plural(preset.test_messages.length, "test message")}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </QueryRegion>
      </Section>

      <Section title="New preset">
        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <FormField id="preset-name" label="Name" error={errors.name}>
            {(control) => <Input {...control} value={name} onChange={(event) => setName(event.target.value)} />}
          </FormField>
          <FormField id="preset-prompt" label="Prompt" error={errors.prompt}>
            {(control) => <Textarea {...control} rows={5} value={prompt} onChange={(event) => setPrompt(event.target.value)} />}
          </FormField>
          <FormField id="preset-messages" label="Test messages (optional)" hint="One message per line.">
            {(control) => <Textarea {...control} rows={3} value={messages} onChange={(event) => setMessages(event.target.value)} />}
          </FormField>
          <Button type="submit" disabled={createPreset.isPending}>
            {createPreset.isPending ? "Saving..." : "Save preset"}
          </Button>
        </form>
      </Section>
    </div>
  );
}
