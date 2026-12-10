"use client";

import { useState } from "react";
import { useApi, jsonInit } from "@/lib/hooks/useApi";
import { Panel } from "@/components/shared/Panel";
import { Badge } from "@/components/shared/Badge";
import { Button, buttonClass } from "@/components/shared/Button";
import { cn } from "@/lib/cn";
import { ErrorNote } from "@/components/shared/ErrorNote";
import { Input, Select } from "@/components/shared/Input";
import { THEME_KEYS, THEME_LABELS, DEFAULT_THEME, resolveThemeKey } from "@/lib/themes/keys";

export interface YearRow {
  id: string;
  name: string;
  year: number;
  theme: string;
  isActive: boolean;
  isLocked: boolean;
  isTest: boolean;
  teamCount: number;
  gameCount: number;
}

export function YearManager({ years }: { years: YearRow[] }) {
  const { call, busy, error, setError } = useApi();

  // Create form
  const [name, setName] = useState("");
  const [yearNum, setYearNum] = useState("");
  const [theme, setTheme] = useState<string>(DEFAULT_THEME);
  const [isTest, setIsTest] = useState(false);
  const [copyFrom, setCopyFrom] = useState("");
  const [creating, setCreating] = useState(false);

  async function createYear(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Give the event a name.");
      return;
    }
    const n = Number(yearNum);
    if (!Number.isInteger(n) || n < 2000 || n > 9999) {
      setError("Enter a year between 2000 and 9999.");
      return;
    }
    setCreating(true);
    const okRes = await call(
      "/api/admin/years",
      jsonInit("POST", { name: name.trim(), year: n, theme, isTest, copyTeamsFromYearId: copyFrom || undefined }),
    );
    setCreating(false);
    if (okRes) {
      setName("");
      setYearNum("");
      setTheme(DEFAULT_THEME);
      setIsTest(false);
      setCopyFrom("");
    }
  }

  async function setActive(id: string) {
    await call(`/api/admin/years/${id}`, jsonInit("PATCH", { isActive: true }));
  }

  async function deleteYear(row: YearRow) {
    if (
      !confirm(
        `Permanently delete "${row.name}" and all its teams, games, scores, votes, and fouls? This cannot be undone.`,
      )
    )
      return;
    await call(`/api/admin/years/${row.id}`, { method: "DELETE" });
  }

  return (
    <div className="space-y-6">
      {error && (
        <ErrorNote>
          {error}
        </ErrorNote>
      )}

      {/* Create */}
      <Panel>
        <form onSubmit={createYear} className="flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="eyebrow">Event name</span>
            <Input
              tall
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Reindeer Games 2027"
              maxLength={60}
              required
              className="w-64"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="eyebrow">Year</span>
            <Input
              tall
              type="number"
              value={yearNum}
              onChange={(e) => setYearNum(e.target.value)}
              placeholder="2026"
              className="w-28"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="eyebrow">Theme</span>
            <Select tall value={theme} onChange={(e) => setTheme(e.target.value)} className="w-56">
              {THEME_KEYS.map((k) => (
                <option key={k} value={k}>
                  {THEME_LABELS[k]}
                </option>
              ))}
            </Select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="eyebrow">Copy teams from</span>
            <Select
              tall
              value={copyFrom}
              onChange={(e) => setCopyFrom(e.target.value)}
              className="w-56"
            >
              <option value="">— none —</option>
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name} · {y.year}
                </option>
              ))}
            </Select>
          </label>

          <label className="flex h-11 items-center gap-2 text-sm text-cream/80">
            <input
              type="checkbox"
              checked={isTest}
              onChange={(e) => setIsTest(e.target.checked)}
              className="size-4 accent-amber"
            />
            This is a test run
          </label>

          <Button type="submit" disabled={creating} variant="gold">
            {creating ? "Creating…" : "Create Event"}
          </Button>
        </form>
      </Panel>

      {/* List */}
      <div className="space-y-3">
        {years.length === 0 && (
          <p className="text-sm italic text-sage/70">No events yet. Create the first one above.</p>
        )}
        {years.map((y) => (
          <div
            key={y.id}
            className={cn(
              "frame-gilt flex flex-wrap items-center justify-between gap-4 rounded-panel px-5 py-4 backdrop-blur-sm",
              y.isTest ? "border-amber/50 bg-amber/5" : "bg-panel/60",
            )}
          >
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <p className="text-gilt font-display text-xl leading-tight">{y.name}</p>
                <p className="text-xs text-sage/70">
                  <span className="nums">{y.year}</span> · {THEME_LABELS[resolveThemeKey(y.theme)]}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {y.isActive && <Badge tone="gold">Active</Badge>}
                {y.isLocked && <Badge tone="cranberry">Locked</Badge>}
                {y.isTest && <Badge tone="amber">⚠ Test</Badge>}
              </div>
              <span className="text-xs text-sage/70">
                {y.teamCount} teams · {y.gameCount} games
              </span>
            </div>

            <div className="flex items-center gap-3">
              <a href={`/admin/setup/${y.id}`} className={buttonClass("ghost", "sm")}>
                Manage
              </a>
              {!y.isActive && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setActive(y.id)}
                  disabled={busy}
                >
                  Set Active
                </Button>
              )}
              {y.isTest && (
                <Button
                  variant="naughty"
                  size="sm"
                  onClick={() => deleteYear(y)}
                  disabled={busy}
                >
                  Delete
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
