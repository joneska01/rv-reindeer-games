import { listYearsWithCounts } from "@/lib/years";
import { SectionHeading } from "@/components/shared/SectionHeading";
import { YearManager, type YearRow } from "@/components/admin/YearManager";

export const metadata = { title: "Setup — RV Reindeer Games" };

export default async function SetupPage() {
  const years = await listYearsWithCounts();
  const rows: YearRow[] = years.map((y) => ({
    id: y.id,
    name: y.name,
    year: y.year,
    theme: y.theme,
    isActive: y.isActive,
    isLocked: y.isLocked,
    isTest: y.isTest,
    teamCount: y.teamCount,
    gameCount: y.gameCount,
  }));

  return (
    <div className="space-y-8">
      <SectionHeading
        eyebrow="Setup Mode"
        title="Events"
      />
      <p className="-mt-4 max-w-2xl text-sm text-sage">
        Each event has a name, a year and a theme. Create one, optionally copying the
        teams from a past event, then open it to manage teams and games. Tick
        &ldquo;test run&rdquo; for a rehearsal you can safely delete.
      </p>
      <YearManager years={rows} />
    </div>
  );
}
