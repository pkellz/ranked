import type { RankReport } from "./score.ts";
import { loadRank } from "./load.ts";

export function printReport(report: RankReport) {
  const next = report.nextLabel && report.srToNext != null ? `${report.nextLabel} in ${report.srToNext} SR` : "top rank";
  const lines = [
    report.label,
    `${report.sr} SR`,
    report.shield ? "Demotion shield up" : "No demotion shield",
    `Next: ${next}`,
    `Match days: ${report.matchDays.join(", ") || "unset"}`,
    `Season start: ${report.seasonStart ?? "unset"}`,
  ];
  if (report.seasonFrozen) lines.push("Season frozen");
  if (report.message) lines.push(report.message);
  if (report.matches.length > 0) {
    lines.push("");
    for (const match of report.matches.slice(-10)) {
      const delta = match.delta > 0 ? `+${match.delta}` : String(match.delta);
      lines.push(`${match.day}  ${match.result}  ${delta}  ${match.note}  → ${match.srAfter} SR`);
    }
  }
  process.stdout.write(`${lines.join("\n")}\n`);
}

export function runCli(argv = process.argv.slice(2)) {
  const configFlag = argv.indexOf("--config");
  const configPath = configFlag >= 0 ? argv[configFlag + 1] : undefined;
  const report = loadRank({ configPath });
  if (argv.includes("--json")) process.stdout.write(JSON.stringify(report));
  else printReport(report);
}
