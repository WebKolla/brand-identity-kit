import { generateText, Output } from "ai";
import { z } from "zod";
import { normalizePlatform, type BrandKit, type Platform } from "../brand/schema.js";
import {
  createContext,
  errorMessage,
  mapWithConcurrency,
  recordUsage,
  summarizeUsage,
  type KitRuntimeOptions,
} from "../config.js";
import { brandInstructions } from "../prompts/brand-instructions.js";
import { buildSlidePrompt } from "../prompts/image-prompt.js";
import { DEFAULT_CAROUSEL_FORMAT, FORMAT_ASPECT_RATIO, PLATFORM_RULES, type ImageFormat } from "../prompts/platforms.js";
import { MAX_BRIEF_CHARS, normalizeHashtags } from "./posts.js";
import { renderImage, type BrandImage } from "./images.js";

export const MIN_SLIDES = 3;
export const MAX_SLIDES = 12;
const MAX_HEADING_WORDS = 10;
const MAX_BODY_WORDS = 30;

export interface CarouselBrief {
  brief: string;
  platform: Platform | string;
  /** 3–12. Default 6. */
  slides?: number;
  mode?: "original" | "repurpose";
}

export interface CarouselSlide {
  index: number;
  heading: string;
  body: string;
  /** Background scene for the slide image (no text). */
  visual: string;
}

export interface Carousel {
  platform: Platform;
  caption: string;
  hashtags: string[];
  cta: string;
  slides: CarouselSlide[];
  issues: string[];
}

const carouselSchema = z.object({
  caption: z.string().describe("Post caption, 1-3 sentences"),
  hashtags: z.array(z.string()),
  cta: z.string().describe("Call to action, 3-10 words"),
  slides: z.array(
    z.object({
      heading: z.string().describe(`At most ${MAX_HEADING_WORDS} words`),
      body: z.string().describe(`At most ${MAX_BODY_WORDS} words`),
      visual: z
        .string()
        .describe("What the background image shows: scene, subject, setting. Never mention text, fonts or overlays."),
    }),
  ),
});

const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

function carouselPrompt(brief: CarouselBrief, platform: Platform, count: number, correction?: string): string {
  const repurpose = brief.mode === "repurpose";
  return [
    repurpose
      ? `Break the source content below into a ${count}-slide carousel for ${platform}.`
      : `Write a ${count}-slide carousel for ${platform} from this brief.`,
    "",
    repurpose ? "## Source content" : "## Brief",
    brief.brief.trim(),
    "",
    "## Structure",
    "- Slide 1 — Hook: a bold claim, sharp question, or number + promise that stops the scroll.",
    "- Slide 2 — Context: why this matters; the problem or opportunity.",
    `- Slides 3 to ${count - 1} — Value: one clear, specific point per slide.`,
    `- Slide ${count} — Call to action: warm, direct, one action.`,
    "",
    "## Slide rules",
    `- heading: at most ${MAX_HEADING_WORDS} words; bold and scannable.`,
    `- body: at most ${MAX_BODY_WORDS} words; plain language.`,
    "- visual: a concrete scene for the background image. Keep the lower third visually quiet — text will sit there.",
    "",
    "## Caption rules",
    PLATFORM_RULES[platform],
    "",
    `Return exactly ${count} slides.`,
    correction ? `\nIMPORTANT: ${correction}` : "",
  ].join("\n");
}

