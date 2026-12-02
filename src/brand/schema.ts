import { z } from "zod";

/**
 * Brand Identity Kit data model.
 *
 * A `BrandProfile` is what a human writes (or a UI collects): name, voice,
 * audience, visual preferences. A `BrandKit` is the canonical, assembled
 * object the generators consume: the profile plus everything learned from
 * the brand's documents and images, and a completeness score.
 */

// ---------------------------------------------------------------------------
// Visual style (a structured image-direction spec, sometimes called "visual DNA")
// ---------------------------------------------------------------------------

export const VISUAL_STYLE_PRIMARY = [
  "photorealistic",
  "cinematic",
  "documentary",
  "editorial",
  "illustration",
  "3d-render",
  "flat-graphic",
] as const;

export const visualStyleSchema = z.object({
  style: z.object({
    primary: z
      .enum(VISUAL_STYLE_PRIMARY)
      .describe("Dominant rendering style of the brand's imagery"),
    quality: z.string().describe("Overall finish, e.g. 'high-end commercial photography'"),
    lighting: z.string().describe("Lighting quality, direction and warmth"),
    mood: z.string().describe("Emotional tone the imagery conveys"),
  }),
  technical: z.object({
    camera: z.string().describe("Lens, depth of field, angle — or 'n/a' for non-photographic work"),
    rendering: z.string().describe("Rendering / post-processing character"),
    colorGrading: z.string().describe("Colour grading, saturation and contrast"),
  }),
  materials: z.object({
    surfaces: z.string().describe("How surfaces, products and textures appear"),
    people: z.string().describe("How people and skin are depicted, or 'no people'"),
  }),
  environment: z.object({
    setting: z.string().describe("Typical locations or backdrops"),
    timeOfDay: z.string(),
    atmosphere: z.string(),
  }),
  composition: z.object({
    perspective: z.string(),
    framing: z.string(),
    subjectPlacement: z.string(),
    negativeSpace: z.string().describe("How much breathing room / where copy could sit"),
  }),
  keywords: z.object({
    include: z.array(z.string()).describe("Short descriptors that should appear in every image prompt"),
    avoid: z.array(z.string()).describe("Visual anti-patterns to keep out of the brand's imagery"),
  }),
});
export type VisualStyle = z.infer<typeof visualStyleSchema>;

/** Deep-partial version for hand-written art direction: set only the fields you care about. */
export const visualStyleOverrideSchema = z.object({
  style: visualStyleSchema.shape.style.partial().optional(),
  technical: visualStyleSchema.shape.technical.partial().optional(),
  materials: visualStyleSchema.shape.materials.partial().optional(),
  environment: visualStyleSchema.shape.environment.partial().optional(),
  composition: visualStyleSchema.shape.composition.partial().optional(),
  keywords: visualStyleSchema.shape.keywords.partial().optional(),
});
export type VisualStyleOverride = z.infer<typeof visualStyleOverrideSchema>;

export const DEFAULT_VISUAL_STYLE: VisualStyle = {
  style: {
    primary: "photorealistic",
    quality: "commercial photography, sharp focus, high detail",
    lighting: "soft natural light, balanced exposure",
    mood: "professional, confident, approachable",
  },
  technical: {
    camera: "35mm lens, moderate depth of field, eye level",
    rendering: "clean, natural post-processing",
    colorGrading: "true-to-life colour, gentle contrast",
  },
  materials: {
    surfaces: "realistic textures and reflections",
    people: "natural skin tones, candid expressions",
  },
  environment: {
    setting: "clean, uncluttered real-world environment",
    timeOfDay: "daytime",
    atmosphere: "clear, no haze",
  },
  composition: {
    perspective: "eye level",
    framing: "rule of thirds",
    subjectPlacement: "slightly off-centre",
    negativeSpace: "moderate, room for a headline",
  },
  keywords: {
    include: ["professional", "clean", "sharp"],
    avoid: ["blurry", "distorted", "watermark", "stock-photo cliché"],
  },
};

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

