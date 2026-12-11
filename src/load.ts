import fs from "node:fs";
import path from "node:path";
import { parseRules } from "./contract.ts";
import { readCommits, showFile } from "./git.ts";
import { policyFromConfig, type RankConfig } from "./policy.ts";
import { emptyReport, scoreSeason, type RankReport } from "./score.ts";

export function loadRank(options?: { configPath?: string; now?: string }): RankReport {
  const configPath = path.resolve(options?.configPath ?? "ranked.config.json");
  if (!fs.existsSync(configPath)) throw new Error(`Rank config not found: ${configPath}`);
  const config = JSON.parse(fs.readFileSync(configPath, "utf8")) as RankConfig;
  if (!config.contractFile) throw new Error(`Rank config ${configPath} needs a contractFile.`);

  const policy = policyFromConfig(config);
  const base = path.dirname(configPath);
  const contractRoot = path.resolve(base, config.contractRoot ?? ".");
  const repoRoots = [
    ...new Set([contractRoot, ...(config.repos ?? ["."]).map((repo) => path.resolve(base, repo))]),
  ];
  const now = options?.now ?? new Date().toISOString();
  const contractCommits = readCommits(contractRoot);
  const commits = repoRoots.flatMap((root) => readCommits(root));
  const contractPath = path.join(contractRoot, config.contractFile);
  const disk = fs.existsSync(contractPath) ? fs.readFileSync(contractPath, "utf8") : "";
  const head = showFile(contractRoot, "HEAD", config.contractFile);
  const rankLive = (config.rankLivePaths ?? []).map((pattern) => new RegExp(pattern));

  const launchVersions = [];
  let rankLiveAt: string | null = null;
  for (const commit of contractCommits) {
    if (!rankLiveAt && rankLive.some((pattern) => commit.files.some((file) => pattern.test(file)))) {
      rankLiveAt = commit.time;
    }
    if (!commit.files.includes(config.contractFile)) continue;
    launchVersions.push({ time: commit.time, content: showFile(contractRoot, commit.sha, config.contractFile) });
  }

  const committedRules = launchVersions.some((version) => parseRules(version.content));
  if (!committedRules) {
    const rules = parseRules(disk);
    return emptyReport(
      rules,
      rules
        ? `Commit ${config.contractFile} before SR can move. This is a preview.`
        : `Add a Ranked section to ${config.contractFile}.`,
      true,
    );
  }

  const report = scoreSeason({ now, commits, launchVersions, rankLiveAt }, policy);
  report.dirtyRules = disk !== head;
  if (report.dirtyRules) {
    const extra = `Uncommitted ${config.contractFile} edits are not in the score.`;
    report.message = report.message ? `${report.message} ${extra}` : extra;
  }
  return report;
}
