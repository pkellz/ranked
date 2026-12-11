import assert from "node:assert/strict";
import test from "node:test";
import { addDays, startOfZonedDay, weekday } from "./calendar.ts";
import { parseGitLog } from "./git.ts";
import { rankLabel } from "./ranks.ts";
import { scoreSeason, type LaunchVersion, type ScoreCommit, type ScorePolicy } from "./score.ts";

const ZONE = "America/New_York";
const PLACEHOLDER = "_Hosting, engine host, production database. Empty until slice 1._";

const policy: ScorePolicy = {
  finalSlice: 7,
  contractFile: "LAUNCH.md",
  notesPlaceholder: PLACEHOLDER,
  isRankPath: (file) => file.startsWith("src/lib/rank/"),
  isOutOfScopePath: (file) => file === "src/services/ExecutionService.ts",
  isProductFile: (file) => {
    if (file.startsWith("src/lib/rank/") || file === "src/services/ExecutionService.ts" || file === "LAUNCH.md") {
      return false;
    }
    return /\.(tsx?|jsx?|mjs|cjs|css|scss)$/.test(file) || file === "host.json" || file === "package.json";
  },
};

function contract(options?: {
  skips?: string;
  days?: string;
  start?: string;
  notes?: string;
  checks?: number[];
}): string {
  const checks = new Set(options?.checks ?? []);
  const slices = [1, 2, 3, 4, 5, 6, 7]
    .map((slice) => `- [${checks.has(slice) ? "x" : " "}] **${slice}. Slice`)
    .join("\n");
  return [
    "# Contract",
    "",
    "## Slices",
    "",
    slices,
    "",
    "## Notes",
    "",
    options?.notes ?? PLACEHOLDER,
    "",
    "## Ranked",
    "",
    "- Timezone: America/New_York",
    `- Season start: ${options?.start ?? "2026-12-01"}`,
    `- Match days: ${options?.days ?? "Tue, Thu"}`,
    `- Skips: ${options?.skips ?? "none"}`,
    "",
  ].join("\n");
}

function at(day: string, hourUtc = "15:00:00.000"): string {
  return `${day}T${hourUtc}Z`;
}

function matches(start: string, count: number): string[] {
  const days: string[] = [];
  let day = start;
  while (days.length < count) {
    const name = weekday(day, ZONE);
    if (name === "Tue" || name === "Thu") days.push(day);
    day = addDays(day, 1);
  }
  return days;
}

function score(options: {
  now: string;
  versions: LaunchVersion[];
  commits?: ScoreCommit[];
  rankLiveAt?: string | null;
  policy?: ScorePolicy;
}) {
  return scoreSeason(
    {
      now: options.now,
      commits: options.commits ?? [],
      launchVersions: options.versions,
      rankLiveAt: options.rankLiveAt ?? null,
    },
    options.policy ?? policy,
  );
}

test("calendar uses New York dates", () => {
  assert.equal(startOfZonedDay("2026-11-26", ZONE).toISOString(), "2026-11-26T05:00:00.000Z");
  assert.equal(startOfZonedDay("2026-07-15", ZONE).toISOString(), "2026-07-15T04:00:00.000Z");
  assert.equal(weekday("2026-11-26", ZONE), "Thu");
  assert.equal(weekday("2026-12-01", ZONE), "Tue");
});

test("rank labels follow CoD divisions", () => {
  assert.equal(rankLabel(0).label, "Bronze I");
  assert.equal(rankLabel(0).srToNext, 100);
  assert.equal(rankLabel(299).label, "Bronze III");
  assert.equal(rankLabel(299).nextLabel, "Silver I");
  assert.equal(rankLabel(300).label, "Silver I");
  assert.equal(rankLabel(1799).label, "Crimson III");
  assert.equal(rankLabel(1799).nextLabel, "Iridescent");
  assert.equal(rankLabel(1800).label, "Iridescent");
  assert.equal(rankLabel(1800).srToNext, null);
});

test("a product commit on a match day is a win", () => {
  const report = score({
    now: at("2026-12-02"),
    versions: [{ time: at("2026-11-30"), content: contract() }],
    commits: [{ time: at("2026-12-01"), files: ["syncMarkets.ts"] }],
  });
  assert.equal(report.sr, 25);
  assert.equal(report.matches[0]?.result, "win");
  assert.equal(report.matches[0]?.delta, 25);
});

test("a closed match day with no commit is a loss", () => {
  const report = score({
    now: at("2026-12-02"),
    versions: [{ time: at("2026-11-30"), content: contract() }],
  });
  assert.equal(report.sr, 0);
  assert.equal(report.matches[0]?.result, "loss");
  assert.equal(report.matches[0]?.delta, -20);
});

