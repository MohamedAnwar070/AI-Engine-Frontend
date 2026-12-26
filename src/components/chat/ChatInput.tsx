import { type KeyboardEvent, useId, useRef, useState } from "react";
import { Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface ChatInputProps {
  /** A rejected promise puts the text back in the field so it can be sent again. */
  onSend: (message: string) => Promise<unknown> | void;
  isLoading?: boolean;
  /** Why sending is blocked, shown in place of the keyboard hint. */
  blockedReason?: string;
  placeholder?: string;
}

export function ChatInput({ onSend, isLoading, blockedReason, placeholder }: ChatInputProps) {
  const [message, setMessage] = useState("");
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const blocked = isLoading || !!blockedReason;

  const handleSend = async () => {
    if (blocked) return;
    fieldRef.current?.focus();
    const text = message.trim();
    if (!text) return;
    setMessage("");
    try {
      await onSend(text);
    } catch {
      setMessage((current) => current || text);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void handleSend();
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void handleSend();
      }}
      className="shrink-0 space-y-1.5 border-t p-3 sm:p-4"
    >
      <Label htmlFor={id}>Message</Label>
      <div className="flex items-end gap-2">
        <Textarea
          ref={fieldRef}
          id={id}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-describedby={`${id}-hint`}
          className="max-h-32 min-h-11 min-w-0 flex-1 resize-none"
          rows={2}
        />
        <Button type="submit" size="icon" disabled={blocked} aria-label={isLoading ? "Sending message" : "Send message"}>
          <Send aria-hidden="true" />
        </Button>
      </div>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {blockedReason || "Enter sends. Shift + Enter adds a line."}
      </p>
    </form>
  );
}
