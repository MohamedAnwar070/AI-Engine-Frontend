import { useRef, useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

interface NewChatButtonProps {
  disabled: boolean;
  hasMessages: boolean;
  isAwaitingApproval: boolean;
  onNewChat: () => void;
  focusMessage: () => void;
}

export function NewChatButton({ disabled, hasMessages, isAwaitingApproval, onNewChat, focusMessage }: NewChatButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const confirmed = useRef(false);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() => {
          confirmed.current = false;
          if (hasMessages) setIsOpen(true);
          else focusMessage();
        }}
      >
        New chat
      </Button>
      <AlertDialog open={isOpen} onOpenChange={setIsOpen}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            if (!confirmed.current) return;
            event.preventDefault();
            focusMessage();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Start a new chat?</AlertDialogTitle>
            <AlertDialogDescription>
              {isAwaitingApproval
                ? "The answer you are waiting for will not appear in the new chat, and you cannot come back to this one."
                : "The messages on this page will be cleared, and you cannot come back to them after you send a new one."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep this chat</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                confirmed.current = true;
                onNewChat();
              }}
            >
              Start new chat
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
