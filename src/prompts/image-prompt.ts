import {
  DEFAULT_VISUAL_STYLE,
  type BrandKit,
  type ColorPalette,
  type Typography,
  type VisualStyle,
} from "../brand/schema.js";
import { hasContactDetails } from "./contact-policy.js";

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? (T[K] extends unknown[] ? T[K] : DeepPartial<T[K]>) : T[K] };

function mergeStyle(base: VisualStyle, override: DeepPartial<VisualStyle> | undefined): VisualStyle {
  if (!override) return base;
  return {
    style: { ...base.style, ...override.style },
    technical: { ...base.technical, ...override.technical },
    materials: { ...base.materials, ...override.materials },
    environment: { ...base.environment, ...override.environment },
    composition: { ...base.composition, ...override.composition },
    keywords: {
      include: dedupe([...base.keywords.include, ...(override.keywords?.include ?? [])]),
      avoid: dedupe([...base.keywords.avoid, ...(override.keywords?.avoid ?? [])]),
    },
  };
}

function dedupe(items: string[]): string[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    const k = i.trim().toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Resolve the art direction for a brand: defaults ← visual DNA ← explicit brand style ← per-call override.
 * (The original app ignored visual DNA in the generation pipeline entirely.)
 */
export function resolveVisualStyle(kit: BrandKit, override?: DeepPartial<VisualStyle>): VisualStyle {
  let style = DEFAULT_VISUAL_STYLE;
  if (kit.visual?.visualDna) {
    // Visual DNA replaces the defaults' keywords rather than appending to them.
    style = mergeStyle({ ...DEFAULT_VISUAL_STYLE, keywords: { include: [], avoid: [] } }, kit.visual.visualDna);
  }
  style = mergeStyle(style, kit.visual?.style as DeepPartial<VisualStyle> | undefined);
  return mergeStyle(style, override);
}

export function paletteLine(palette: ColorPalette | undefined): string | undefined {
  if (!palette) return undefined;
  const named: Array<[string, string | undefined]> = [
    ["primary", palette.primary],
    ["secondary", palette.secondary],
    ["accent", palette.accent],
    ["background", palette.background],
    ...Object.entries(palette.extra ?? {}),
  ];
  const parts = named.filter(([, v]) => v).map(([k, v]) => `${k} ${v}`);
  return parts.length > 0 ? parts.join(", ") : undefined;
}

function styleLines(style: VisualStyle): string[] {
  return [
    `Style: ${style.style.primary} — ${style.style.quality}`,
    `Lighting: ${style.style.lighting}`,
    `Mood: ${style.style.mood}`,
    `Camera and rendering: ${style.technical.camera}; ${style.technical.rendering}`,
    `Colour grading: ${style.technical.colorGrading}`,
    `Materials: ${style.materials.surfaces}; people: ${style.materials.people}`,
    `Setting: ${style.environment.setting}; ${style.environment.timeOfDay}; ${style.environment.atmosphere}`,
    `Composition: ${style.composition.perspective}, ${style.composition.framing}, subject ${style.composition.subjectPlacement}, negative space ${style.composition.negativeSpace}`,
  ];
}

export interface ImagePromptOptions {
  /** What the image should show. */
  subject: string;
  /** Per-call art-direction override. */
  styleOverride?: DeepPartial<VisualStyle>;
  /** Allow lettering in the image (default false — models garble text). */
  allowText?: boolean;
}

/** Build a provider-agnostic image prompt that carries the brand's visual identity. */
export function buildImagePrompt(kit: BrandKit, options: ImagePromptOptions): string {
  const style = resolveVisualStyle(kit, options.styleOverride);
  const palette = paletteLine(kit.visual?.palette);
  const avoid = dedupe([
    ...style.keywords.avoid,
    ...(options.allowText ? [] : ["text", "lettering", "logos", "watermarks"]),
  ]);

  return [
    `Subject: ${options.subject.trim()}`,
    ...styleLines(style),
    palette && `Brand colours: ${palette}. Weave them in naturally through props, wardrobe, backgrounds or light — do not render colour swatches.`,
    style.keywords.include.length > 0 && `Include: ${style.keywords.include.join(", ")}`,
    `Avoid: ${avoid.join(", ")}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export interface SlideText {
  heading: string;
  body: string;
}

/** Defaults are neutral — the original hard-coded its own SaaS brand's orange here. */
const SLIDE_DEFAULT_TYPOGRAPHY: Required<Typography> = {
  heading: { family: "Inter", weight: 700 },
  body: { family: "Inter", weight: 400 },
};

/**
 * Prompt for a carousel slide with the copy rendered into the image.
 * Typography and colours come straight from the BrandKit — the original read
 * fields (`headingFont`, `textOnDark`) that the stored profile never had, so
 * every carousel silently fell back to defaults.
 */
export function buildSlidePrompt(
  kit: BrandKit,
  slide: SlideText & { visual: string },
  position: { index: number; total: number },
): string {
  const style = resolveVisualStyle(kit);
  const heading = { ...SLIDE_DEFAULT_TYPOGRAPHY.heading, ...kit.visual?.typography?.heading };
  const body = { ...SLIDE_DEFAULT_TYPOGRAPHY.body, ...(kit.visual?.typography?.body ?? kit.visual?.typography?.heading) };
  const palette = kit.visual?.palette;
  const textColour = palette?.textOnDark ?? "#FFFFFF";
  const accent = palette?.accent ?? palette?.primary;
  const paletteText = paletteLine(palette);

  const lines = [
    `Carousel slide ${position.index} of ${position.total}. Background scene: ${slide.visual.trim()}`,
    ...styleLines(style),
    paletteText && `Brand colours: ${paletteText}.`,
    "",
    "Render this text on the image, spelled exactly as written, and nothing else:",
    `HEADING: "${slide.heading}" — ${heading.family}, weight ${heading.weight ?? 700}, large, colour ${textColour}`,
    slide.body.trim() && `BODY: "${slide.body}" — ${body.family}, weight ${body.weight ?? 400}, medium, colour ${textColour}, directly below the heading`,
    `Layout: text in the lower third over a dark gradient (transparent to ~75% black) for contrast; generous margins; consistent placement across slides${accent ? `; a small accent bar or underline in ${accent}` : ""}.`,
    hasContactDetails(kit)
      ? "Do not add any other words, numbers, logos or watermarks."
      : "Do not add any other words, and never render a URL, email address, phone number or @handle.",
    style.keywords.include.length > 0 && `Include: ${style.keywords.include.join(", ")}`,
    `Avoid: ${dedupe([...style.keywords.avoid, "misspelled text", "extra text"]).join(", ")}`,
  ];
  return lines
    .filter((l): l is string => typeof l === "string")
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}