test("today's loss stays pending", () => {
  const report = score({
    now: at("2026-12-01"),
    versions: [{ time: at("2026-11-30"), content: contract() }],
  });
  assert.equal(report.sr, 0);
  assert.equal(report.matches[0]?.result, "pending");
});

test("out-of-scope files forfeit and mixed commits still win", () => {
  const forfeit = score({
    now: at("2026-12-02"),
    versions: [{ time: at("2026-11-30"), content: contract() }],
    commits: [{ time: at("2026-12-01"), files: ["src/services/ExecutionService.ts"] }],
  });
  assert.equal(forfeit.matches[0]?.result, "forfeit");
  assert.equal(forfeit.sr, 0);
  assert.equal(forfeit.matches[0]?.note, "Out of scope");

  const mixed = score({
    now: at("2026-12-02"),
    versions: [{ time: at("2026-11-30"), content: contract() }],
    commits: [{ time: at("2026-12-01"), files: ["src/services/ExecutionService.ts", "syncMarkets.ts"] }],
  });
  assert.equal(mixed.matches[0]?.result, "win");
  assert.equal(mixed.sr, 25);
});

test("another project's policy can treat the same path as a ship", () => {
  const report = score({
    now: at("2026-12-02"),
    versions: [{ time: at("2026-11-30"), content: contract() }],
    commits: [{ time: at("2026-12-01"), files: ["src/services/ExecutionService.ts"] }],
    policy: {
      ...policy,
      isOutOfScopePath: () => false,
      isProductFile: (file) => file.endsWith(".ts"),
    },
  });
  assert.equal(report.matches[0]?.result, "win");
  assert.equal(report.sr, 25);
});

test("checking a slice pays once, including on a day that is not a match", () => {
  const report = score({
    now: at("2026-12-04"),
    versions: [
      { time: at("2026-11-30"), content: contract() },
      { time: at("2026-12-02"), content: contract({ checks: [1] }) },
      { time: at("2026-12-03"), content: contract({ checks: [1] }) },
    ],
    commits: [{ time: at("2026-12-02"), files: ["LAUNCH.md"] }],
  });
  const slice = report.matches.find((match) => match.day === "2026-12-02");
  assert.equal(slice?.result, "slice");
  assert.equal(slice?.delta, 40);
  assert.equal(
    report.matches.filter((match) => match.note.includes("slice 1")).length,
    1,
  );
});

test("a slice check on a match day stacks on the win", () => {
  const report = score({
    now: at("2026-12-02"),
    versions: [
      { time: at("2026-11-30"), content: contract() },
      { time: at("2026-12-01"), content: contract({ checks: [1] }) },
    ],
    commits: [{ time: at("2026-12-01"), files: ["LAUNCH.md"] }],
  });
  assert.equal(report.matches[0]?.delta, 65);
  assert.equal(report.sr, 65);
  assert.match(report.matches[0]?.note ?? "", /slice 1/);
});

test("rechecking a slice does not pay again", () => {
  const report = score({
    now: at("2026-12-04"),
    versions: [
      { time: at("2026-11-30"), content: contract() },
      { time: at("2026-12-01"), content: contract({ checks: [1] }) },
      { time: at("2026-12-02"), content: contract() },
      { time: at("2026-12-03"), content: contract({ checks: [1] }) },
    ],
    commits: [
      { time: at("2026-12-01"), files: ["LAUNCH.md"] },
      { time: at("2026-12-03"), files: ["LAUNCH.md"] },
    ],
  });
  assert.equal(report.sr, 55);
  assert.equal(report.matches.at(-1)?.result, "forfeit");
  assert.equal(report.matches.at(-1)?.note, "No launch progress");
});

test("filling launch notes counts as a ship", () => {
  const report = score({
    now: at("2026-12-02"),
    versions: [
      { time: at("2026-11-30"), content: contract() },
      { time: at("2026-12-01"), content: contract({ notes: "client: vercel\nengine: azure\ndb: atlas" }) },
    ],
    commits: [{ time: at("2026-12-01"), files: ["LAUNCH.md"] }],
  });
  assert.equal(report.matches[0]?.result, "win");
  assert.equal(report.sr, 25);
});

test("a skip committed before the day cancels the loss, a same-day skip does not", () => {
  const early = score({
    now: at("2026-12-02"),
    versions: [{ time: at("2026-11-30"), content: contract({ skips: "2026-12-01" }) }],
  });
  assert.equal(early.matches[0]?.result, "skip");
  assert.equal(early.sr, 0);

  const late = score({
    now: at("2026-12-02"),
    versions: [
      { time: at("2026-11-30"), content: contract() },
      { time: at("2026-12-01"), content: contract({ skips: "2026-12-01" }) },
    ],
    commits: [{ time: at("2026-12-01"), files: ["LAUNCH.md"] }],
  });
  assert.equal(late.matches[0]?.result, "forfeit");
  assert.equal(late.matches[0]?.note, "No launch progress");
  assert.equal(late.sr, 0);
});

