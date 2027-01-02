import { type FormEvent, useId, useState } from "react";

import { FormField } from "@/components/projects/FormField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { NEW_LINK, toLinkPayload } from "@/domain/share";
import type { ShareLink, ShareLinkAccess, ShareLinkLimits, ShareLinkPayload } from "@/lib/api";
import { parseServerTime } from "@/lib/time";

const ACCESS_OPTIONS: Array<{ value: ShareLinkAccess; label: string; help: string }> = [
  {
    value: "anyone",
    label: "Anyone with the link",
    help: "No sign-in. Good for general questions and documents. Tools that need to know the user do not work here.",
  },
  {
    value: "signed",
    label: "Only users my website has signed in",
    help: "Your server signs a short-lived token for each user, so tools can use that user's own id and access.",
  },
];

const LIMITS: Array<{ key: keyof ShareLinkLimits; label: string; hint: string; max: number }> = [
  { key: "messages_per_minute", label: "Messages per minute", hint: "For one person. Stops very fast sending.", max: 60 },
  { key: "messages_per_visitor_per_day", label: "Messages per person per day", hint: "For one person, counted by UTC day.", max: 5000 },
  { key: "messages_per_day", label: "Messages per day in total", hint: "For everyone together. This caps what the link can cost.", max: 100000 },
  { key: "files_per_visitor", label: "Files per person", hint: "How many files one person can keep at a time.", max: 50 },
];

type Errors = Partial<Record<"name" | "greeting" | "expires" | keyof ShareLinkLimits, string>>;

