import { generateText } from "ai";
import { brandDisplayName } from "../brand/kit.js";
import type { BrandKit } from "../brand/schema.js";
import { createContext, recordUsage, type KitRuntimeOptions } from "../config.js";
import { brandInstructions } from "../prompts/brand-instructions.js";

/** Sharpen a rough content brief into a specific, on-brand one. */
export async function enhanceBrief(kit: BrandKit, draft: string, options: KitRuntimeOptions = {}): Promise<string> {
  if (!draft.trim()) throw new Error("Nothing to enhance");
  const ctx = createContext(options);
  const result = await generateText({
    model: ctx.models.fast,
    instructions: `${brandInstructions(kit)}

You are now acting as a content strategist for ${brandDisplayName(kit)}. Rewrite the user's rough brief into a clear, specific, brand-aligned brief: who it's for, the one idea to land, supporting points, and the desired action. Keep the user's core idea. Do not invent facts. Output only the improved brief — no preamble.`,
    prompt: draft,
    maxOutputTokens: 600,
    abortSignal: ctx.abortSignal,
  });
  recordUsage(ctx, "enhance-brief", ctx.models.fast, result.usage);
  return result.text.trim();
}

/** Turn a rough image idea into a concrete, photographable subject description. */
export async function enhanceImageSubject(
  kit: BrandKit,
  draft: string,
  options: KitRuntimeOptions & { brief?: string } = {},
): Promise<string> {
  if (!draft.trim()) throw new Error("Nothing to enhance");
  const ctx = createContext(options);
  const result = await generateText({
    model: ctx.models.fast,
    instructions: `You are a creative director for ${brandDisplayName(kit)}. Rewrite the rough image idea as one or two concrete sentences describing exactly what the camera sees: subject, action, setting, key props. Do not describe lighting, lens or style — the brand's visual DNA adds those. No text, logos or UI in the scene. Output only the description.`,
    prompt: `${options.brief ? `Post brief for context: ${options.brief}\n\n` : ""}Image idea: ${draft}`,
    maxOutputTokens: 200,
    abortSignal: ctx.abortSignal,
  });
  recordUsage(ctx, "enhance-image", ctx.models.fast, result.usage);
  return result.text.trim();
}
