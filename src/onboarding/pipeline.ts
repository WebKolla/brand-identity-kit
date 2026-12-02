import { buildBrandKit, mergeInsights, type KnowledgeSource } from "../brand/kit.js";
import {
  brandProfileSchema,
  type BrandKit,
  type BrandProfile,
  type BrandProfileInput,
  type ColorPalette,
  type ExtractedInsights,
  type Typography,
  type VisualStyle,
} from "../brand/schema.js";
import {
  createContext,
  errorMessage,
  mapWithConcurrency,
  summarizeUsage,
  type KitContext,
  type KitRuntimeOptions,
} from "../config.js";
import { analyzeImage, type ImageInput } from "./analyze-image.js";
import { describeInsights, extractDocument, type DocumentInput } from "./extract-document.js";
import { matchFont, matchFonts, type FontMatch } from "./match-fonts.js";
import { synthesizeVisualDna, visualDnaFromVoice } from "./visual-dna.js";

export interface OnboardBrandInput {
  profile: BrandProfileInput;
  documents?: DocumentInput[];
  images?: ImageInput[];
  /**
   * A kit from a previous run. Its insights, sources and visual DNA are kept and
   * merged with anything new, so you can add documents incrementally.
   */
  previousKit?: BrandKit;
  /**
   * When no images are supplied (and there's no previous visual DNA or explicit style),
   * derive a starting visual DNA from the brand's voice. Default: true.
   */
  deriveVisualStyle?: boolean;
}

export interface SourceReport {
  name: string;
  ok: boolean;
  detail: string;
}

export interface OnboardBrandResult {
  kit: BrandKit;
  report: {
    documents: SourceReport[];
    images: SourceReport[];
    fonts: FontMatch[];
    suggested: string[];
    warnings: string[];
    usage: ReturnType<typeof summarizeUsage>;
  };
}

/**
 * Turn a brand profile plus its guideline documents and images into a BrandKit.
 *
 * Stages: extract-documents ∥ analyze-images → match-fonts ∥ visual-dna → assemble.
 * A failed document or image never aborts the run; it is reported and skipped.
 */
