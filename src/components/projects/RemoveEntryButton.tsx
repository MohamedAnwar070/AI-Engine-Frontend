import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";

interface RemoveEntryButtonProps {
  /** For example "agent billing". */
  itemLabel: string;
  description: string;
  /** Entries that were never saved are removed without asking. */
  needsConfirmation: boolean;
  onRemove: () => void;
}

export function RemoveEntryButton({ itemLabel, description, needsConfirmation, onRemove }: RemoveEntryButtonProps) {
  if (!needsConfirmation) {
    return (
      <Button type="button" variant="ghost" size="sm" aria-label={`Remove ${itemLabel}`} onClick={onRemove}>
        Remove
      </Button>
    );
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="ghost" size="sm" aria-label={`Remove ${itemLabel}`}>
          Remove
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">Remove {itemLabel}?</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep</AlertDialogCancel>
          <AlertDialogAction className={buttonVariants({ variant: "destructive" })} onClick={onRemove}>
            Remove
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