test("the third skip in fourteen days is a loss", () => {
  const report = score({
    now: at("2026-12-09"),
    versions: [{ time: at("2026-11-30"), content: contract({ skips: "2026-12-01, 2026-12-03, 2026-12-08" }) }],
  });
  const byDay = Object.fromEntries(report.matches.map((match) => [match.day, match.result]));
  assert.equal(byDay["2026-12-01"], "skip");
  assert.equal(byDay["2026-12-03"], "skip");
  assert.equal(byDay["2026-12-08"], "loss");
});

test("changing match days does not erase a day that already locked", () => {
  const report = score({
    now: at("2026-12-04"),
    versions: [
      { time: at("2026-11-30"), content: contract() },
      { time: at("2026-12-02"), content: contract({ days: "Wed" }) },
    ],
  });
  assert.equal(report.matches.map((match) => match.day).join(), "2026-12-01");
  assert.equal(report.matches[0]?.result, "loss");
});

test("a commit before New York midnight stays on the previous day", () => {
  const report = score({
    now: at("2026-12-02"),
    versions: [{ time: at("2026-11-30"), content: contract() }],
    commits: [{ time: "2026-12-01T04:30:00.000Z", files: ["syncMarkets.ts"] }],
  });
  assert.equal(report.matches[0]?.day, "2026-12-01");
  assert.equal(report.matches[0]?.result, "loss");
});

test("the day the rank script appears does not forfeit", () => {
  const report = score({
    now: at("2026-12-02"),
    versions: [{ time: at("2026-12-01"), content: contract() }],
    commits: [{ time: at("2026-12-01"), files: ["src/lib/rank/score.ts"] }],
    rankLiveAt: at("2026-12-01"),
  });
  assert.equal(report.matches[0]?.result, "preseason");
  assert.equal(report.sr, 0);
});

test("demotion shield holds the tier floor once", () => {
  const days = matches("2026-12-01", 14);
  const wins = days.slice(0, 12).map((day) => ({ time: at(day), files: ["syncMarkets.ts"] }));
  const report = score({
    now: at(addDays(days[13], 1)),
    versions: [{ time: at("2026-11-30"), content: contract() }],
    commits: wins,
  });
  assert.equal(report.matches.at(-2)?.srAfter, 300);
  assert.equal(report.matches.at(-2)?.shieldAfter, false);
  assert.equal(report.matches.at(-1)?.result, "loss");
  assert.equal(report.matches.at(-1)?.srAfter, 280);
  assert.equal(report.label, "Bronze III");
  assert.equal(report.shield, false);
});

test("a loss inside the new tier keeps the shield", () => {
  const days = matches("2026-12-01", 15);
  const wins = days.slice(0, 14).map((day) => ({ time: at(day), files: ["syncMarkets.ts"] }));
  const report = score({
    now: at(addDays(days[14], 1)),
    versions: [{ time: at("2026-11-30"), content: contract() }],
    commits: wins,
  });
  assert.equal(report.sr, 330);
  assert.equal(report.shield, true);
  assert.equal(report.matches.at(-1)?.result, "loss");
});

test("slice 7 freezes later match days", () => {
  const report = score({
    now: at("2026-12-04"),
    versions: [
      { time: at("2026-11-30"), content: contract() },
      { time: at("2026-12-01"), content: contract({ checks: [7] }) },
    ],
    commits: [{ time: at("2026-12-01"), files: ["LAUNCH.md"] }],
  });
  assert.equal(report.seasonFrozen, true);
  assert.equal(report.sr, 65);
  assert.equal(report.matches.length, 1);
});

test("weekend code does not pay SR", () => {
  const report = score({
    now: at("2026-12-02"),
    versions: [{ time: at("2026-11-30"), content: contract() }],
    commits: [{ time: at("2026-11-28"), files: ["syncMarkets.ts"] }],
  });
  assert.equal(report.sr, 0);
  assert.equal(report.matches[0]?.result, "loss");
});

test("parseGitLog reads commit headers and files", () => {
  const commits = parseGitLog("COMMIT\tabc\t2026-12-01T15:00:00Z\n\nsyncMarkets.ts\n\nCOMMIT\tdef\t2026-12-03T15:00:00Z\n");
  assert.equal(commits.length, 2);
  assert.deepEqual(commits[0]?.files, ["syncMarkets.ts"]);
  assert.deepEqual(commits[1]?.files, []);
});