/** The day the link ends, as the date field shows it in local time. */
function toDateInput(value: string | null): string {
  if (!value) return "";
  const date = parseServerTime(value);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

interface LinkFormDialogProps {
  /** The link being edited. Leave out to create one. */
  link?: ShareLink;
  onSave: (payload: ShareLinkPayload) => Promise<unknown>;
  onClose: () => void;
}

export function LinkFormDialog({ link, onSave, onClose }: LinkFormDialogProps) {
  const id = useId();
  const [form, setForm] = useState<ShareLinkPayload>(() => (link ? toLinkPayload(link) : NEW_LINK));
  const [limits, setLimits] = useState(
    () => Object.fromEntries(LIMITS.map(({ key }) => [key, String(form.limits[key])])) as Record<keyof ShareLinkLimits, string>,
  );
  const savedDate = toDateInput(form.expires_at);
  const [endDate, setEndDate] = useState(savedDate);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const change = (changes: Partial<ShareLinkPayload>) => setForm((current) => ({ ...current, ...changes }));
  const accessChanged = !!link && link.access !== form.access;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found: Errors = {};
    if (!form.name.trim()) found.name = "Enter a name.";
    if (form.name.trim().length > 100) found.name = "Use 100 characters or fewer.";
    if (form.greeting.length > 500) found.greeting = "Use 500 characters or fewer.";
    for (const { key, max } of LIMITS) {
      const value = Number(limits[key]);
      if (!limits[key].trim() || !Number.isInteger(value) || value < 1 || value > max) {
        found[key] = `Enter a whole number from 1 to ${max.toLocaleString("en-US")}.`;
      }
    }
    // The link works until the end of the chosen day, in the time zone of the person choosing it.
    const endsAt = endDate ? new Date(`${endDate}T23:59:59`) : null;
    if (endsAt && endDate !== savedDate && !(endsAt.getTime() > Date.now())) {
      found.expires = "Choose today or a later day.";
    }
    setErrors(found);
    const firstInvalid = ["name", "greeting", ...LIMITS.map(({ key }) => key), "expires"].find((key) => found[key as keyof Errors]);
    if (firstInvalid) {
      document.getElementById(`${id}-${firstInvalid}`)?.focus();
      return;
    }

    setFailure(null);
    setIsSaving(true);
    try {
      await onSave({
        ...form,
        name: form.name.trim(),
        expires_at: endDate === savedDate ? form.expires_at : (endsAt?.toISOString() ?? null),
        limits: Object.fromEntries(LIMITS.map(({ key }) => [key, Number(limits[key])])) as unknown as ShareLinkLimits,
      });
    } catch (error) {
      setFailure(error instanceof Error && error.message ? error.message : "The link was not saved. Try again.");
      setIsSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isSaving && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle>{link ? "Edit link" : "New link"}</DialogTitle>
          <DialogDescription>
            People who open the link see only a chat with this project. They cannot see its prompt, tools or settings.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="min-w-0 space-y-6">
          <div className="space-y-4">
            <FormField id={`${id}-name`} label="Name" hint="Visitors see this as the title of the chat." error={errors.name}>
              {(control) => (
                <Input
                  {...control}
                  aria-required
                  value={form.name}
                  onChange={(event) => change({ name: event.target.value })}
                  placeholder="Order help"
                  autoComplete="off"
                />
              )}
            </FormField>
            <FormField id={`${id}-greeting`} label="Greeting" optional hint="The first line of the chat." error={errors.greeting}>
              {(control) => (
                <Textarea {...control} rows={2} value={form.greeting} onChange={(event) => change({ greeting: event.target.value })} />
              )}
            </FormField>
          </div>

          <fieldset className="min-w-0 space-y-2">
            <legend className="text-sm font-medium">Who can use it</legend>
            <RadioGroup
              value={form.access}
              onValueChange={(access) => change({ access: access as ShareLinkAccess })}
              aria-label="Who can use it"
            >
              {ACCESS_OPTIONS.map((option) => (
                <div key={option.value} className="flex items-start gap-3">
                  <RadioGroupItem
                    id={`${id}-${option.value}`}
                    value={option.value}
                    aria-describedby={`${id}-${option.value}-help`}
                    className="mt-3.5 shrink-0 lg:mt-1"
                  />
                  <div>
                    <Label htmlFor={`${id}-${option.value}`} className="flex min-h-11 items-center leading-normal lg:min-h-6">
                      {option.label}
                    </Label>
                    <p id={`${id}-${option.value}-help`} className="text-xs text-muted-foreground">
                      {option.help}
                    </p>
                  </div>
                </div>
              ))}
            </RadioGroup>
            {accessChanged ? (
              <p role="status" className="text-sm">
                Changing this ends every open chat session on this link.
              </p>
            ) : null}
          </fieldset>

          <div className="flex items-start gap-3">
            <Checkbox
              id={`${id}-uploads`}
              checked={form.allow_uploads}
              onCheckedChange={(checked) => change({ allow_uploads: checked === true })}
              aria-describedby={`${id}-uploads-help`}
              className="mt-3.5 lg:mt-1"
            />
            <div>
              <Label htmlFor={`${id}-uploads`} className="flex min-h-11 items-center leading-normal lg:min-h-6">
                Allow file uploads
              </Label>
              <p id={`${id}-uploads-help`} className="text-xs text-muted-foreground">
                People can add their own PDF, DOCX, TXT, MD or CSV files and ask about them. Each person's files are used
                only in their own chat.
              </p>
            </div>
          </div>

          <fieldset className="min-w-0 space-y-3">
            <legend className="text-sm font-medium">Limits</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              {LIMITS.map(({ key, label, hint, max }) => (
                <FormField key={key} id={`${id}-${key}`} label={label} hint={hint} error={errors[key]}>
                  {(control) => (
                    <Input
                      {...control}
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={max}
                      value={limits[key]}
                      onChange={(event) => setLimits((current) => ({ ...current, [key]: event.target.value }))}
                    />
                  )}
                </FormField>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Uploads count per day too: one person can add up to three times "Files per person", and everyone together up
              to "Messages per day in total".
            </p>
          </fieldset>

          <FormField
            id={`${id}-expires`}
            label="End date"
            optional
            hint="The link stops working after this day, in your time zone. Leave empty to keep it open."
            error={errors.expires}
          >
            {(control) => (
              <Input {...control} type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className="sm:max-w-52" />
            )}
          </FormField>

          {failure ? (
            <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">
              {failure}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSaving} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? (link ? "Saving..." : "Creating...") : link ? "Save changes" : "Create link"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
