import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import type { PublicChatState, PublicMessage, PublicSource } from "@/lib/publicApi";
import { cn } from "@/lib/utils";

import { PlainText } from "./PlainText";

const describeSource = ({ filename, page }: PublicSource) =>
  page === null || page === undefined ? `Source: ${filename}` : `Source: ${filename}, page ${page}`;

function Message({ role, content, sources = [] }: Pick<PublicMessage, "role" | "content"> & { sources?: PublicSource[] }) {
  const isUser = role === "user";
  return (
    <li className={cn("min-w-0 text-base leading-relaxed", isUser && "ml-auto w-fit max-w-[85%] rounded-lg bg-secondary px-4 py-2.5")}>
      <span className="sr-only">{isUser ? "You: " : "Assistant: "}</span>
      <PlainText text={content} isAnswer={!isUser} />
      {sources.length > 0 ? (
        <ul className="mt-2 space-y-0.5 text-sm text-muted-foreground">
          {sources.map((source) => (
            <li key={`${source.filename}-${source.page}`} className="break-words">
              {describeSource(source)}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

interface TranscriptProps {
  chat: PublicChatState;
  greeting: string;
  /** A message on its way, shown before the server has it. */
  outgoing: string | null;
  isBusy: boolean;
  notice: string | null;
  isClosed: boolean;
  onRetry: () => void;
}

export function Transcript({ chat, greeting, outgoing, isBusy, notice, isClosed, onRetry }: TranscriptProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const count = chat.messages.length + (outgoing ? 1 : 0);
  const showRetry = chat.status === "unfinished" && !isBusy && !isClosed;

  // Shows the newest message from its first line, so a long answer is not opened at its end.
  useEffect(() => {
    const scroller = scrollerRef.current;
    const newest = listRef.current?.lastElementChild as HTMLElement | null;
    if (scroller && newest) scroller.scrollTop = newest.offsetTop - 16;
  }, [count, isBusy, notice, showRetry]);

  return (
    <div
      ref={scrollerRef}
      role="region"
      aria-label="Conversation"
      tabIndex={0}
      className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain focus-visible:-outline-offset-2"
    >
      <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-6">
        <ol ref={listRef} className="space-y-6">
          {count === 0 && greeting ? <Message role="assistant" content={greeting} /> : null}
          {chat.messages.map((message, index) => (
            <Message key={`${message.timestamp}-${index}`} {...message} />
          ))}
          {outgoing ? <Message role="user" content={outgoing} /> : null}
        </ol>
        {isBusy ? <p className="text-sm text-muted-foreground">Working on an answer</p> : null}
        {showRetry ? (
          <div className="space-y-2">
            <p role="status" className="text-sm text-muted-foreground">
              {notice ?? "This message has no answer yet."}
            </p>
            <Button type="button" variant="outline" onClick={onRetry}>
              Try again
            </Button>
          </div>
        ) : notice ? (
          <p role="status" className="rounded-md border bg-card px-4 py-3 text-sm">
            {notice}
          </p>
        ) : null}
      </div>
    </div>
  );
}
