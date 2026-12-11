import type { ScorePolicy } from "./score.ts";

export type RankConfig = {
  contractFile: string;
  contractRoot?: string;
  repos?: string[];
  finalSlice?: number;
  notesPlaceholder?: string;
  rankPaths?: string[];
  rankLivePaths?: string[];
  outOfScope?: string[];
  productExtensions?: string[];
  productFiles?: string[];
};

const DEFAULT_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".css", ".scss"];
const DEFAULT_FILES = ["host.json", "package.json"];

function compile(patterns: string[] | undefined): RegExp[] {
  return (patterns ?? []).map((pattern) => new RegExp(pattern));
}

export function policyFromConfig(config: RankConfig): ScorePolicy {
  const rankPaths = compile(config.rankPaths);
  const outOfScope = compile(config.outOfScope);
  const extensions = config.productExtensions ?? DEFAULT_EXTENSIONS;
  const namedFiles = new Set(config.productFiles ?? DEFAULT_FILES);
  const contractFile = config.contractFile;
  const isRankPath = (file: string) => rankPaths.some((pattern) => pattern.test(file));
  const isOutOfScopePath = (file: string) => outOfScope.some((pattern) => pattern.test(file));
  return {
    finalSlice: config.finalSlice ?? 7,
    contractFile,
    notesPlaceholder: config.notesPlaceholder ?? "",
    isRankPath,
    isOutOfScopePath,
    isProductFile(file: string) {
      if (isRankPath(file) || isOutOfScopePath(file) || file === contractFile) return false;
      if (namedFiles.has(file)) return true;
      return extensions.some((extension) => file.endsWith(extension));
    },
  };
}
