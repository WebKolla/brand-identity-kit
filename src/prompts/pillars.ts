import type { PillarKey, PillarMix } from "../brand/schema.js";

export interface PillarDefinition {
  key: PillarKey;
  label: string;
  description: string;
  defaultPct: number;
}

export const PILLAR_DEFINITIONS: PillarDefinition[] = [
  { key: "insights", label: "Industry insights", description: "Trends, data, predictions", defaultPct: 30 },
  { key: "educational", label: "Educational", description: "How-tos, frameworks, tips", defaultPct: 25 },
  { key: "behind_scenes", label: "Behind the scenes", description: "Process, team, building in public", defaultPct: 25 },
  { key: "personal", label: "Personal", description: "Stories, values, opinions", defaultPct: 15 },
  { key: "promotional", label: "Promotional", description: "Product, offers, direct CTAs", defaultPct: 5 },
];

/**
 * Distribute N posts across pillars with the largest-remainder method.
 * The result always sums to `postCount` (when the mix has any positive weight).
 */
export function distributePosts(postCount: number, mix: PillarMix): Partial<Record<PillarKey, number>> {
  const keys = (Object.keys(mix) as PillarKey[]).filter((k) => (mix[k] ?? 0) > 0);
  const total = keys.reduce((sum, k) => sum + (mix[k] ?? 0), 0);
  if (total === 0 || postCount <= 0) return {};

  const raw = Object.fromEntries(keys.map((k) => [k, ((mix[k] ?? 0) / total) * postCount])) as Record<PillarKey, number>;
  const floored = Object.fromEntries(keys.map((k) => [k, Math.floor(raw[k])])) as Record<PillarKey, number>;
  let remaining = postCount - keys.reduce((s, k) => s + floored[k], 0);
  const byRemainder = [...keys].sort((a, b) => raw[b] - floored[b] - (raw[a] - floored[a]));
  for (let i = 0; remaining > 0; i = (i + 1) % byRemainder.length, remaining--) {
    floored[byRemainder[i]!] += 1;
  }
  return Object.fromEntries(keys.filter((k) => floored[k] > 0).map((k) => [k, floored[k]]));
}
