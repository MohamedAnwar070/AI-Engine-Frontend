import { type FormEvent, useId, useState } from "react";

import { FormField } from "@/components/projects/FormField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { shareLinkAddress } from "@/domain/share";
import { api, type ShareLink } from "@/lib/api";

/** Opens a signed link the way one of the customer's users would see it. */
export function TryLinkDialog({ link, onClose }: { link: ShareLink; onClose: () => void }) {
  const id = useId();
  const [userId, setUserId] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [idError, setIdError] = useState<string>();
  const [failure, setFailure] = useState<string | null>(null);
  const [blockedUrl, setBlockedUrl] = useState<string | null>(null);
  const [isOpening, setIsOpening] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!userId.trim()) {
      setIdError("Enter a user id.");
      document.getElementById(`${id}-user`)?.focus();
      return;
    }
    setFailure(null);
    setBlockedUrl(null);
    setIsOpening(true);
    // Opened during the click, because browsers block tabs opened after a wait.
    const tab = window.open("", "_blank");
    try {
      const { user_token } = await api.createShareLinkTestUser(link.link_id, {
        id: userId.trim(),
        name: name.trim(),
        email: email.trim(),
        token: token.trim(),
      });
      const url = `${shareLinkAddress(link)}#token=${user_token}`;
      if (tab) {
        tab.opener = null;
        tab.location.replace(url);
        onClose();
      } else {
        setBlockedUrl(url);
      }
    } catch (error) {
      tab?.close();
      setFailure(error instanceof Error && error.message ? error.message : "The chat could not be opened. Try again.");
    } finally {
      setIsOpening(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isOpening && onClose()}>
      <DialogContent>
        <DialogHeader className="min-w-0 pr-8 text-left">
          <DialogTitle>Try it as a user</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            Opens {link.name} in a new tab as the user you enter. The sign-in lasts 30 minutes. Tools call your real API
            as this user, and messages count towards the limits.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="min-w-0 space-y-4">
          <FormField id={`${id}-user`} label="User id" hint="The id your own system uses for this person." error={idError}>
            {(control) => (
              <Input
                {...control}
                aria-required
                maxLength={200}
                value={userId}
                onChange={(event) => {
                  setUserId(event.target.value);
                  setIdError(undefined);
                }}
                autoComplete="off"
                spellCheck={false}
                className="font-mono"
              />
            )}
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id={`${id}-name`} label="Name" optional>
              {(control) => (
                <Input {...control} maxLength={200} value={name} onChange={(event) => setName(event.target.value)} autoComplete="off" />
              )}
            </FormField>
            <FormField id={`${id}-email`} label="Email" optional>
              {(control) => (
                <Input
                  {...control}
                  type="email"
                  maxLength={320}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="off"
                />
              )}
            </FormField>
          </div>
          <FormField
            id={`${id}-token`}
            label="Their API token"
            optional
            hint={
              <>
                Needed only if your tools use <code className="font-mono">{"{{user.token}}"}</code>. Enter the token
                itself, without "Bearer".
              </>
            }
          >
            {(control) => (
              <Input
                {...control}
                type="password"
                maxLength={8000}
                value={token}
                onChange={(event) => setToken(event.target.value)}
                autoComplete="new-password"
              />
            )}
          </FormField>
          {failure ? (
            <p role="alert" className="text-sm text-destructive [overflow-wrap:anywhere]">
              {failure}
            </p>
          ) : null}
          {blockedUrl ? (
            <p role="alert" className="text-sm">
              Your browser blocked the new tab.{" "}
              <a href={blockedUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:no-underline">
                Open the chat
              </a>
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isOpening} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isOpening}>
              {isOpening ? "Opening..." : "Open chat"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
