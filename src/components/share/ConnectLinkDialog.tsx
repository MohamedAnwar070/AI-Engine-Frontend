import { CodeBlock, CopyButton } from "@/components/share/CodeBlock";
import { RunStatus } from "@/components/state/RunStatus";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { nodeLinkExample, pythonLinkExample, SECRET_VARIABLE, shareLinkAddress } from "@/domain/share";
import type { ShareLink } from "@/lib/api";

interface ConnectLinkDialogProps {
  link: ShareLink;
  /** Present only right after the secret was created or replaced. */
  secret?: string;
  onReplaceSecret: () => void;
  onClose: () => void;
}

export function ConnectLinkDialog({ link, secret, onReplaceSecret, onClose }: ConnectLinkDialogProps) {
  const address = shareLinkAddress(link);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-w-3xl"
        // A stray click must not lose a secret that is shown only once.
        onInteractOutside={(event) => secret && event.preventDefault()}
      >
        <DialogHeader className="min-w-0 pr-8 text-left">
          <DialogTitle>{secret ? "Save the signing secret" : "How to connect it"}</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            {secret
              ? `Your server uses this secret to sign in users to ${link.name}.`
              : `Sign your own users in to ${link.name} from your website.`}
          </DialogDescription>
        </DialogHeader>

        <div className="min-w-0 space-y-6">
          {secret ? (
            <div className="space-y-3 rounded-lg border bg-warning-surface p-4">
              <RunStatus tone="warning">Copy it now. It is not shown again.</RunStatus>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <code className="min-w-0 flex-1 select-all break-all rounded-md border bg-card px-3 py-2 font-mono text-sm">
                  {secret}
                </code>
                <CopyButton text={secret} label="signing secret" />
              </div>
              <p className="text-sm">
                Anyone who has this secret can open the chat as any of your users. Keep it on your server, and never put
                it in a web page, a mobile app or a code repository.
              </p>
            </div>
          ) : (
            <p className="text-sm">
              The signing secret was shown when it was created and cannot be shown again. If you do not have it,{" "}
              <button
                type="button"
                onClick={onReplaceSecret}
                className="min-h-11 underline underline-offset-4 hover:no-underline lg:min-h-0"
              >
                replace the secret
              </button>{" "}
              to get a new one.
            </p>
          )}

          <section className="min-w-0 space-y-3">
            {secret ? <h3 className="text-sm">How to connect it</h3> : null}
            <ol className="list-decimal space-y-1.5 pl-5 text-sm">
              <li>
                Save the secret on your server as the environment variable{" "}
                <code className="break-all font-mono text-xs">{SECRET_VARIABLE}</code>.
              </li>
              <li>When a signed-in user opens the chat, your server creates a token for that user.</li>
              <li>
                Send the user to the address with the token after{" "}
                <code className="break-all font-mono text-xs">#token=</code>.
              </li>
            </ol>
            <p className="text-sm font-medium">
              This code must run on your server, never in the browser. In the browser, anyone could read the secret and
              sign in as somebody else.
            </p>
            <CodeBlock label="Node.js example" code={nodeLinkExample(address)} />
            <CodeBlock label="Python example" code={pythonLinkExample(address)} />
            <p className="text-sm text-muted-foreground">
              The user id is required. A token can last 24 hours at most. If you add the user's own API token, tools can
              send it to your API as <code className="font-mono text-xs">{"{{user.token}}"}</code>.
            </p>
          </section>
        </div>

        <DialogFooter>
          <Button type="button" onClick={onClose}>
            {secret ? "I have saved the secret" : "Close"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
