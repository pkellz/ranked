export type RankRules = {
  timezone: string;
  seasonStart: string;
  matchDays: string[];
  skips: string[];
};

const WEEKDAYS = new Set(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);

export function parseRules(markdown: string): RankRules | null {
  const section = markdown.match(/## Ranked\n([\s\S]*?)(?=\n## |$)/);
  if (!section) return null;
  const timezone = section[1].match(/^- Timezone:\s*(.+)$/m)?.[1].trim();
  const seasonStart = section[1].match(/^- Season start:\s*(\d{4}-\d{2}-\d{2})/m)?.[1];
  const matchDayLine = section[1].match(/^- Match days:\s*(.+)$/m)?.[1];
  const skipLine = section[1].match(/^- Skips:\s*(.*)$/m)?.[1] ?? "";
  if (!timezone || !seasonStart || !matchDayLine) return null;
  const matchDays = matchDayLine
    .split(",")
    .map((day) => day.trim())
    .filter(Boolean);
  if (matchDays.length === 0 || matchDays.some((day) => !WEEKDAYS.has(day))) return null;
  const skips =
    skipLine.trim() === "" || /^none$/i.test(skipLine.trim())
      ? []
      : skipLine
          .split(",")
          .map((day) => day.trim())
          .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day));
  return { timezone, seasonStart, matchDays, skips };
}

export function checkedSlices(markdown: string): Set<number> {
  const checked = new Set<number>();
  for (const match of markdown.matchAll(/^- \[([ xX])\] \*\*(\d+)\./gm)) {
    if (match[1].toLowerCase() === "x") checked.add(Number(match[2]));
  }
  return checked;
}

export function newlyChecked(before: string, after: string): number[] {
  const previous = checkedSlices(before);
  return [...checkedSlices(after)].filter((slice) => !previous.has(slice)).sort((a, b) => a - b);
}

function notes(markdown: string): string {
  return (markdown.match(/## Notes\n([\s\S]*?)(?=\n## |$)/)?.[1] ?? "").trim();
}

export function notesChanged(before: string, after: string, placeholder: string): boolean {
  const nextNotes = notes(after);
  return nextNotes !== notes(before) && nextNotes !== placeholder && nextNotes !== "";
}
