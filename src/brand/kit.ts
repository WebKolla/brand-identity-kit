import {
  brandProfileSchema,
  INSIGHT_KEYS,
  type BrandKit,
  type BrandProfileInput,
  type ExtractedInsights,
  type VisualStyle,
} from "./schema.js";

export interface KnowledgeSource {
  name: string;
  kind: "document" | "image";
  summary?: string;
  insights?: Partial<ExtractedInsights>;
}

export interface BuildBrandKitOptions {
  /**
   * Extra insights not tied to a source. Insights attached to `sources` are
   * merged automatically, so you rarely need this.
   */
  insights?: Partial<ExtractedInsights>;
  /** Documents and images that informed the kit. */
  sources?: KnowledgeSource[];
  /** Visual DNA learned from images (or derived from voice). */
  visualDna?: VisualStyle;
  /** Dot-paths of fields that were filled automatically, for human review. */
  suggested?: string[];
  /** Override the timestamp (useful for deterministic tests). */
  now?: Date;
}

const hasText = (s: string | undefined | null): s is string => !!s && s.trim().length > 0;
const hasItems = (a: string[] | undefined | null): a is string[] =>
  Array.isArray(a) && a.some((s) => s.trim().length > 0);
const cleanList = (a: string[] | undefined): string[] | undefined => {
  if (!a) return undefined;
  const cleaned = [...new Set(a.map((s) => s.trim()).filter(Boolean))];
  return cleaned.length > 0 ? cleaned : undefined;
};

/** Recursively drop undefined values, empty strings, empty arrays and empty objects. */
export function compact<T>(value: T): T | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string") return (value.trim().length > 0 ? value : undefined) as T | undefined;
  if (Array.isArray(value)) {
    const items = value.map((v) => compact(v)).filter((v) => v !== undefined);
    return (items.length > 0 ? items : undefined) as T | undefined;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => [k, compact(v)] as const)
      .filter(([, v]) => v !== undefined);
    return (entries.length > 0 ? Object.fromEntries(entries) : undefined) as T | undefined;
  }
  return value;
}

/** Merge several insight sets, de-duplicating case-insensitively while keeping first spelling. */
export function mergeInsights(
  ...sets: Array<Partial<ExtractedInsights> | undefined>
): Partial<ExtractedInsights> {
  const merged: Partial<ExtractedInsights> = {};
  for (const key of INSIGHT_KEYS) {
    const seen = new Map<string, string>();
    for (const set of sets) {
      for (const item of set?.[key] ?? []) {
        const trimmed = item.trim();
        const norm = key === "colours" ? trimmed.toUpperCase() : trimmed.toLowerCase();
        if (trimmed && !seen.has(norm)) seen.set(norm, key === "colours" ? trimmed.toUpperCase() : trimmed);
      }
    }
    if (seen.size > 0) merged[key] = [...seen.values()];
  }
  return merged;
}

/**
 * Score 0–100 for how much the generators have to work with.
 * Weighted towards the inputs that change output quality the most.
 */
export function scoreCompleteness(kit: Omit<BrandKit, "meta">): number {
  const checks: Array<[boolean, number]> = [
    [hasText(kit.brand.name), 5],
    [hasText(kit.brand.description), 10],
    [hasText(kit.voice?.tone) || Object.keys(kit.voice?.sliders ?? {}).length > 0, 10],
    [hasItems(kit.voice?.pillars), 10],
    [hasItems(kit.voice?.wordsToUse), 5],
    [hasItems(kit.voice?.wordsToAvoid), 5],
    [hasItems(kit.voice?.examples?.posts?.good) || hasItems(kit.voice?.examples?.carousels?.good), 5],
    [hasText(kit.audience?.description), 10],
    [Object.values(kit.social ?? {}).some(hasText) || hasText(kit.brand.website), 5],
    [Object.values(kit.visual?.palette ?? {}).some((v) => typeof v === "string" && hasText(v)), 10],
    [!!(kit.visual?.typography?.heading?.family || kit.visual?.typography?.body?.family), 5],
    [!!(kit.visual?.visualDna || kit.visual?.style), 10],
    [(kit.knowledge?.sources ?? []).some((s) => s.kind === "document"), 10],
  ];
  return checks.reduce((sum, [ok, points]) => sum + (ok ? points : 0), 0);
}

/**
 * Assemble a canonical BrandKit from a profile plus anything learned during onboarding.
 * Pure and deterministic (given `now`), so it is safe to call on every edit.
 */
export function buildBrandKit(profileInput: BrandProfileInput, options: BuildBrandKitOptions = {}): BrandKit {
  const profile = brandProfileSchema.parse(profileInput);

  const merged = mergeInsights(options.insights, ...(options.sources ?? []).map((s) => s.insights));
  const insights = Object.keys(merged).length > 0 ? merged : undefined;

  const body: Omit<BrandKit, "meta"> = {
    brand: {
      ...profile.brand,
      name: profile.brand.name.trim(),
    },
    voice: compact({
      ...profile.voice,
      wordsToUse: cleanList(profile.voice?.wordsToUse),
      wordsToAvoid: cleanList(profile.voice?.wordsToAvoid),
      pillars: cleanList(profile.voice?.pillars),
    }),
    audience: compact({
      ...profile.audience,
      competitors: cleanList(profile.audience?.competitors),
      keyFeatures: cleanList(profile.audience?.keyFeatures),
    }),
    // Style objects are attached after compacting: their fields are required by the
    // schema, and an empty `keywords.avoid` must survive the round trip.
    visual: compact({ ...profile.visual, style: undefined }),
    knowledge: compact({
      insights,
      sources: options.sources,
    }),
    social: compact(profile.social),
  };

  const cleaned = compact(body) as Omit<BrandKit, "meta">;
  cleaned.brand = compact(body.brand) as BrandKit["brand"];
  if (profile.visual?.style || options.visualDna) {
    cleaned.visual = {
      ...cleaned.visual,
      ...(profile.visual?.style ? { style: profile.visual.style } : {}),
      ...(options.visualDna ? { visualDna: options.visualDna } : {}),
    };
  }

  return {
    ...cleaned,
    meta: {
      schemaVersion: 1,
      completeness: scoreCompleteness(cleaned),
      updatedAt: (options.now ?? new Date()).toISOString(),
      ...(options.suggested && options.suggested.length > 0 ? { suggested: options.suggested } : {}),
    },
  };
}

/** Resolve the name a brand should be addressed by in copy. */
export function brandDisplayName(kit: Pick<BrandKit, "brand">): string {
  return kit.brand.displayName?.trim() || kit.brand.name;
}
