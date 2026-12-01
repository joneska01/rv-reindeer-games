"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/shared/Button";
import { Input, Select, inputClass } from "@/components/shared/Input";
import { ScoringKindSelect } from "./ScoringKindSelect";
import { scoringKindOf } from "@/lib/scoring-kinds";
import type { LibraryDraft } from "@/lib/library-view";

/**
 * Add / edit one library game. It owns its draft, so mounting it is what starts
 * a fresh edit from `initial`.
 */
export function LibraryGameForm({
  initial,
  submitLabel,
  busy,
  saving,
  error,
  onSubmit,
  onCancel,
}: {
  initial: LibraryDraft;
  submitLabel: string;
  busy: boolean;
  /** This form's own save is in flight. */
  saving: boolean;
  /** Shown beside the buttons, where the host just clicked. */
  error?: ReactNode;
  onSubmit: (draft: LibraryDraft) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const kind = scoringKindOf(draft.scoreType, draft.scoreSource);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (draft.name.trim()) onSubmit(draft);
      }}
      className="space-y-3"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="eyebrow">Name</span>
          <Input
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            placeholder="Game name"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="eyebrow">Unit</span>
          <Input
            value={draft.scoreUnit}
            onChange={(e) => setDraft({ ...draft, scoreUnit: e.target.value })}
            placeholder="Unit (rings, points…)"
            disabled={kind !== "count"}
            className={kind !== "count" ? "opacity-60" : undefined}
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="eyebrow">Scoring</span>
          <ScoringKindSelect value={draft} onChange={(next) => setDraft({ ...draft, ...next })} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="eyebrow">Rounds</span>
          <Select
            value={draft.defaultNumRounds}
            onChange={(e) => setDraft({ ...draft, defaultNumRounds: Number(e.target.value) })}
            disabled={kind === "voting"}
            className={kind === "voting" ? "opacity-60" : undefined}
          >
            <option value={1}>1 round</option>
            <option value={2}>2 rounds</option>
          </Select>
        </label>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="eyebrow">Supplies</span>
        <Input
          value={draft.supplies}
          onChange={(e) => setDraft({ ...draft, supplies: e.target.value })}
          placeholder="Supplies"
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="eyebrow">Host notes</span>
        <textarea
          value={draft.notes}
          onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
          placeholder="Host notes"
          rows={3}
          className={inputClass(false, "h-auto w-full py-2")}
        />
      </label>
      {error}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || !draft.name.trim()}>
          {saving ? "Saving…" : submitLabel}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
