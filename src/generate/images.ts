import { generateImage } from "ai";
import { normalizePlatform, type BrandKit, type Platform, type VisualStyle } from "../brand/schema.js";
import {
  createContext,
  modelName,
  recordUsage,
  summarizeUsage,
  type ImageModelRef,
  type KitContext,
  type KitRuntimeOptions,
} from "../config.js";
import { buildImagePrompt } from "../prompts/image-prompt.js";
import { DEFAULT_POST_FORMAT, FORMAT_ASPECT_RATIO, type ImageFormat } from "../prompts/platforms.js";

export interface BrandImage {
  /** Raw image bytes — persist them yourself; nothing here expires. */
  data: Uint8Array;
  mediaType: string;
}

export interface ImageRequest {
  /** What the image should show. */
  subject: string;
  /** Picks a sensible aspect ratio. Default "instagram". */
  platform?: Platform | string;
  /** Overrides the platform default aspect ratio. */
  format?: ImageFormat;
  /** Number of variations. Default 1, max 4. */
  count?: number;
  seed?: number;
  /** Per-image art-direction tweaks on top of the brand's visual DNA. */
  styleOverride?: Partial<VisualStyle>;
  /** Allow lettering in the image. Default false. */
  allowText?: boolean;
  /** Provider-specific options, passed through to the image model. */
  providerOptions?: Parameters<typeof generateImage>[0]["providerOptions"];
}

export interface ImageResult {
  images: BrandImage[];
  prompt: string;
  aspectRatio: `${number}:${number}`;
  warnings: string[];
}

export function requireImageModel(ctx: KitContext): ImageModelRef {
  if (!ctx.models.image) {
    throw new Error("No image model configured. Pass `models.image` (any AI SDK image model or gateway model ID).");
  }
  return ctx.models.image;
}

/**
 * Some image models (OpenAI gpt-image / DALL·E) ignore `aspectRatio` and only take fixed `size`s.
 * For those we send the closest supported size; everything else gets the exact aspect ratio.
 */
const OPENAI_SIZE_FOR_RATIO: Record<string, `${number}x${number}`> = {
  "1:1": "1024x1024",
  "16:9": "1536x1024",
  "4:5": "1024x1536",
  "9:16": "1024x1536",
};

export function sizingFor(
  model: ImageModelRef,
  aspectRatio: `${number}:${number}`,
): { aspectRatio: `${number}:${number}` } | { size: `${number}x${number}` } {
  const id = modelName(model).toLowerCase();
  if (/gpt-image|dall-e/.test(id)) return { size: OPENAI_SIZE_FOR_RATIO[aspectRatio] ?? "1024x1024" };
  return { aspectRatio };
}

/** Internal: render one prompt with an existing context. */
export async function renderImage(
  ctx: KitContext,
  stage: string,
  prompt: string,
  aspectRatio: `${number}:${number}`,
  options: Pick<ImageRequest, "count" | "seed" | "providerOptions"> = {},
): Promise<BrandImage[]> {
  const model = requireImageModel(ctx);
  const n = Math.min(Math.max(options.count ?? 1, 1), 4);
  const result = await generateImage({
    model,
    prompt,
    n,
    ...sizingFor(model, aspectRatio),
    ...(options.seed !== undefined ? { seed: options.seed } : {}),
    ...(options.providerOptions ? { providerOptions: options.providerOptions } : {}),
    abortSignal: ctx.abortSignal,
  });
  for (const w of result.warnings ?? []) {
    ctx.emit({ type: "warning", stage, message: `Image model: ${"message" in w && w.message ? w.message : JSON.stringify(w)}` });
  }
  recordUsage(ctx, stage, model, undefined, result.images.length);
  return result.images.map((img) => ({ data: img.uint8Array, mediaType: img.mediaType ?? "image/png" }));
}

export function aspectRatioFor(platform: Platform, format?: ImageFormat): `${number}:${number}` {
  return FORMAT_ASPECT_RATIO[format ?? DEFAULT_POST_FORMAT[platform]];
}

/** Generate an image in the brand's visual style (visual DNA + palette + explicit art direction). */
export async function generateBrandImage(
  kit: BrandKit,
  request: ImageRequest,
  options: KitRuntimeOptions = {},
): Promise<ImageResult & { usage: ReturnType<typeof summarizeUsage> }> {
  if (!request.subject?.trim()) throw new Error("An image subject is required");
  const ctx = createContext(options);
  const platform = normalizePlatform(request.platform ?? "instagram");
  const aspectRatio = aspectRatioFor(platform, request.format);
  const prompt = buildImagePrompt(kit, {
    subject: request.subject,
    ...(request.styleOverride ? { styleOverride: request.styleOverride } : {}),
    ...(request.allowText ? { allowText: true } : {}),
  });

  ctx.emit({ type: "stage_start", stage: "image", message: `Generating ${aspectRatio} image` });
  const images = await renderImage(ctx, "image", prompt, aspectRatio, request);
  ctx.emit({ type: "stage_complete", stage: "image" });

  return { images, prompt, aspectRatio, warnings: ctx.warnings, usage: summarizeUsage(ctx.usage) };
}