export async function onboardBrand(
  input: OnboardBrandInput,
  options: KitRuntimeOptions = {},
): Promise<OnboardBrandResult> {
  const ctx = createContext(options);
  const profile = brandProfileSchema.parse(input.profile);
  const documents = input.documents ?? [];
  const images = input.images ?? [];

  // ---- Stage 1: extraction (documents and images in parallel) -------------
  const [docResults, imageResults] = await Promise.all([
    runStage(ctx, "extract-documents", documents.length, `Extracting brand data from ${documents.length} document(s)`, () =>
      mapWithConcurrency(documents, ctx.concurrency, (doc) => extractDocument(ctx, doc)),
    ),
    runStage(ctx, "analyze-images", images.length, `Analysing ${images.length} brand image(s)`, () =>
      mapWithConcurrency(images, ctx.concurrency, (img) => analyzeImage(ctx, img)),
    ),
  ]);

  // Results are index-aligned with their inputs (mapWithConcurrency preserves order),
  // so a failure for one file can never shift another file's data onto it.
  const docReports: SourceReport[] = [];
  const sources: KnowledgeSource[] = [];
  (docResults ?? []).forEach((res, i) => {
    const name = documents[i]!.name;
    if (res.status === "fulfilled") {
      sources.push({ name, kind: "document", summary: res.value.summary, insights: res.value.insights });
      docReports.push({ name, ok: true, detail: `Found ${describeInsights(res.value.insights)}` });
    } else {
      const message = `Could not read "${name}": ${errorMessage(res.reason)}`;
      ctx.emit({ type: "warning", stage: "extract-documents", message });
      docReports.push({ name, ok: false, detail: errorMessage(res.reason) });
    }
  });

  const imageReports: SourceReport[] = [];
  const imageStyles: VisualStyle[] = [];
  (imageResults ?? []).forEach((res, i) => {
    const name = images[i]!.name;
    if (res.status === "fulfilled") {
      imageStyles.push(res.value.style);
      sources.push({ name, kind: "image", summary: `${res.value.style.style.primary}; ${res.value.style.style.mood}` });
      imageReports.push({ name, ok: true, detail: `${res.value.style.style.primary}, ${res.value.style.style.mood}` });
    } else {
      const message = `Could not analyse "${name}": ${errorMessage(res.reason)}`;
      ctx.emit({ type: "warning", stage: "analyze-images", message });
      imageReports.push({ name, ok: false, detail: errorMessage(res.reason) });
    }
  });

  // A source processed again replaces its earlier contribution instead of piling up.
  const previousSources = (input.previousKit?.knowledge?.sources ?? []).filter(
    (s) => !sources.some((n) => n.name === s.name && n.kind === s.kind),
  );
  const allSources = [...previousSources, ...sources];
  const insights = mergeInsights(...allSources.map((s) => s.insights));

  // Fill profile gaps first so voice-derived visual DNA sees what the documents said.
  const fonts = matchFonts(insights.fonts ?? []);
  const { profile: enriched, suggested } = applySuggestions(profile, insights, fonts);

  // ---- Stage 2: fonts + visual DNA ----------------------------------------
  ctx.emit({ type: "stage_start", stage: "match-fonts", message: "Matching fonts against Google Fonts" });
  ctx.emit({
    type: "stage_complete",
    stage: "match-fonts",
    message: `${fonts.filter((f) => f.googleFonts).length} of ${fonts.length} font(s) available on Google Fonts`,
    data: fonts,
  });

  let visualDna: VisualStyle | undefined;
  if (imageStyles.length > 0) {
    ctx.emit({ type: "stage_start", stage: "visual-dna", message: `Synthesising visual DNA from ${imageStyles.length} image(s)` });
    try {
      // Fold the previous DNA in so incremental runs refine rather than replace it.
      const prior = input.previousKit?.visual?.visualDna;
      visualDna = await synthesizeVisualDna(ctx, prior ? [prior, ...imageStyles] : imageStyles);
      ctx.emit({ type: "stage_complete", stage: "visual-dna", data: visualDna });
    } catch (err) {
      ctx.emit({ type: "warning", stage: "visual-dna", message: `Visual DNA synthesis failed: ${errorMessage(err)}` });
      visualDna = imageStyles[0];
    }
  } else if (input.previousKit?.visual?.visualDna) {
    visualDna = input.previousKit.visual.visualDna;
    ctx.emit({ type: "stage_skipped", stage: "visual-dna", reason: "No new images; keeping previous visual DNA" });
  } else if (input.deriveVisualStyle !== false && !enriched.visual?.style) {
    ctx.emit({ type: "stage_start", stage: "visual-dna", message: "No images supplied — deriving visual DNA from brand voice" });
    try {
      visualDna = await visualDnaFromVoice(ctx, enriched);
      ctx.emit({ type: "stage_complete", stage: "visual-dna", data: visualDna });
    } catch (err) {
      ctx.emit({ type: "warning", stage: "visual-dna", message: `Could not derive visual DNA: ${errorMessage(err)}` });
    }
  } else {
    ctx.emit({ type: "stage_skipped", stage: "visual-dna", reason: "No images and an explicit style is set" });
  }

  // ---- Stage 3: assemble ------------------------------------------------------
  ctx.emit({ type: "stage_start", stage: "assemble", message: "Assembling brand kit" });
  const kit = buildBrandKit(enriched, {
    sources: allSources,
    visualDna,
    suggested,
  });
  ctx.emit({
    type: "stage_complete",
    stage: "assemble",
    message: `Brand kit ready — ${kit.meta.completeness}% complete`,
    data: { completeness: kit.meta.completeness },
  });

  return {
    kit,
    report: {
      documents: docReports,
      images: imageReports,
      fonts,
      suggested,
      warnings: ctx.warnings,
      usage: summarizeUsage(ctx.usage),
    },
  };
}

