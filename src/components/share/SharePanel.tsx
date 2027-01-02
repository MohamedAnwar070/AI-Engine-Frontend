import { useId, useState } from "react";
import { toast } from "sonner";

import { Section } from "@/components/layout/Section";
import { CopyButton } from "@/components/share/CodeBlock";
import { ConfirmDialog } from "@/components/share/ConfirmDialog";
import { ConnectLinkDialog } from "@/components/share/ConnectLinkDialog";
import { GraphModeNotice } from "@/components/share/GraphModeNotice";
import { LinkFormDialog } from "@/components/share/LinkFormDialog";
import { TryLinkDialog } from "@/components/share/TryLinkDialog";
import { AsyncState } from "@/components/state/AsyncState";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { hasEnded, shareLinkAddress, toLinkPayload, useShareLinkMutations, useShareLinks } from "@/domain/share";
import type { ShareLink, ShareLinkPayload } from "@/lib/api";
import { parseServerTime } from "@/lib/time";

type OpenDialog =
  | { kind: "create" }
  | { kind: "edit" | "try" | "delete" | "replace"; link: ShareLink }
  | { kind: "connect"; link: ShareLink; secret?: string };

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;

const isLocalAddress = () => ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);

export function SharePanel({ projectId, isGraph }: { projectId: string; isGraph: boolean }) {
  const linksQuery = useShareLinks(projectId);
  const { createLink, updateLink, deleteLink, replaceSecret } = useShareLinkMutations(projectId);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const links = linksQuery.data;
  const close = () => setDialog(null);

  const save = async (payload: ShareLinkPayload, link?: ShareLink) => {
    if (!link) {
      const created = await createLink.mutateAsync(payload);
      if (payload.access === "signed") {
        setDialog({ kind: "connect", link: created.link, secret: created.signing_secret });
      } else {
        close();
      }
      toast.success("Link created");
      return;
    }
    const updated = await updateLink.mutateAsync({ linkId: link.link_id, payload });
    toast.success("Changes saved");
    // The secret of a link that was open to anyone has never been shown.
    if (payload.access === "signed" && link.access !== "signed") setDialog({ kind: "replace", link: updated });
    else close();
  };

  return (
    <Section
      title="Share links"
      description="Give people a page with only a chat. They need no account here."
      actions={isGraph ? <Button onClick={() => setDialog({ kind: "create" })}>New link</Button> : undefined}
    >
      <div className="space-y-4">
        {isGraph ? null : (
          <GraphModeNotice projectId={projectId} title="Sharing needs Graph mode">
            This project uses Classic mode. Only Graph mode knows who the visitor is and waits for approval before a
            tool changes something, so links work only there.
          </GraphModeNotice>
        )}

        {linksQuery.isLoading ? (
          <p role="status" className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
            Loading links...
          </p>
        ) : !links ? (
          <AsyncState
            title="Links could not be loaded"
            description={errorText(linksQuery.error, "The request failed.")}
            actionLabel="Retry"
            onAction={() => linksQuery.refetch()}
          />
        ) : links.length ? (
          <>
            {linksQuery.isError ? (
              <p role="status" className="text-sm">
                The latest refresh failed, so this list may be out of date.
              </p>
            ) : null}
            {isLocalAddress() ? (
              <p className="text-sm text-muted-foreground">
                These addresses start with {window.location.hostname}, so they open only on this computer. Open Perfect
                Engine at its public address to copy links for other people.
              </p>
            ) : null}
            <ul className="divide-y rounded-lg border bg-card">
              {links.map((link) => (
                <LinkRow
                  key={link.link_id}
                  link={link}
                  isGraph={isGraph}
                  onToggle={(enabled) =>
                    updateLink.mutateAsync({ linkId: link.link_id, payload: { ...toLinkPayload(link), enabled } })
                  }
                  onOpenDialog={(kind) => setDialog({ kind, link })}
                />
              ))}
            </ul>
          </>
        ) : isGraph ? (
          <AsyncState
            tone="empty"
            title="No links yet"
            description="Create a link and send its address to the people who should use this assistant."
          />
        ) : null}
      </div>

      {dialog?.kind === "create" ? <LinkFormDialog onSave={(payload) => save(payload)} onClose={close} /> : null}
      {dialog?.kind === "edit" ? (
        <LinkFormDialog link={dialog.link} onSave={(payload) => save(payload, dialog.link)} onClose={close} />
      ) : null}
      {dialog?.kind === "try" ? <TryLinkDialog link={dialog.link} onClose={close} /> : null}
      {dialog?.kind === "connect" ? (
        <ConnectLinkDialog
          key={dialog.secret ?? "saved"}
          link={dialog.link}
          secret={dialog.secret}
          onReplaceSecret={() => setDialog({ kind: "replace", link: dialog.link })}
          onClose={close}
        />
      ) : null}
      {dialog?.kind === "delete" ? (
        <ConfirmDialog
          title={`Delete link ${dialog.link.name}?`}
          description={
            <p>
              The address stops working at once, also for people who are chatting now. The files its visitors added and
              their saved identities are deleted too. The conversations stay in this project. You cannot undo this, and a
              new link gets a different address.
            </p>
          }
          confirmLabel="Delete link"
          pendingLabel="Deleting..."
          onConfirm={async () => {
            await deleteLink.mutateAsync(dialog.link.link_id);
            toast.success("Link deleted");
          }}
          onClose={close}
        />
      ) : null}
      {dialog?.kind === "replace" ? (
        <ConfirmDialog
          title={`Create a new secret for ${dialog.link.name}?`}
          description={
            <p>
              The current secret stops working and everyone who uses this link is signed out. They can come back once
              your server uses the new secret.
            </p>
          }
          confirmLabel="Replace secret"
          pendingLabel="Replacing..."
          onConfirm={async () => {
            const { link, signing_secret } = await replaceSecret.mutateAsync(dialog.link.link_id);
            setDialog({ kind: "connect", link, secret: signing_secret });
          }}
          // Runs after a successful replace too, where the new secret must stay on screen.
          onClose={() => setDialog((current) => (current?.kind === "replace" ? null : current))}
        />
      ) : null}
    </Section>
  );
}