const hex = z
  .string()
  .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "Expected a hex colour such as #1A73E8");

export const colorPaletteSchema = z.object({
  primary: hex.optional(),
  secondary: hex.optional(),
  accent: hex.optional(),
  /** Main text colour on light backgrounds. */
  text: hex.optional(),
  /** Text colour on dark backgrounds / photos. */
  textOnDark: hex.optional(),
  background: hex.optional(),
  /** Any additional named brand colours. */
  extra: z.record(z.string(), hex).optional(),
});
export type ColorPalette = z.infer<typeof colorPaletteSchema>;

export const fontSchema = z.object({
  family: z.string().min(1),
  weight: z.number().int().min(100).max(900).optional(),
  /** True when the family is available on Google Fonts. Filled in by onboarding. */
  googleFonts: z.boolean().optional(),
  url: z.string().optional(),
});
export type Font = z.infer<typeof fontSchema>;

export const typographySchema = z.object({
  heading: fontSchema.optional(),
  body: fontSchema.optional(),
});
export type Typography = z.infer<typeof typographySchema>;

/** 0 = casual / playful / accessible, 1 = formal / serious / technical. */
export const toneSlidersSchema = z.object({
  formality: z.number().min(0).max(1).optional(),
  seriousness: z.number().min(0).max(1).optional(),
  technicality: z.number().min(0).max(1).optional(),
});
export type ToneSliders = z.infer<typeof toneSlidersSchema>;

export const exampleGroupSchema = z.object({
  good: z.array(z.string()).optional(),
  bad: z.array(z.string()).optional(),
});
export type ExampleGroup = z.infer<typeof exampleGroupSchema>;

export const contentExamplesSchema = z.object({
  posts: exampleGroupSchema.optional(),
  carousels: exampleGroupSchema.optional(),
  hashtags: exampleGroupSchema.optional(),
  imagePrompts: exampleGroupSchema.optional(),
});
export type ContentExamples = z.infer<typeof contentExamplesSchema>;

export const PILLAR_KEYS = [
  "insights",
  "educational",
  "behind_scenes",
  "personal",
  "promotional",
] as const;
export type PillarKey = (typeof PILLAR_KEYS)[number];

export const pillarMixSchema = z.partialRecord(z.enum(PILLAR_KEYS), z.number().min(0));
export type PillarMix = z.infer<typeof pillarMixSchema>;

// ---------------------------------------------------------------------------
// BrandProfile — the human-authored input
// ---------------------------------------------------------------------------

export const brandProfileSchema = z.object({
  brand: z.object({
    name: z.string().trim().min(1, "Brand name is required"),
    displayName: z.string().optional(),
    description: z.string().optional(),
    website: z.string().optional(),
    email: z.string().optional(),
    phone: z.string().optional(),
  }),
  voice: z
    .object({
      tone: z.string().optional(),
      sliders: toneSlidersSchema.optional(),
      wordsToUse: z.array(z.string()).optional(),
      wordsToAvoid: z.array(z.string()).optional(),
      pillars: z.array(z.string()).optional(),
      pillarMix: pillarMixSchema.optional(),
      examples: contentExamplesSchema.optional(),
    })
    .optional(),
  audience: z
    .object({
      description: z.string().optional(),
      competitors: z.array(z.string()).optional(),
      keyFeatures: z.array(z.string()).optional(),
    })
    .optional(),
  visual: z
    .object({
      palette: colorPaletteSchema.optional(),
      typography: typographySchema.optional(),
      /** URL or local path to the logo. Stored for reference; not sent to models. */
      logo: z.string().optional(),
      /** Explicit art direction. Takes priority over anything learned from images. */
      style: visualStyleOverrideSchema.optional(),
    })
    .optional(),
  /** Verified social handles, e.g. { linkedin: "acme", instagram: "@acmehq" }. */
  social: z.record(z.string(), z.string()).optional(),
});
export type BrandProfile = z.infer<typeof brandProfileSchema>;
export type BrandProfileInput = z.input<typeof brandProfileSchema>;