async function runStage<T>(
  ctx: KitContext,
  stage: string,
  count: number,
  message: string,
  fn: () => Promise<T>,
): Promise<T | undefined> {
  if (count === 0) {
    ctx.emit({ type: "stage_skipped", stage, reason: "Nothing to process" });
    return undefined;
  }
  ctx.emit({ type: "stage_start", stage, message });
  const result = await fn();
  ctx.emit({ type: "stage_complete", stage });
  return result;
}

/**
 * Fill gaps in the human-authored profile from extracted data. Never overwrites
 * something the user set; every filled field is returned in `suggested` for review.
 */
export function applySuggestions(
  profile: BrandProfile,
  insights: Partial<ExtractedInsights>,
  fonts: FontMatch[],
): { profile: BrandProfile; suggested: string[] } {
  const suggested: string[] = [];
  const next: BrandProfile = structuredClone(profile);

  // Typography — use canonical Google Fonts spelling (the original used the raw
  // "Montserrat Bold" string, which then failed to load as a font family).
  const typography: Typography = { ...next.visual?.typography };
  if (typography.heading?.family) typography.heading = annotateFont(typography.heading);
  if (typography.body?.family) typography.body = annotateFont(typography.body);
  if (!typography.heading?.family && !typography.body?.family && fonts.length > 0) {
    const [first, second] = fonts;
    typography.heading = { family: first!.family, googleFonts: first!.googleFonts, ...(first!.url ? { url: first!.url } : {}) };
    suggested.push("visual.typography.heading");
    const body = second ?? first!;
    typography.body = { family: body.family, googleFonts: body.googleFonts, ...(body.url ? { url: body.url } : {}) };
    suggested.push("visual.typography.body");
  }

  // Palette — the original only counted extracted colours towards completeness and
  // never used them, so documents with brand colours still produced off-brand images.
  let palette: ColorPalette | undefined = next.visual?.palette;
  const hasPalette =
    !!palette &&
    (Object.values(palette).some((v) => typeof v === "string" && v.length > 0) || Object.keys(palette.extra ?? {}).length > 0);
  const colours = (insights.colours ?? []).filter((c) => /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c));
  if (!hasPalette && colours.length > 0) {
    const [primary, secondary, accent, ...rest] = colours;
    palette = {
      primary,
      ...(secondary ? { secondary } : {}),
      ...(accent ? { accent } : {}),
      ...(rest.length > 0 ? { extra: Object.fromEntries(rest.slice(0, 6).map((c, i) => [`colour${i + 4}`, c])) } : {}),
    };
    suggested.push("visual.palette");
  }

  next.visual = { ...next.visual, typography, ...(palette ? { palette } : {}) };

  if (!next.voice?.tone?.trim() && (insights.toneKeywords?.length ?? 0) > 0) {
    next.voice = { ...next.voice, tone: insights.toneKeywords!.join(", ") };
    suggested.push("voice.tone");
  }
  if (!next.audience?.description?.trim() && (insights.audienceDescriptions?.length ?? 0) > 0) {
    next.audience = { ...next.audience, description: insights.audienceDescriptions!.join("; ") };
    suggested.push("audience.description");
  }
  if (!(next.audience?.competitors?.length) && (insights.competitors?.length ?? 0) > 0) {
    next.audience = { ...next.audience, competitors: [...insights.competitors!] };
    suggested.push("audience.competitors");
  }

  return { profile: next, suggested };
}

/** Add Google Fonts metadata to a user-set font without overwriting anything they wrote. */
function annotateFont<T extends { family: string; googleFonts?: boolean; url?: string }>(font: T): T {
  if (font.googleFonts !== undefined || font.url) return font;
  const match = matchFont(font.family);
  return { ...font, googleFonts: match.googleFonts, ...(match.url ? { url: match.url } : {}) };
}
