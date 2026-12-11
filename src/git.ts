import { execFileSync } from "node:child_process";

export type GitCommit = {
  sha: string;
  time: string;
  files: string[];
};

export function parseGitLog(text: string): GitCommit[] {
  const commits: GitCommit[] = [];
  let current: GitCommit | null = null;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith("COMMIT\t")) {
      if (current?.sha && current.time) commits.push(current);
      const [, sha = "", time = ""] = line.split("\t");
      current = { sha, time, files: [] };
      continue;
    }
    if (current && line.trim()) current.files.push(line.trim());
  }
  if (current?.sha && current.time) commits.push(current);
  return commits;
}

export function readCommits(root: string): GitCommit[] {
  const text = execFileSync(
    "git",
    ["-C", root, "log", "--reverse", "--pretty=format:COMMIT%x09%H%x09%cI", "--name-only"],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  return parseGitLog(text);
}

export function showFile(root: string, rev: string, file: string): string {
  try {
    return execFileSync("git", ["-C", root, "show", `${rev}:${file}`], {
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return "";
  }
}
