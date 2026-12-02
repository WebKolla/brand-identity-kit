import { randomUUID } from "node:crypto";
import { generateText, Output } from "ai";
import { z } from "zod";
import {
  normalizePlatform,
  PILLAR_KEYS,
  PLATFORMS,
  type BrandKit,
  type PillarKey,
  type Platform,
} from "../brand/schema.js";
import { createContext, recordUsage, summarizeUsage, type KitContext, type KitRuntimeOptions } from "../config.js";
import { brandInstructions } from "../prompts/brand-instructions.js";
import { HOOK_FORMULAS, type HookType } from "../prompts/hooks.js";
import { distributePosts, PILLAR_DEFINITIONS } from "../prompts/pillars.js";
import { PLATFORM_CHAR_LIMITS, PLATFORM_RULES } from "../prompts/platforms.js";

export const MAX_BRIEF_CHARS = 20_000;
export const MAX_POSTS_PER_PLATFORM = 10;

export interface PostBrief {
  /** What to write about — or, with mode "repurpose", the source content to adapt. */
  brief: string;
  platforms: Array<Platform | string>;
  /** Posts to write for each platform. Default 1. */
  postsPerPlatform?: number;
  angle?: "educational" | "promotional" | "storytelling" | "engagement";
  hook?: HookType;
  /** One-off tone adjustment, e.g. "more celebratory than usual". */
  toneOverride?: string;
  /** Narrow the audience for this batch. */
  audienceOverride?: string;
  mode?: "original" | "repurpose";
  /** Ask for an image subject per post (used by the pipeline to render images). */
  withImagePrompts?: boolean;
  /** Spread posts across the brand's pillar mix when it has one. Default true. */
  usePillarMix?: boolean;
  /** Extra context, e.g. research notes. Treated as reference material. */
  context?: string;
}

export interface GeneratedPost {
  id: string;
  platform: Platform;
  copy: string;
  hashtags: string[];
  cta: string;
  pillar?: PillarKey;
  /** Subject for an accompanying image (combine with `buildImagePrompt`). */
  imageSubject?: string;
  /** Problems detected in this post (length, banned words, …). */
  issues: string[];
}

const postSchema = z.object({
  platform: z.enum(PLATFORMS),
  copy: z.string().describe("The post text, without the hashtags"),
  hashtags: z.array(z.string()).describe("Hashtags without duplicates, each starting with #"),
  cta: z.string().describe("The call to action used in the post"),
  // Nullable rather than optional: OpenAI strict structured outputs require every property.
  pillar: z.enum(PILLAR_KEYS).nullable().describe("Content pillar this post belongs to, or null"),
  imageSubject: z
    .string()
    .nullable()
    .describe("One or two sentences describing what the accompanying image shows (no text in the image), or null"),
});

const outputSchema = z.object({ posts: z.array(postSchema) });

export function validateBrief(brief: PostBrief): { platforms: Platform[]; perPlatform: number } {
  if (!brief.brief?.trim()) throw new Error("A brief is required");
  if (brief.brief.length > MAX_BRIEF_CHARS) {
    throw new Error(`Brief is too long (${brief.brief.length} chars; max ${MAX_BRIEF_CHARS})`);
  }
  const platforms = [...new Set(brief.platforms.map((p) => normalizePlatform(p)))];
  if (platforms.length === 0) throw new Error("At least one platform is required");
  const perPlatform = brief.postsPerPlatform ?? 1;
  if (!Number.isInteger(perPlatform) || perPlatform < 1 || perPlatform > MAX_POSTS_PER_PLATFORM) {
    throw new Error(`postsPerPlatform must be an integer from 1 to ${MAX_POSTS_PER_PLATFORM}`);
  }
  return { platforms, perPlatform };
}

/** Build the user prompt. Exported for testing and for people who want to call a model themselves. */
export function buildPostPrompt(kit: BrandKit, brief: PostBrief): string {
  const { platforms, perPlatform } = validateBrief(brief);
  const total = platforms.length * perPlatform;
  const repurpose = brief.mode === "repurpose";

  const lines: string[] = [
    repurpose ? "## Source content (adapt it — do not copy it verbatim)" : "## Brief",
    brief.brief.trim(),
    "",
  ];

  if (brief.audienceOverride) lines.push("## Audience for this batch", brief.audienceOverride, "");
  if (brief.angle) lines.push("## Angle", `Write in a ${brief.angle} style.`, "");
  if (brief.toneOverride) lines.push("## Tone adjustment for this batch", brief.toneOverride, "");
  if (brief.hook) {
    const h = HOOK_FORMULAS[brief.hook];
    lines.push(
      "## Opening hook",
      `${h.instruction} Patterns: ${h.patterns.map((p) => `"${p}"`).join(", ")}. Adapt — don't copy the pattern literally.`,
      "",
    );
  }

  const mix = brief.usePillarMix !== false ? kit.voice?.pillarMix : undefined;
  if (mix && Object.values(mix).some((v) => (v ?? 0) > 0)) {
    const distribution = distributePosts(total, mix);
    const pillarLines = PILLAR_DEFINITIONS.filter((p) => (distribution[p.key] ?? 0) > 0).map(
      (p) => `- ${distribution[p.key]} × ${p.label} (${p.key}): ${p.description}`,
    );
    if (pillarLines.length > 0) {
      lines.push("## Content mix", "Spread the posts across these pillars and set each post's `pillar`:", ...pillarLines, "");
    }
  }

  if (repurpose) {
    lines.push(
      "## Repurposing",
      "- Extract the key ideas from the source and rewrite them natively for each platform.",
      "- Preserve the message and facts; change format, length and style to fit the platform.",
      "- Each post should stand on its own and deliver one clear idea.",
      "",
    );
  }

  if (brief.context?.trim()) {
    lines.push("## Research notes (reference only — verify before stating as fact)", brief.context.trim(), "");
  }

  lines.push(
    "## What to produce",
    `Exactly ${total} post${total === 1 ? "" : "s"}: ${platforms.map((p) => `${perPlatform} for ${p}`).join(", ")}.`,
    perPlatform > 1 ? "Posts for the same platform must take clearly different angles." : "",
    brief.withImagePrompts
      ? "Every post needs an `imageSubject`: what the photo or visual shows, in one or two concrete sentences. No text, logos or UI in the image."
      : "Set `imageSubject` to null.",
    "Put hashtags only in `hashtags`, never inside `copy`.",
    "",
    "## Platform rules",
    ...platforms.map((p) => PLATFORM_RULES[p]),
  );

  return lines.filter((l, i, arr) => !(l === "" && arr[i - 1] === "")).join("\n");
}

