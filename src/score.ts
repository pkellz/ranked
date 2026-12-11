import { addDays, eachDay, startOfZonedDay, weekday, zonedDay } from "./calendar.ts";
import { checkedSlices, newlyChecked, notesChanged, parseRules, type RankRules } from "./contract.ts";
import { rankLabel } from "./ranks.ts";

export type ScoreCommit = {
  time: string;
  files: string[];
};

export type LaunchVersion = {
  time: string;
  content: string;
};

export type ScoreInput = {
  now: string;
  commits: ScoreCommit[];
  launchVersions: LaunchVersion[];
  rankLiveAt: string | null;
};

export type ScorePolicy = {
  finalSlice: number;
  contractFile: string;
  notesPlaceholder: string;
  isProductFile: (file: string) => boolean;
  isOutOfScopePath: (file: string) => boolean;
  isRankPath: (file: string) => boolean;
};

export type MatchResult = "win" | "loss" | "forfeit" | "skip" | "slice" | "pending" | "preseason";

export type MatchRow = {
  day: string;
  result: MatchResult;
  delta: number;
  srAfter: number;
  shieldAfter: boolean;
  note: string;
};

export type RankReport = {
  preview: boolean;
  dirtyRules: boolean;
  message: string | null;
  sr: number;
  label: string;
  tier: string;
  division: 1 | 2 | 3 | null;
  shield: boolean;
  nextLabel: string | null;
  srToNext: number | null;
  divisionProgress: number;
  seasonStart: string | null;
  matchDays: string[];
  seasonFrozen: boolean;
  skipsUsed: string[];
  matches: MatchRow[];
};

const WIN = 25;
const SLICE = 40;
const LOSS = 20;
const FORFEIT = 10;

export function emptyReport(rules: RankRules | null, message: string | null, preview = false): RankReport {
  const label = rankLabel(0);
  return {
    preview,
    dirtyRules: preview,
    message,
    sr: 0,
    label: label.label,
    tier: label.tier,
    division: label.division,
    shield: false,
    nextLabel: label.nextLabel,
    srToNext: label.srToNext,
    divisionProgress: label.divisionProgress,
    seasonStart: rules?.seasonStart ?? null,
    matchDays: rules?.matchDays ?? [],
    seasonFrozen: false,
    skipsUsed: [],
    matches: [],
  };
}

