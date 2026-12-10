import Link from "next/link";
import { HISTORICAL_YEARS } from "@/lib/historical";
import { buildHall, fromLiveEvent, type HallEntry } from "@/lib/hall-of-records";
import { listFinishedEvents } from "@/lib/years";
import { getLiveData } from "@/lib/live";
import { Snowfall } from "@/components/decor/Snowfall";
import { Panel } from "@/components/shared/Panel";
import { Badge } from "@/components/shared/Badge";
import { Medal } from "@/components/shared/Medal";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { buttonClass } from "@/components/shared/Button";
import { TeamDot } from "@/components/shared/TeamDot";

export const metadata = { title: "Hall of Records — RV Reindeer Games" };

// Reads finished events from the DB, so render per request like the other public pages.
export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  // Museum years plus events finished in the app; test years never appear.
  const finished = await listFinishedEvents();
  const live = await Promise.all(
    finished.map(async (e) => fromLiveEvent(e, await getLiveData(e.id))),
  );
  const years = buildHall(HISTORICAL_YEARS, live);

  return (
    <main className="relative flex min-h-dvh flex-col">
      <Snowfall count={24} />
      <div className="relative z-10 mx-auto w-full max-w-3xl flex-1 px-6 py-14">
        <div className="mb-10 flex items-center justify-between gap-4">
          <SectionHeading eyebrow="Archives" title="Hall of Records" />
          <Link href="/" className={buttonClass("ghost", "sm")}>
            ← Home
          </Link>
        </div>

        <div className="space-y-8">
          {years.map((y) => (
            <YearCard key={y.key} year={y} />
          ))}
        </div>

        <p className="mt-12 text-center text-xs italic text-sage/50">
          The early years are preserved verbatim from the original ledgers, quirks and all.
        </p>
      </div>
    </main>
  );
}

function YearCard({ year }: { year: HallEntry }) {
  const standings = year.teams;
  // A tie the host settled on the night isn't stored, so co-champions share the crown.
  const champs = standings.filter((t) => t.rank === 1).map((t) => t.name).join(" & ");

  return (
    <Panel>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-gilt font-display text-3xl">{year.year}</h2>
          {champs && <Badge tone="gold">🏆 {champs}</Badge>}
        </div>
        <span className="nums text-xs text-sage/60">
          {year.gamesScored} games scored
        </span>
      </div>

      <ol className="space-y-1.5">
        {standings.map((t) => (
          <li
            key={t.name}
            className="frame-gilt flex items-center gap-3 rounded-card bg-panel/50 px-3 py-2"
          >
            <span className="flex w-8 justify-center">
              <Medal rank={t.rank} />
            </span>
            <TeamDot color={t.color} />
            <span className="flex-1 truncate font-body text-cream">{t.name}</span>
            <span className="nums text-lg text-gilt">{t.total}</span>
          </li>
        ))}
      </ol>

      {year.notes && (
        <p className="mt-4 border-t border-gilt/20 pt-3 text-xs italic leading-relaxed text-sage/60">
          {year.notes}
        </p>
      )}
    </Panel>
  );
}