/** "#AI #ml", "ai", "#Ai" → ["#AI", "#ml"] — split, prefix, strip punctuation, de-duplicate case-insensitively. */
export function normalizeHashtags(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags.flatMap((t) => t.split(/[\s,]+/))) {
    const tag = `#${raw.replace(/^#+/, "").replace(/[^\p{L}\p{N}_]/gu, "")}`;
    const key = tag.toLowerCase();
    if (tag.length > 1 && !seen.has(key)) {
      seen.add(key);
      out.push(tag);
    }
  }
  return out;
}

/**
 * Move trailing hashtag-only lines out of the copy. Models sometimes put hashtags
 * in both places, which publishes them twice.
 */
export function splitTrailingHashtags(copy: string): { copy: string; tags: string[] } {
  const lines = copy.trimEnd().split("\n");
  const tags: string[] = [];
  while (lines.length > 1) {
    const words = lines[lines.length - 1]!.trim().split(/\s+/).filter(Boolean);
    if (words.length > 0 && words.every((w) => /^#[\p{L}\p{N}_]+[.,!?;:]*$/u.test(w))) {
      tags.unshift(...words.map((w) => w.replace(/[.,!?;:]+$/, "")));
      lines.pop();
    } else if (words.length === 0) {
      lines.pop();
    } else break;
  }
  return { copy: lines.join("\n").trimEnd(), tags };
}

export function checkPost(kit: BrandKit, post: Omit<GeneratedPost, "issues" | "id">): string[] {
  const issues: string[] = [];
  const full = `${post.copy}\n\n${post.hashtags.join(" ")}`.trim();
  const limit = PLATFORM_CHAR_LIMITS[post.platform];
  if (full.length > limit) issues.push(`${full.length} characters exceeds the ${post.platform} limit of ${limit}`);
  const lower = post.copy.toLowerCase();
  for (const word of kit.voice?.wordsToAvoid ?? []) {
    const w = word.trim().toLowerCase();
    if (!w) continue;
    const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(w)}($|[^\\p{L}\\p{N}])`, "u");
    if (pattern.test(lower)) issues.push(`uses avoided word "${word}"`);
  }
  if (!post.copy.trim()) issues.push("empty copy");
  return issues;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Internal: write posts with an existing context (shared with the pipeline). */
export async function writePosts(ctx: KitContext, kit: BrandKit, brief: PostBrief): Promise<GeneratedPost[]> {
  const { platforms, perPlatform } = validateBrief(brief);
  ctx.emit({ type: "stage_start", stage: "write", message: `Writing ${platforms.length * perPlatform} post(s)` });

  const result = await generateText({
    model: ctx.models.quality,
    output: Output.object({ schema: outputSchema }),
    instructions: brandInstructions(kit, "posts"),
    prompt: buildPostPrompt(kit, brief),
    temperature: 0.7,
    abortSignal: ctx.abortSignal,
  });
  recordUsage(ctx, "write", ctx.models.quality, result.usage);

  const posts: GeneratedPost[] = result.output.posts
    .filter((p) => platforms.includes(p.platform))
    .map((p) => {
      const split = splitTrailingHashtags(p.copy);
      const hashtags = normalizeHashtags([...p.hashtags, ...split.tags]);
      const base = {
        platform: p.platform,
        copy: split.copy,
        hashtags,
        cta: p.cta.trim(),
        ...(p.pillar ? { pillar: p.pillar } : {}),
        ...(p.imageSubject?.trim() ? { imageSubject: p.imageSubject.trim() } : {}),
      };
      return { id: randomUUID(), ...base, issues: checkPost(kit, base) };
    });

  for (const platform of platforms) {
    const n = posts.filter((p) => p.platform === platform).length;
    if (n !== perPlatform) {
      ctx.emit({ type: "warning", stage: "write", message: `Asked for ${perPlatform} ${platform} post(s), got ${n}` });
    }
  }
  for (const post of posts) {
    for (const issue of post.issues) {
      ctx.emit({ type: "warning", stage: "write", message: `${post.platform} post ${post.id.slice(0, 8)}: ${issue}` });
    }
  }

  ctx.emit({ type: "stage_complete", stage: "write", message: `${posts.length} post(s) written` });
  return posts;
}

export interface GeneratePostsResult {
  posts: GeneratedPost[];
  warnings: string[];
  usage: ReturnType<typeof summarizeUsage>;
}

/** Write on-brand social posts for one or more platforms in a single model call. */
export async function generatePosts(
  kit: BrandKit,
  brief: PostBrief,
  options: KitRuntimeOptions = {},
): Promise<GeneratePostsResult> {
  const ctx = createContext(options);
  const posts = await writePosts(ctx, kit, brief);
  return { posts, warnings: ctx.warnings, usage: summarizeUsage(ctx.usage) };
}
