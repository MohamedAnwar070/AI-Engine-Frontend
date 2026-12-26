import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Section } from "@/components/layout/Section";
import { AsyncState } from "@/components/state/AsyncState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useProjectTemplateMutations, useProjectTemplates } from "@/domain/intelligence";
import type { ProjectTemplate } from "@/lib/api";
import { cn } from "@/lib/utils";

import { errorText } from "./format";
import { FormField } from "./FormField";
import { QueryRegion } from "./QueryRegion";

const EMPTY_FORM = { name: "", category: "", description: "", prompt: "", tools: "[]", tests: "[]" };
type TemplateForm = typeof EMPTY_FORM;
type TemplateErrors = Partial<Record<keyof TemplateForm, string>>;

function parseArray<T>(text: string): T[] | null {
  try {
    const value: unknown = JSON.parse(text);
    return Array.isArray(value) ? (value as T[]) : null;
  } catch {
    return null;
  }
}

export function TemplatesPanel() {
  const templates = useProjectTemplates();
  const { createTemplate, updateTemplate } = useProjectTemplateMutations();
  const [selected, setSelected] = useState<{ id: string; name: string } | null>(null);
  const [form, setForm] = useState<TemplateForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<TemplateErrors>({});
  const isSaving = createTemplate.isPending || updateTemplate.isPending;

  const setField = (field: keyof TemplateForm) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [field]: event.target.value }));

  const loadTemplate = (template: ProjectTemplate) => {
    setSelected({ id: template.template_id, name: template.name });
    setErrors({});
    setForm({
      name: template.name,
      category: template.category,
      description: template.description,
      prompt: template.llm_prompt,
      tools: JSON.stringify(template.suggested_nodes, null, 2),
      tests: JSON.stringify(template.suggested_test_messages, null, 2),
    });
    // The form sits below the list on phones, so move there.
    document.getElementById("template-name")?.focus();
  };

  const resetForm = () => {
    setSelected(null);
    setErrors({});
    setForm(EMPTY_FORM);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const suggestedNodes = parseArray<Record<string, unknown>>(form.tools);
    const suggestedTests = parseArray<string>(form.tests);
    const found: TemplateErrors = {};
    if (!form.name.trim()) found.name = "Enter a name.";
    if (!form.category.trim()) found.category = "Enter a category.";
    if (!form.description.trim()) found.description = "Enter a description.";
    if (!form.prompt.trim()) found.prompt = "Enter the instructions.";
    if (!suggestedNodes) found.tools = "This must be a valid JSON list, for example [].";
    if (!suggestedTests) found.tests = 'This must be a valid JSON list, for example ["Hello"].';
    setErrors(found);
    const firstInvalid = Object.keys(found)[0];
    if (firstInvalid) {
      document.getElementById(`template-${firstInvalid}`)?.focus();
      return;
    }

    const payload = {
      name: form.name,
      category: form.category,
      description: form.description,
      llm_prompt: form.prompt,
      suggested_nodes: suggestedNodes!,
      suggested_test_messages: suggestedTests!,
    };
    try {
      if (selected) {
        await updateTemplate.mutateAsync({ templateId: selected.id, payload });
        toast.success("Template changes saved");
      } else {
        await createTemplate.mutateAsync(payload);
        toast.success("Template created");
      }
      resetForm();
    } catch (error) {
      toast.error(`Could not save the template: ${errorText(error)}`);
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Section title="Project templates" description="Starting points for new projects. Choose one to edit it.">
        <QueryRegion
          query={templates}
          loading="Loading templates"
          errorTitle="Templates did not load"
          isEmpty={(data) => data.length === 0}
          empty={<AsyncState tone="empty" title="No templates yet" description="Fill in the new template form to create the first one." />}
        >
          {(data) => (
            <ul className="divide-y overflow-hidden rounded-lg border bg-card">
              {data.map((template) => {
                const isSelected = selected?.id === template.template_id;
                return (
                  <li key={template.template_id}>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      disabled={isSaving}
                      onClick={() => loadTemplate(template)}
                      className={cn(
                        "block w-full px-4 py-3 text-left transition-colors hover:bg-accent focus-visible:-outline-offset-2",
                        isSelected && "bg-muted",
                      )}
                    >
                      <span className="block break-words text-sm font-medium">{template.name}</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {template.category}
                        {isSelected ? ", editing now" : ""}
                      </span>
                      <span className="mt-1 line-clamp-2 break-words text-sm text-muted-foreground">{template.description}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </QueryRegion>
      </Section>

      <Section title={selected ? `Edit ${selected.name}` : "New template"}>
        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="template-name" label="Name" error={errors.name}>
              {(control) => <Input {...control} value={form.name} onChange={setField("name")} />}
            </FormField>
            <FormField id="template-category" label="Category" error={errors.category}>
              {(control) => <Input {...control} value={form.category} onChange={setField("category")} />}
            </FormField>
          </div>
          <FormField id="template-description" label="Description" error={errors.description}>
            {(control) => <Textarea {...control} rows={3} value={form.description} onChange={setField("description")} />}
          </FormField>
          <FormField id="template-prompt" label="Instructions" hint="The prompt given to the model." error={errors.prompt}>
            {(control) => <Textarea {...control} rows={6} value={form.prompt} onChange={setField("prompt")} />}
          </FormField>
          <FormField id="template-tools" label="Suggested tools (JSON)" hint="A list of tool objects. Leave as [] for none." error={errors.tools}>
            {(control) => (
              <Textarea {...control} rows={6} spellCheck={false} className="font-mono" value={form.tools} onChange={setField("tools")} />
            )}
          </FormField>
          <FormField id="template-tests" label="Suggested test messages (JSON)" hint="A list of texts. Leave as [] for none." error={errors.tests}>
            {(control) => (
              <Textarea {...control} rows={4} spellCheck={false} className="font-mono" value={form.tests} onChange={setField("tests")} />
            )}
          </FormField>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Saving..." : selected ? "Save changes" : "Create template"}
            </Button>
            <Button type="button" variant="outline" disabled={isSaving} onClick={resetForm}>
              {selected ? "Stop editing" : "Clear form"}
            </Button>
          </div>
        </form>
      </Section>
    </div>
  );
}
