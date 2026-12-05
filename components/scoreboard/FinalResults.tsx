"use client";

import { cn } from "@/lib/cn";
import { Panel } from "@/components/shared/Panel";
import { Medal } from "@/components/shared/Medal";
import { TeamDot } from "@/components/shared/TeamDot";
import type { TeamVM, StandingVM } from "@/lib/view-models";
import type { GameColumn } from "@/lib/game-grid";

/**
 * The full scoreboard (Awards → Final Results): overall leaderboard on the left,
 * placement points for every finished game in columns to the right, then
 * demerits. The columns are the engine's own `gamePoints`, so each row adds up
 * to its total. Built to fit 14 couples × ~8 games on a 1080p TV, no scrolling.
 */
export function FinalResults({
  teams,
  standings,
  year,
  gameColumns = [],
  gamePoints = {},
}: {
  teams: TeamVM[];
  standings: StandingVM[];
  year?: number;
  gameColumns?: GameColumn[];
  gamePoints?: Record<string, Record<string, number>>;
}) {
  const team = (id: string) => teams.find((t) => t.id === id);
  const champ = standings.find((s) => s.rank === 1);
  const champName = champ ? team(champ.teamId)?.name : null;
  // Tighten rows for a full house so 14 couples stay on one screen.
  const tight = standings.length > 10;

  return (
    <div className="flex w-full flex-1 flex-col">
      <div className="mb-4 text-center">
        <p className="eyebrow mb-1">Final Results · {year ?? ""}</p>
        <h1 className="text-gilt sign-glow text-4xl">The Final Tally</h1>
        {champName && (
          <p className="mt-2 font-body text-lg text-sage">
            Crowned champions: <span className="text-gilt">{champName}</span> 🏆
          </p>
        )}
      </div>

      <Panel className="flex-1 overflow-hidden">
        <table className="w-full table-fixed border-separate border-spacing-y-1">
          <colgroup>
            <col className="w-12" />
            <col className="w-[24%]" />
            <col className="w-24" />
            {gameColumns.map((g) => (
              <col key={g.id} />
            ))}
            <col className="w-24" />
          </colgroup>
          <thead>
            <tr className="text-left align-bottom">
              <th className="eyebrow pb-2 font-normal" />
              <th className="eyebrow pb-2 font-normal">Couple</th>
              <th className="eyebrow pb-2 text-right font-normal">Total</th>
              {gameColumns.map((g) => (
                // Long game names wrap to two lines rather than blowing out the grid.
                // The clamp lives on an inner span: line-clamp sets display:-webkit-box,
                // which on the <th> itself pulls it out of table layout.
                <th key={g.id} className="eyebrow px-1 pb-2 text-center font-normal" title={g.name}>
                  <span className="line-clamp-2 leading-tight">{g.name}</span>
                </th>
              ))}
              <th className="eyebrow pb-2 text-center font-normal">Demerits</th>
            </tr>
          </thead>
          <tbody>
            {standings.map((s) => {
              const t = team(s.teamId);
              const pts = gamePoints[s.teamId] ?? {};
              const top = s.rank === 1;
              return (
                <tr key={s.teamId} className={cn(top ? "bg-gold/10" : "bg-forest-deep/40")}>
                  <td className={cn("rounded-l-card pl-2 text-center", tight ? "py-1" : "py-2")}>
                    <Medal rank={s.rank} className={tight ? "text-xl" : undefined} />
                  </td>
                  <td className="min-w-0">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <TeamDot color={t?.color ?? "#888"} />
                      <span
                        className={cn(
                          "min-w-0 truncate font-body",
                          top ? "text-gilt" : "text-cream",
                          tight ? "text-lg" : "text-xl",
                        )}
                      >
                        {t?.name ?? "—"}
                      </span>
                    </span>
                  </td>
                  <td className={cn("nums pr-3 text-right text-gilt", tight ? "text-2xl" : "text-3xl")}>
                    {s.totalPoints}
                  </td>
                  {gameColumns.map((g) => (
                    <td key={g.id} className="nums text-center text-lg text-cream/85">
                      {pts[g.id] ?? <span className="text-sage/40">—</span>}
                    </td>
                  ))}
                  <td className="nums rounded-r-card text-center text-lg text-cherry">
                    {s.foulCount > 0 ? `−${s.foulCount}` : ""}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
