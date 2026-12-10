"use client";

import { useState } from "react";
import { useApi, jsonInit } from "@/lib/hooks/useApi";
import { Panel } from "@/components/shared/Panel";
import { Button } from "@/components/shared/Button";
import { ErrorNote } from "@/components/shared/ErrorNote";
import { Input, Select } from "@/components/shared/Input";
import { THEME_KEYS, THEME_LABELS, resolveThemeKey } from "@/lib/themes/keys";

/**
 * Rename an event or change its theme. Both are display-only, so this stays
 * enabled on a locked event (fixing a finished event's name shouldn't need an unlock).
 */
export function EventDetailsForm({
  yearId,
  name,
  theme,
}: {
  yearId: string;
  name: string;
  theme: string;
}) {
  const { call, busy, error, setError } = useApi();
  const [draftName, setDraftName] = useState(name);
  const [draftTheme, setDraftTheme] = useState<string>(resolveThemeKey(theme));

  const trimmed = draftName.trim();
  const changed = trimmed !== name || draftTheme !== theme;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!trimmed) {
      setError("Give the event a name.");
      return;
    }
    await call(`/api/admin/years/${yearId}`, jsonInit("PATCH", { name: trimmed, theme: draftTheme }));
  }

  return (
    <Panel>
      {error && <ErrorNote>{error}</ErrorNote>}
      <form onSubmit={save} className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="eyebrow">Event name</span>
          <Input
            tall
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            maxLength={60}
            required
            className="w-72"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="eyebrow">Theme</span>
          <Select tall value={draftTheme} onChange={(e) => setDraftTheme(e.target.value)} className="w-56">
            {THEME_KEYS.map((k) => (
              <option key={k} value={k}>
                {THEME_LABELS[k]}
              </option>
            ))}
          </Select>
        </label>
        <Button type="submit" variant="gold" disabled={busy || !changed}>
          {busy ? "Saving…" : "Save"}
        </Button>
      </form>
    </Panel>
  );
}