export function scoreSeason(input: ScoreInput, policy: ScorePolicy): RankReport {
  const versions = [...input.launchVersions].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const firstRules = versions.map((version) => parseRules(version.content)).find((rules) => rules != null);
  if (!firstRules) return emptyReport(null, `${policy.contractFile} has no ranked rules.`);

  let zone = firstRules.timezone;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
  } catch {
    zone = "America/New_York";
  }

  const commits = [...input.commits].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const today = zonedDay(input.now, zone);
  const seasonStarts = versions
    .map((version) => parseRules(version.content)?.seasonStart)
    .filter((day): day is string => Boolean(day));
  const earliest = seasonStarts.reduce((min, day) => (day < min ? day : min), seasonStarts[0]);
  if (earliest > today) return reportFrom(0, false, firstRules, [], false, [], policy);

  let sr = 0;
  let shield = false;
  let tierFloor = 0;
  const awarded = new Set<number>();
  const skipsUsed: string[] = [];
  const matches: MatchRow[] = [];
  const rankLiveDay = input.rankLiveAt ? zonedDay(input.rankLiveAt, zone) : null;

  const lastBefore = (time: number) => {
    let content = "";
    for (const version of versions) {
      if (Date.parse(version.time) < time) content = version.content;
      else break;
    }
    return content;
  };

  const apply = (delta: number) => {
    if (delta > 0) {
      const before = rankLabel(sr).tier;
      sr += delta;
      if (rankLabel(sr).tier !== before) {
        shield = true;
        tierFloor = rankLabel(sr).floor;
      }
      return;
    }
    if (delta === 0) return;
    const next = sr + delta;
    if (shield && next < tierFloor) {
      shield = false;
      sr = tierFloor;
      return;
    }
    sr = Math.max(0, next);
    tierFloor = rankLabel(sr).floor;
  };

  const push = (day: string, result: MatchResult, delta: number, note: string) => {
    if (delta !== 0) apply(delta);
    matches.push({ day, result, delta, srAfter: sr, shieldAfter: shield, note });
  };

  for (const day of eachDay(earliest, today)) {
    const start = startOfZonedDay(day, zone).getTime();
    const end = startOfZonedDay(addDays(day, 1), zone).getTime();
    const atStart = lastBefore(start);
    if (checkedSlices(atStart).has(policy.finalSlice)) break;

    const priorRules = parseRules(atStart);
    const intro = versions.find((version) => {
      const time = Date.parse(version.time);
      return time >= start && time < end && parseRules(version.content);
    });
    const rules = priorRules ?? (intro ? parseRules(intro.content) : null);
    if (!rules || day < rules.seasonStart) continue;
    if (!rules.matchDays.includes(weekday(day, zone))) {
      const atEnd = lastBefore(end);
      const slices = newlyChecked(atStart, atEnd).filter((slice) => !awarded.has(slice));
      if (slices.length > 0) {
        slices.forEach((slice) => awarded.add(slice));
        push(day, "slice", SLICE * slices.length, sliceNote(slices));
      }
      continue;
    }

    const dayCommits = commits.filter((commit) => {
      const time = Date.parse(commit.time);
      return time >= start && time < end;
    });
    const atEnd = lastBefore(end);
    const slices = newlyChecked(atStart, atEnd).filter((slice) => !awarded.has(slice));
    const files = dayCommits.flatMap((commit) => commit.files);
    const product =
      notesChanged(atStart, atEnd, policy.notesPlaceholder) ||
      slices.length > 0 ||
      files.some((file) => policy.isProductFile(file));
    const priorSkips = parseRules(atStart)?.skips ?? [];
    const skipAllowed =
      priorSkips.includes(day) && skipsUsed.filter((skip) => skip >= addDays(day, -13) && skip <= day).length < 2;

    let result: MatchResult;
    let note: string;
    let delta: number;
    if (product) {
      result = "win";
      delta = WIN + SLICE * slices.length;
      note = slices.length > 0 ? `Shipped · ${sliceNote(slices)}` : "Shipped";
    } else if (skipAllowed) {
      result = "skip";
      delta = 0;
      note = "Skip";
      skipsUsed.push(day);
    } else if (files.length === 0) {
      result = "loss";
      delta = -LOSS;
      note = "No ship";
    } else {
      result = "forfeit";
      delta = -FORFEIT;
      note = files.some((file) => policy.isOutOfScopePath(file))
        ? "Out of scope"
        : files.every((file) => policy.isRankPath(file))
          ? "Rank files only"
          : "No launch progress";
    }

    if (day === today && (result === "loss" || result === "forfeit")) {
      result = "pending";
      delta = 0;
      note = "Match in progress";
    } else if (rankLiveDay === day && (result === "loss" || result === "forfeit")) {
      result = "preseason";
      delta = 0;
      note = "Preseason";
    }

    slices.forEach((slice) => awarded.add(slice));
    push(day, result, delta, note);
  }

  const latest = versions.at(-1);
  const latestRules = (latest && parseRules(latest.content)) || firstRules;
  const nowMs = Date.parse(input.now);
  const frozen = versions.some(
    (version) => Date.parse(version.time) <= nowMs && checkedSlices(version.content).has(policy.finalSlice),
  );
  return reportFrom(sr, shield, latestRules, matches, frozen, skipsUsed, policy);
}

function sliceNote(slices: number[]): string {
  return slices.length === 1 ? `slice ${slices[0]}` : `slices ${slices.join(", ")}`;
}

function reportFrom(
  sr: number,
  shield: boolean,
  rules: RankRules,
  matches: MatchRow[],
  seasonFrozen: boolean,
  skipsUsed: string[],
  policy: ScorePolicy,
): RankReport {
  const label = rankLabel(sr);
  return {
    preview: false,
    dirtyRules: false,
    message: seasonFrozen ? `Season frozen. Slice ${policy.finalSlice} is checked.` : null,
    sr,
    label: label.label,
    tier: label.tier,
    division: label.division,
    shield,
    nextLabel: label.nextLabel,
    srToNext: label.srToNext,
    divisionProgress: label.divisionProgress,
    seasonStart: rules.seasonStart,
    matchDays: rules.matchDays,
    seasonFrozen,
    skipsUsed,
    matches,
  };
}
