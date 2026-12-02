import { generateText, Output } from "ai";
import { visualStyleSchema, type VisualStyle } from "../brand/schema.js";
import { recordUsage, type KitContext } from "../config.js";

export interface ImageInput {
  /** File name or label. */
  name: string;
  /** Raw bytes, a base64 string, or an http(s) URL. */
  data: Uint8Array | string | URL;
  /** e.g. "image/png". Recommended for raw bytes. */
  mediaType?: string;
}

export interface ImageAnalysis {
  name: string;
  style: VisualStyle;
}

const INSTRUCTIONS = `You are a visual brand analyst. Describe the visual DNA of the image you are given — the qualities someone would need to create NEW images that feel like they belong to the same brand.

Cover: rendering style, lighting, mood, camera/lens character, colour grading, how surfaces and people are depicted, setting, composition and use of negative space.

For non-photographic work (logos, illustrations, icons, UI, infographics) choose the closest style.primary ("illustration", "flat-graphic", "3d-render", "editorial") and describe what is visible rather than inventing camera details — use "n/a" where a field genuinely does not apply.

Be specific: every field should reflect something you can actually see. keywords.include: 4-8 short descriptors. keywords.avoid: 3-6 things that would clash with this look.`;

function toImagePart(input: ImageInput) {
  const data =
    input.data instanceof URL
      ? input.data
      : typeof input.data === "string" && /^https?:\/\//i.test(input.data)
        ? new URL(input.data)
        : input.data;
  // "image" (generic) lets the SDK detect the exact subtype when it isn't known.
  return { type: "file" as const, data, mediaType: input.mediaType ?? "image", filename: input.name };
}

export async function analyzeImage(ctx: KitContext, input: ImageInput): Promise<ImageAnalysis> {
  ctx.emit({ type: "stage_update", stage: "analyze-images", message: `Studying "${input.name}"…` });

  const result = await generateText({
    model: ctx.models.vision,
    output: Output.object({ schema: visualStyleSchema }),
    instructions: INSTRUCTIONS,
    messages: [
      {
        role: "user",
        content: [
          toImagePart(input),
          { type: "text", text: `Brand image: "${input.name}". Describe its visual DNA.` },
        ],
      },
    ],
    abortSignal: ctx.abortSignal,
  });
  recordUsage(ctx, "analyze-images", ctx.models.vision, result.usage);

  return { name: input.name, style: result.output };
}