/** Write carousel copy (slides, caption, hashtags) in the brand voice. */
export async function writeCarousel(
  kit: BrandKit,
  brief: CarouselBrief,
  options: KitRuntimeOptions = {},
): Promise<{ carousel: Carousel; warnings: string[]; usage: ReturnType<typeof summarizeUsage> }> {
  if (!brief.brief?.trim()) throw new Error("A brief is required");
  if (brief.brief.length > MAX_BRIEF_CHARS) throw new Error(`Brief is too long (max ${MAX_BRIEF_CHARS} chars)`);
  const platform = normalizePlatform(brief.platform);
  const count = brief.slides ?? 6;
  if (!Number.isInteger(count) || count < MIN_SLIDES || count > MAX_SLIDES) {
    throw new Error(`slides must be an integer from ${MIN_SLIDES} to ${MAX_SLIDES}`);
  }

  const ctx = createContext(options);
  ctx.emit({ type: "stage_start", stage: "carousel-copy", message: `Writing a ${count}-slide carousel` });

  const attempt = async (correction?: string) => {
    const result = await generateText({
      model: ctx.models.quality,
      output: Output.object({ schema: carouselSchema }),
      instructions: brandInstructions(kit, "carousels"),
      prompt: carouselPrompt(brief, platform, count, correction),
      temperature: 0.7,
      abortSignal: ctx.abortSignal,
    });
    recordUsage(ctx, "carousel-copy", ctx.models.quality, result.usage);
    return result.output;
  };

  let output = await attempt();
  if (output.slides.length < count) {
    // The original padded short carousels with "Slide N" placeholders. Retry once instead,
    // and keep whichever attempt is usable. (Too many slides are simply trimmed.)
    ctx.emit({
      type: "stage_update",
      stage: "carousel-copy",
      message: `Model returned ${output.slides.length} slides instead of ${count}; retrying`,
    });
    const retry = await attempt(`The previous answer had ${output.slides.length} slides. Return exactly ${count}.`);
    if (retry.slides.length > output.slides.length) output = retry;
  }
  if (output.slides.length < count) {
    throw new Error(`Model returned ${output.slides.length} slides; ${count} were requested`);
  }

  const slides = output.slides.slice(0, count).map((s, i) => ({
    index: i + 1,
    heading: s.heading.trim(),
    body: s.body.trim(),
    visual: s.visual.trim(),
  }));

  const issues: string[] = [];
  for (const s of slides) {
    if (wordCount(s.heading) > MAX_HEADING_WORDS) issues.push(`slide ${s.index} heading has ${wordCount(s.heading)} words`);
    if (wordCount(s.body) > MAX_BODY_WORDS) issues.push(`slide ${s.index} body has ${wordCount(s.body)} words`);
  }
  for (const issue of issues) ctx.emit({ type: "warning", stage: "carousel-copy", message: issue });

  const hashtags = normalizeHashtags(output.hashtags);

  ctx.emit({ type: "stage_complete", stage: "carousel-copy" });
  return {
    carousel: { platform, caption: output.caption.trim(), hashtags, cta: output.cta.trim(), slides, issues },
    warnings: ctx.warnings,
    usage: summarizeUsage(ctx.usage),
  };
}

export interface RenderedSlide extends CarouselSlide {
  image?: BrandImage;
  prompt: string;
  error?: string;
}

/**
 * Render each slide as an image with its heading and body set in the brand's
 * fonts and colours. Slides render in parallel (bounded); one failure does not stop the rest.
 */
export async function renderCarousel(
  kit: BrandKit,
  carousel: Carousel,
  options: KitRuntimeOptions & { format?: ImageFormat; onlySlides?: number[] } = {},
): Promise<{ slides: RenderedSlide[]; warnings: string[]; usage: ReturnType<typeof summarizeUsage> }> {
  const ctx = createContext({ ...options, concurrency: options.concurrency ?? 3 });
  const aspectRatio = FORMAT_ASPECT_RATIO[options.format ?? DEFAULT_CAROUSEL_FORMAT[carousel.platform]];
  const targets = carousel.slides.filter((s) => !options.onlySlides || options.onlySlides.includes(s.index));

  ctx.emit({ type: "stage_start", stage: "carousel-render", message: `Rendering ${targets.length} slide(s) at ${aspectRatio}` });
  const results = await mapWithConcurrency(targets, ctx.concurrency, async (slide) => {
    const prompt = buildSlidePrompt(kit, slide, { index: slide.index, total: carousel.slides.length });
    const [image] = await renderImage(ctx, "carousel-render", prompt, aspectRatio);
    ctx.emit({ type: "stage_update", stage: "carousel-render", message: `Slide ${slide.index} done` });
    return { ...slide, prompt, ...(image ? { image } : {}) };
  });

  const slides: RenderedSlide[] = results.map((res, i) => {
    const slide = targets[i]!;
    if (res.status === "fulfilled") return res.value;
    const error = errorMessage(res.reason);
    ctx.emit({ type: "warning", stage: "carousel-render", message: `Slide ${slide.index} failed: ${error}` });
    return { ...slide, prompt: buildSlidePrompt(kit, slide, { index: slide.index, total: carousel.slides.length }), error };
  });
  ctx.emit({ type: "stage_complete", stage: "carousel-render" });

  return { slides, warnings: ctx.warnings, usage: summarizeUsage(ctx.usage) };
}
