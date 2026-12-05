"use client";

import { cn } from "@/lib/cn";
import { PROGRESS_COPY } from "@/lib/copy";
import { TeamDot } from "@/components/shared/TeamDot";
import type { TeamVM } from "@/lib/view-models";
import type { SbTeamProgress } from "@/lib/scoreboard";

/**
 * The live game on the TV: every couple and whether they've turned in a score,
 * never the score itself (the server doesn't send it). Rows keep team order so
 * the list can't hint at who's ahead. Two-round games show a pip per round.
 */
export function ProgressChecklist({
  teams,
  progress,
  numRounds,
}: {
  teams: TeamVM[];
  progress: SbTeamProgress[];
  numRounds: number;
}) {
  const team = (id: string) => teams.find((t) => t.id === id);
  const done = progress.filter((p) => p.roundsDone >= numRounds).length;
  const allIn = progress.length > 0 && done === progress.length;
  // 14 couples won't fit one column in the half-width panel on a TV: split past 8.
  const twoCols = progress.length > 8;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <p className="eyebrow">{PROGRESS_COPY.heading}</p>
        <p className={cn("nums text-sm", allIn ? "text-gold-soft" : "text-sage")}>
          {PROGRESS_COPY.summary(done, progress.length)}
        </p>
      </div>

      <ul className={cn("grid gap-x-3 gap-y-1.5", twoCols ? "grid-cols-2" : "grid-cols-1")}>
        {progress.map((p) => {
          const t = team(p.teamId);
          const isDone = p.roundsDone >= numRounds;
          return (
            <li
              key={p.teamId}
              className={cn(
                "flex min-w-0 items-center gap-2.5 rounded-card border px-3 py-1.5 transition-colors duration-500",
                isDone ? "border-gilt/50 bg-gold/10" : "border-gilt/20 bg-forest-deep/40",
              )}
            >
              <TeamDot color={t?.color ?? "#888"} />
              <span
                className={cn(
                  "min-w-0 flex-1 truncate font-body",
                  isDone ? "text-cream" : "text-cream/60",
                )}
              >
                {t?.name ?? "—"}
              </span>
              <RoundMarks roundsDone={p.roundsDone} numRounds={numRounds} />
            </li>
          );
        })}
      </ul>

      {allIn && (
        <p className="mt-3 text-center font-body text-sm italic text-gold-soft">{PROGRESS_COPY.allIn}</p>
      )}
    </div>
  );
}

function RoundMarks({ roundsDone, numRounds }: { roundsDone: number; numRounds: number }) {
  if (numRounds <= 1) {
    const isDone = roundsDone >= 1;
    return (
      <span
        className={cn("text-base leading-none", isDone ? "text-gold-soft" : "text-sage/40")}
        aria-label={isDone ? PROGRESS_COPY.done : PROGRESS_COPY.waiting}
      >
        {isDone ? "✓" : "…"}
      </span>
    );
  }
  return (
    <span className="flex gap-1" aria-label={`${roundsDone} of ${numRounds} rounds`}>
      {Array.from({ length: numRounds }, (_, i) => (
        <span
          key={i}
          className={cn(
            "size-2.5 rounded-full border",
            i < roundsDone ? "border-gold-soft bg-gold-soft" : "border-sage/50 bg-transparent",
          )}
        />
      ))}
    </span>
  );
}