interface LinkRowProps {
  link: ShareLink;
  isGraph: boolean;
  onToggle: (enabled: boolean) => Promise<unknown>;
  onOpenDialog: (kind: "edit" | "try" | "delete" | "replace" | "connect") => void;
}

function LinkRow({ link, isGraph, onToggle, onOpenDialog }: LinkRowProps) {
  const id = useId();
  const [isToggling, setIsToggling] = useState(false);
  const address = shareLinkAddress(link);
  const ended = hasEnded(link);
  const isSigned = link.access === "signed";

  const toggle = async (enabled: boolean) => {
    setIsToggling(true);
    try {
      await onToggle(enabled);
    } catch (error) {
      toast.error(errorText(error, "The link was not changed. Try again."));
    } finally {
      setIsToggling(false);
    }
  };

  return (
    <li className="space-y-3 p-4">
      <div className="flex items-center justify-between gap-4">
        <h3 id={`${id}-name`} className="min-w-0 text-sm font-medium [overflow-wrap:anywhere]">
          {link.name}
        </h3>
        <div className="flex shrink-0 items-center gap-2">
          <Label htmlFor={`${id}-on`} className="flex min-h-11 items-center lg:min-h-6">
            <span className="sr-only">{link.name}: </span>
            {isToggling ? "Saving..." : link.enabled ? "On" : "Off"}
          </Label>
          <Switch
            id={`${id}-on`}
            checked={link.enabled}
            // A Classic project can only switch links off.
            disabled={isToggling || (!isGraph && !link.enabled)}
            onCheckedChange={toggle}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <code className="min-w-0 flex-1 select-all break-all rounded-md border bg-muted px-3 py-2 font-mono text-xs">
          {address}
        </code>
        <div className="flex gap-2">
          <CopyButton text={address} label={`address of ${link.name}`} />
          <Button asChild variant="outline" size="sm">
            <a href={address} target="_blank" rel="noopener noreferrer" aria-label={`Open ${link.name} in a new tab`}>
              Open
            </a>
          </Button>
        </div>
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <li>{isSigned ? "Only users my website has signed in" : "Anyone with the link"}</li>
        <li className="tabular-nums">
          {link.messages_today.toLocaleString("en-US")} of {link.limits.messages_per_day.toLocaleString("en-US")} messages
          today (UTC)
        </li>
        {link.allow_uploads ? <li>File uploads allowed</li> : null}
        {link.expires_at ? (
          <li className={ended ? "text-foreground" : undefined}>
            {ended ? "Ended" : "Ends"} {parseServerTime(link.expires_at).toLocaleDateString()}
            {ended ? ". Change the end date to open it again." : ""}
          </li>
        ) : null}
      </ul>
      {isSigned ? (
        <p className="text-xs text-muted-foreground">
          The address alone asks people to sign in first. Your website has to add a token for each user.
        </p>
      ) : null}

      <div role="group" aria-labelledby={`${id}-name`} className="flex flex-wrap gap-2">
        {isSigned ? (
          <>
            <Button size="sm" variant="outline" onClick={() => onOpenDialog("try")} disabled={!isGraph || !link.enabled || ended}>
              Try it as a user
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onOpenDialog("connect")}>
              How to connect it
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onOpenDialog("replace")}>
              Replace secret
            </Button>
          </>
        ) : null}
        <Button size="sm" variant="ghost" aria-label={`Edit link ${link.name}`} onClick={() => onOpenDialog("edit")}>
          Edit
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive"
          aria-label={`Delete link ${link.name}`}
          onClick={() => onOpenDialog("delete")}
        >
          Delete
        </Button>
      </div>
    </li>
  );
}
