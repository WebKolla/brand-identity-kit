import { generateText, Output } from "ai";
import { visualStyleSchema, type BrandProfile, type VisualStyle } from "../brand/schema.js";
import { recordUsage, type KitContext } from "../config.js";

const SYNTHESIZE_INSTRUCTIONS = `You are a visual brand analyst. You receive several visual-style descriptors, one per image in a brand's library. Synthesise them into ONE descriptor — the brand's visual DNA — that could direct new images consistent with the library.

- Identify the dominant patterns in style, lighting, mood, colour grading and composition. Distil; do not concatenate.
- style.primary: the most common value; break ties by what best represents the brand overall.
- keywords.include: keep terms that recur across images; aim for 6-10. keywords.avoid: merge and de-duplicate.
- If one image is an outlier (e.g. a logo among photos), let the dominant style win and do not let the outlier skew the result.`;

/**
 * Combine per-image styles into one visual DNA.
 * A single image is used as-is (the original app discarded it and fell back to generic defaults).
 */
export async function synthesizeVisualDna(ctx: KitContext, styles: VisualStyle[]): Promise<VisualStyle | undefined> {
  if (styles.length === 0) return undefined;
  if (styles.length === 1) return styles[0];

  const result = await generateText({
    model: ctx.models.fast,
    output: Output.object({ schema: visualStyleSchema }),
    instructions: SYNTHESIZE_INSTRUCTIONS,
    prompt: `${styles.length} image descriptors:\n\n${JSON.stringify(styles, null, 2)}`,
    abortSignal: ctx.abortSignal,
  });
  recordUsage(ctx, "visual-dna", ctx.models.fast, result.usage);
  return result.output;
}

const FROM_VOICE_INSTRUCTIONS = `You translate a brand's verbal identity into art direction for an AI image model.

- Ground every field in what the brand says about itself; do not invent personality.
- Map tone to lighting and mood: warm/approachable → soft diffused light, inviting; authoritative → clean directional light, neutral backgrounds; energetic → higher contrast, dynamic angles.
- Reflect the messaging pillars in settings and composition.
- If brand colours are given, describe how they should show up (props, wardrobe, backgrounds, light) in colorGrading/setting.
- keywords.avoid must include "watermark" and "garbled text".`;

/** Derive a starting visual DNA from voice + palette when a brand has no images yet. */
export async function visualDnaFromVoice(ctx: KitContext, profile: BrandProfile): Promise<VisualStyle> {
  const lines = [
    `Brand: ${profile.brand.displayName ?? profile.brand.name}`,
    profile.brand.description && `About: ${profile.brand.description}`,
    profile.voice?.tone && `Tone of voice: ${profile.voice.tone}`,
    profile.voice?.pillars?.length && `Messaging pillars: ${profile.voice.pillars.join(", ")}`,
    profile.voice?.wordsToUse?.length && `Words we use: ${profile.voice.wordsToUse.join(", ")}`,
    profile.voice?.wordsToAvoid?.length && `Words we avoid: ${profile.voice.wordsToAvoid.join(", ")}`,
    profile.audience?.description && `Audience: ${profile.audience.description}`,
    profile.visual?.palette && `Brand colours: ${JSON.stringify(profile.visual.palette)}`,
  ].filter(Boolean);

  const result = await generateText({
    model: ctx.models.fast,
    output: Output.object({ schema: visualStyleSchema }),
    instructions: FROM_VOICE_INSTRUCTIONS,
    prompt: lines.join("\n"),
    abortSignal: ctx.abortSignal,
  });
  recordUsage(ctx, "visual-dna", ctx.models.fast, result.usage);
  return result.output;
}
