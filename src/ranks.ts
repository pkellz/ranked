const TIERS = [
  { name: "Bronze", min: 0 },
  { name: "Silver", min: 300 },
  { name: "Gold", min: 600 },
  { name: "Platinum", min: 900 },
  { name: "Diamond", min: 1200 },
  { name: "Crimson", min: 1500 },
  { name: "Iridescent", min: 1800 },
] as const;

const ROMAN = ["I", "II", "III"] as const;

export type RankLabel = {
  tier: (typeof TIERS)[number]["name"];
  division: 1 | 2 | 3 | null;
  label: string;
  floor: number;
  divisionFloor: number;
  nextLabel: string | null;
  nextAt: number | null;
  srToNext: number | null;
  divisionProgress: number;
};

export function rankLabel(sr: number): RankLabel {
  const clamped = Math.max(0, Math.floor(sr));
  const tier = [...TIERS].reverse().find((item) => clamped >= item.min) ?? TIERS[0];
  if (tier.name === "Iridescent") {
    return {
      tier: tier.name,
      division: null,
      label: "Iridescent",
      floor: 1800,
      divisionFloor: 1800,
      nextLabel: null,
      nextAt: null,
      srToNext: null,
      divisionProgress: 100,
    };
  }
  const division = (Math.floor((clamped - tier.min) / 100) + 1) as 1 | 2 | 3;
  const divisionFloor = tier.min + (division - 1) * 100;
  const nextAt = divisionFloor + 100;
  const nextTier = TIERS.find((item) => item.min === nextAt);
  const nextLabel = nextTier
    ? nextTier.name === "Iridescent"
      ? "Iridescent"
      : `${nextTier.name} I`
    : `${tier.name} ${division === 1 ? ROMAN[1] : ROMAN[2]}`;
  return {
    tier: tier.name,
    division,
    label: `${tier.name} ${ROMAN[division - 1]}`,
    floor: tier.min,
    divisionFloor,
    nextLabel,
    nextAt,
    srToNext: nextAt - clamped,
    divisionProgress: clamped - divisionFloor,
  };
}
