import { Button } from "@/components/shared/Button";
import { libraryGameDetails } from "@/lib/library-view";
import type { LibraryGameVM } from "@/lib/view-models";

/** The read-only View of one library game. */
export function LibraryGameDetails({
  game,
  onEdit,
  onClose,
}: {
  game: LibraryGameVM;
  onEdit: () => void;
  onClose: () => void;
}) {
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        {libraryGameDetails(game).map(({ label, value }) => (
          <div
            key={label}
            // The two free-text fields get a full line each.
            className={label === "Supplies" || label === "Host notes" ? "col-span-full" : undefined}
          >
            <dt className="eyebrow">{label}</dt>
            <dd className="mt-1 whitespace-pre-wrap break-words text-sm text-cream">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex gap-2">
        <Button size="sm" onClick={onEdit}>
          Edit
        </Button>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
    </div>
  );
}
