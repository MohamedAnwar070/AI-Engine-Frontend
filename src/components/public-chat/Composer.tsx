import { type FormEvent, type KeyboardEvent, type ReactNode, type RefObject, useLayoutEffect } from "react";
import { ArrowUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { MAX_MESSAGE_LENGTH } from "./usePublicChat";

interface ComposerProps {
  fieldRef: RefObject<HTMLTextAreaElement>;
  value: string;
  onChange: (text: string) => void;
  onSend: () => void;
  isBusy: boolean;
  /** Why sending is not possible now. Typing still works, so nothing typed is lost. */
  blockedReason?: string;
  /** Shown beside the label, for example the attach button. */
  tools?: ReactNode;
}

export function Composer({ fieldRef, value, onChange, onSend, isBusy, blockedReason, tools }: ComposerProps) {
  const length = value.trim().length;
  const isTooLong = length > MAX_MESSAGE_LENGTH;
  const canSend = !isBusy && !blockedReason && !isTooLong;

  // Grows with the text up to the maximum height set in CSS.
  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight + 2}px`;
  }, [fieldRef, value]);

  const submit = () => {
    fieldRef.current?.focus();
    if (canSend && length > 0) onSend();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // On a touch keyboard, Enter is the only way to add a line.
    const isTouch = window.matchMedia("(pointer: coarse)").matches;
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || isTouch) return;
    event.preventDefault();
    submit();
  };

  const hint = isTooLong
    ? `Shorten your message: ${length} of ${MAX_MESSAGE_LENGTH} characters used.`
    : blockedReason;

  return (
    <form onSubmit={handleSubmit}>
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3">
        <Label htmlFor="visitor-message">Your message</Label>
        {tools}
      </div>
      <div className="flex items-end gap-2">
        <Textarea
          ref={fieldRef}
          id="visitor-message"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
          aria-invalid={isTooLong}
          aria-describedby="visitor-message-hint"
          className="max-h-32 min-h-11 min-w-0 flex-1 resize-none py-2.5"
        />
        <Button
          type="submit"
          size="icon"
          disabled={!canSend}
          aria-label={isBusy ? "Waiting for the answer" : "Send message"}
          className="lg:h-11 lg:w-11"
        >
          <ArrowUp aria-hidden="true" />
        </Button>
      </div>
      <p id="visitor-message-hint" role="status" className={isTooLong ? "mt-1.5 text-sm text-destructive" : "mt-1.5 text-sm"}>
        {hint}
      </p>
    </form>
  );
}
