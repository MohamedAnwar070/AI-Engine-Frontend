import { useRef } from "react";
import { AlertCircle, WifiOff } from "lucide-react";

import type { PublicLinkInfo } from "@/lib/publicApi";

import { Composer } from "./Composer";
import { NewChatButton } from "./NewChatButton";
import { Transcript } from "./Transcript";
import type { usePublicChat } from "./usePublicChat";
import { useVisitorFiles } from "./useVisitorFiles";
import { useOnline, useVisibleArea } from "./useVisitorPage";
import { AttachButton, FileList } from "./VisitorFiles";

interface ChatRoomProps {
  info: PublicLinkInfo;
  chatState: ReturnType<typeof usePublicChat>;
}

export function ChatRoom({ info, chatState }: ChatRoomProps) {
  const { chat, closed, isAwaitingApproval, notice } = chatState;
  const isBusy = chatState.isBusy || chatState.isWorking;
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const visibleArea = useVisibleArea();
  const isOnline = useOnline();

  let blockedReason: string | undefined;
  if (isAwaitingApproval) blockedReason = "You can send your next message when this one has an answer.";
  else if (!isOnline) blockedReason = "You can keep typing and send when you are back online.";

  const composer = {
    fieldRef,
    value: chatState.draft,
    onChange: chatState.setDraft,
    onSend: () => void chatState.send(),
    isBusy,
    blockedReason: closed ? "Sending is off. Copy your text if you want to keep it." : blockedReason,
  };

  return (
    <div style={visibleArea} className="fixed inset-x-0 top-0 flex h-dvh flex-col bg-background">
      <header className="shrink-0 border-b bg-card pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex min-h-14 w-full max-w-2xl items-center justify-between gap-3 px-4 py-1.5">
          <h1 className="line-clamp-2 min-w-0 break-words text-base leading-snug" title={info.name}>
            {info.name}
          </h1>
          <div className="shrink-0">
            <NewChatButton
              disabled={isBusy || !!closed}
              hasMessages={chat.messages.length > 0}
              isAwaitingApproval={isAwaitingApproval}
              onNewChat={chatState.newChat}
              focusMessage={() => fieldRef.current?.focus()}
            />
          </div>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col">
        <p role="status" className="sr-only">
          {isBusy ? "Working on an answer" : chatState.announcement}
        </p>
        <Transcript
          chat={chat}
          greeting={info.greeting}
          outgoing={chatState.outgoing}
          isBusy={isBusy}
          notice={notice}
          isClosed={!!closed}
          onRetry={() => {
            // The button is about to go away, so keep focus in the page.
            fieldRef.current?.focus();
            void chatState.retry();
          }}
        />
        <div className="shrink-0 border-t bg-card pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto w-full max-w-2xl px-4 py-3">
            {closed ? (
              <p role="alert" className="mb-2 flex items-start gap-2 text-sm">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {closed === "ended"
                  ? "Your session has ended. Open this chat again from the website where you signed in."
                  : "This chat is no longer available."}
              </p>
            ) : !isOnline ? (
              <p role="status" className="mb-2 flex items-center gap-2 text-sm">
                <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                You are offline.
              </p>
            ) : null}
            {info.allow_uploads ? (
              <ComposerWithFiles chatState={chatState} composer={composer} disabled={!!closed || !isOnline} />
            ) : (
              <Composer {...composer} />
            )}
            <p className="text-xs text-muted-foreground">Answers come from an AI and can be wrong.</p>
          </div>
        </div>
      </main>
    </div>
  );
}

function ComposerWithFiles({
  chatState,
  composer,
  disabled,
}: {
  chatState: ChatRoomProps["chatState"];
  composer: Omit<Parameters<typeof Composer>[0], "tools">;
  disabled: boolean;
}) {
  const files = useVisitorFiles({
    sessionId: chatState.sessionId,
    withSession: chatState.withSession,
    onError: chatState.closeIfOver,
  });
  return (
    <>
      <FileList
        state={files}
        disabled={disabled}
        focusMessage={() => composer.fieldRef.current?.focus()}
      />
      <Composer {...composer} tools={<AttachButton onAdd={files.add} disabled={disabled} />} />
    </>
  );
}
