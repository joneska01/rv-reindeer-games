"use client";

import { useState } from "react";
import { useApi, jsonInit } from "@/lib/hooks/useApi";
import { Panel } from "@/components/shared/Panel";
import { Button } from "@/components/shared/Button";
import { Badge } from "@/components/shared/Badge";
import { ErrorNote } from "@/components/shared/ErrorNote";
import { Input } from "@/components/shared/Input";
import { LibraryGameForm } from "./LibraryGameForm";
import { LibraryGameDetails } from "./LibraryGameDetails";
import { EMPTY_LIBRARY_DRAFT, libraryDraftOf, type LibraryDraft } from "@/lib/library-view";
import type { LibraryGameVM } from "@/lib/view-models";

/** Stands in for an id while the "New Game" form is the open one. */
const NEW = "new";

/** The one panel that's open: a game's View or Edit, or the New Game form. */
type Open = { id: string; mode: "view" | "edit" } | null;

const rowAction =
  "px-2 py-2 text-xs uppercase tracking-wider text-sage/70 transition-colors";

/** Scroll a panel into view as it appears, so a click never looks like a no-op.
 *  (The `scroll-mt/mb` on the panel keeps it clear of the sticky header.) */
function reveal(node: HTMLElement | null) {
  node?.scrollIntoView({ block: "nearest" });
}

export function LibraryManager({ entries }: { entries: LibraryGameVM[] }) {
  const { call, busy, error, setError } = useApi();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Open>(null);
  // Which row (or the New form) the last request came from, so its error shows there.
  const [errorAt, setErrorAt] = useState(NEW);
  // Whose save is in flight, so only that form says "Saving…" (a delete is busy too).
  const [savingId, setSavingId] = useState<string | null>(null);

  const adding = open?.id === NEW;
  // The open game stays listed even if the search no longer matches it, so
  // typing in the search box can't throw away a half-finished edit.
  const filtered = entries.filter(
    (e) => e.id === open?.id || e.name.toLowerCase().includes(query.toLowerCase()),
  );

  function show(next: Open) {
    setError(null);
    setOpen(next);
  }

  async function save(id: string, draft: LibraryDraft) {
    setErrorAt(id);
    setSavingId(id);
    const ok =
      id === NEW
        ? await call("/api/admin/library", jsonInit("POST", draft))
        : await call(`/api/admin/library/${id}`, jsonInit("PATCH", draft));
    setSavingId((current) => (current === id ? null : current));
    // Close only the panel that was saved, not one opened while this was in flight.
    if (ok) setOpen((current) => (current?.id === id ? null : current));
  }

  async function remove(e: LibraryGameVM) {
    if (!confirm(`Delete "${e.name}" from the library? Editions already using it keep their copy.`))
      return;
    setErrorAt(e.id);
    await call(`/api/admin/library/${e.id}`, { method: "DELETE" });
  }

  const errorFor = (id: string) => error && errorAt === id && <ErrorNote>{error}</ErrorNote>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search games…"
          className="w-64"
        />
        <Button size="sm" onClick={() => show(adding ? null : { id: NEW, mode: "edit" })}>
          {adding ? "Close" : "+ New Game"}
        </Button>
      </div>

      {adding && (
        <div ref={reveal} className="scroll-mt-44 scroll-mb-6">
          <Panel inset>
            <LibraryGameForm
              initial={EMPTY_LIBRARY_DRAFT}
              submitLabel="Add to Library"
              busy={busy}
              saving={savingId === NEW}
              error={errorFor(NEW)}
              onSubmit={(draft) => save(NEW, draft)}
              onCancel={() => show(null)}
            />
          </Panel>
        </div>
      )}

      <div className="space-y-2">
        {filtered.map((e) => {
          const mode = open?.id === e.id ? open.mode : null;
          return (
            <div key={e.id} className="frame-gilt rounded-card bg-panel/60 px-4 py-2">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-body text-cream">{e.name}</span>
                  <Badge tone={e.scoreType === "low_wins" ? "sage" : "gold"}>
                    {e.scoreType === "low_wins" ? "Low" : "High"}
                  </Badge>
                  {e.scoreSource === "voting" && <Badge tone="cranberry">Voting</Badge>}
                  <span className="text-xs text-sage/60">
                    {e.scoreUnit} · {e.defaultNumRounds} rd
                  </span>
                </div>
                <div className="ml-auto flex items-center gap-1">
                  <button
                    onClick={() => show(mode === "view" ? null : { id: e.id, mode: "view" })}
                    aria-expanded={mode === "view"}
                    className={`${rowAction} hover:text-gold-soft`}
                  >
                    View
                  </button>
                  <button
                    onClick={() => show({ id: e.id, mode: "edit" })}
                    aria-expanded={mode === "edit"}
                    className={`${rowAction} hover:text-gold-soft`}
                  >
                    Edit
                  </button>
                  <button onClick={() => remove(e)} className={`${rowAction} hover:text-cranberry-bright`}>
                    Delete
                  </button>
                </div>
              </div>

              {/* In Edit the form shows it; otherwise (a failed delete) it sits on the row. */}
              {mode !== "edit" && errorFor(e.id)}

              {mode && (
                // Keyed by mode so View → Edit counts as a new panel and is revealed too.
                <div key={mode} ref={reveal} className="mt-2 scroll-mt-44 scroll-mb-6 border-t border-gilt py-3">
                  {mode === "view" ? (
                    <LibraryGameDetails
                      game={e}
                      onEdit={() => show({ id: e.id, mode: "edit" })}
                      onClose={() => show(null)}
                    />
                  ) : (
                    <LibraryGameForm
                      initial={libraryDraftOf(e)}
                      submitLabel="Save"
                      busy={busy}
                      saving={savingId === e.id}
                      error={errorFor(e.id)}
                      onSubmit={(draft) => save(e.id, draft)}
                      onCancel={() => show(null)}
                    />
                  )}
                </div>
              )}
            </div>
          );
        })}
        {filtered.length === 0 && (
          <p className="text-sm italic text-sage/70">No games match.</p>
        )}
      </div>
    </div>
  );
}
