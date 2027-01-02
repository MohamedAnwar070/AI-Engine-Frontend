import { useEffect } from "react";
import { useParams } from "react-router-dom";

import { ChatRoom } from "@/components/public-chat/ChatRoom";
import { usePublicChat } from "@/components/public-chat/usePublicChat";
import { usePageTitle, useSystemAppearance } from "@/components/public-chat/useVisitorPage";
import { Button } from "@/components/ui/button";

function Message({ title, text, onRetry }: { title: string; text?: string; onRetry?: () => void }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-8">
      <div role="status" className="w-full max-w-md space-y-3">
        <h1 className="break-words text-xl">{title}</h1>
        {text ? <p className="text-base text-muted-foreground">{text}</p> : null}
        {onRetry ? (
          <Button type="button" onClick={onRetry}>
            Try again
          </Button>
        ) : null}
      </div>
    </main>
  );
}

/** The page a customer's users see. It runs outside sign-in and never touches the admin session. */
export default function PublicChat() {
  const { slug = "" } = useParams();
  const chatState = usePublicChat(slug);
  const { phase, info, attempt, restart } = chatState;
  useSystemAppearance();
  usePageTitle(phase.kind === "unavailable" ? "Chat not available" : info?.name ?? "Chat");

  const hasFailed = phase.kind === "failed";
  useEffect(() => {
    if (!hasFailed) return;
    window.addEventListener("online", restart);
    return () => window.removeEventListener("online", restart);
  }, [hasFailed, restart]);

  if (phase.kind === "open" && info) return <ChatRoom key={attempt} info={info} chatState={chatState} />;
  if (phase.kind === "unavailable") {
    return (
      <Message
        title="This chat is not available"
        text="The link may have been switched off or typed wrong. Ask the person who sent it to you for a new one."
      />
    );
  }
  if (phase.kind === "sign-in") {
    return <Message title={info?.name ?? "Sign in first"} text="Open this chat from the website where you signed in." />;
  }
  if (phase.kind === "failed") {
    return <Message title="Could not open the chat" text={phase.message} onRetry={restart} />;
  }
  return <Message title={info?.name ?? "Chat"} text="Loading the chat" />;
}