// ---------------------------------------------------------------------------
// Extraction results (from documents)
// ---------------------------------------------------------------------------

export const extractedInsightsSchema = z.object({
  colours: z.array(z.string()).describe("Hex colour codes, e.g. '#2563EB'"),
  fonts: z.array(z.string()).describe("Font family names, e.g. 'Montserrat'"),
  toneKeywords: z.array(z.string()).describe("Voice descriptors, e.g. 'friendly', 'authoritative'"),
  taglines: z.array(z.string()).describe("Slogans, taglines, mission statements"),
  values: z.array(z.string()).describe("Brand values and principles"),
  audienceDescriptions: z.array(z.string()).describe("Target audience segments"),
  competitors: z.array(z.string()).describe("Competitor brand names mentioned"),
});
export type ExtractedInsights = z.infer<typeof extractedInsightsSchema>;

export const INSIGHT_KEYS = Object.keys(extractedInsightsSchema.shape) as (keyof ExtractedInsights)[];

export function emptyInsights(): ExtractedInsights {
  return {
    colours: [],
    fonts: [],
    toneKeywords: [],
    taglines: [],
    values: [],
    audienceDescriptions: [],
    competitors: [],
  };
}

// ---------------------------------------------------------------------------
// BrandKit — the assembled, canonical object
// ---------------------------------------------------------------------------

export const brandKitSchema = brandProfileSchema.extend({
  visual: z
    .object({
      palette: colorPaletteSchema.optional(),
      typography: typographySchema.optional(),
      logo: z.string().optional(),
      style: visualStyleOverrideSchema.optional(),
      /** Learned from the brand's images (or derived from its voice when there are none). */
      visualDna: visualStyleSchema.optional(),
    })
    .optional(),
  knowledge: z
    .object({
      insights: extractedInsightsSchema.partial().optional(),
      sources: z
        .array(
          z.object({
            name: z.string(),
            kind: z.enum(["document", "image"]),
            summary: z.string().optional(),
            /** What this source contributed, so re-processing it replaces rather than piles up. */
            insights: extractedInsightsSchema.partial().optional(),
          }),
        )
        .optional(),
    })
    .optional(),
  meta: z.object({
    schemaVersion: z.literal(1),
    completeness: z.number().min(0).max(100),
    updatedAt: z.string(),
    /** Which fields onboarding filled in automatically (so a UI can flag them for review). */
    suggested: z.array(z.string()).optional(),
  }),
});
export type BrandKit = z.infer<typeof brandKitSchema>;

// ---------------------------------------------------------------------------
// Platforms
// ---------------------------------------------------------------------------

export const PLATFORMS = ["linkedin", "instagram", "x", "facebook", "tiktok", "threads", "bluesky"] as const;
export type Platform = (typeof PLATFORMS)[number];

const PLATFORM_ALIASES: Record<string, Platform> = {
  linkedin: "linkedin",
  instagram: "instagram",
  ig: "instagram",
  x: "x",
  twitter: "x",
  xcom: "x",
  "x.com": "x",
  facebook: "facebook",
  fb: "facebook",
  tiktok: "tiktok",
  threads: "threads",
  "threads.net": "threads",
  bluesky: "bluesky",
  bsky: "bluesky",
  "bsky.app": "bluesky",
};

/** Normalise user input such as "Twitter" or "xcom" to a supported platform. */
export function normalizePlatform(value: string): Platform {
  const platform = PLATFORM_ALIASES[value.trim().toLowerCase()];
  if (!platform) {
    throw new Error(`Unsupported platform "${value}". Use one of: ${PLATFORMS.join(", ")}`);
  }
  return platform;
}
