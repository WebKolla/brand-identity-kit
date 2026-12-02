// Brand data model
export * from "./brand/schema.js";
export { buildBrandKit, scoreCompleteness, mergeInsights, brandDisplayName, type BuildBrandKitOptions, type KnowledgeSource } from "./brand/kit.js";

// Runtime configuration
export {
  DEFAULT_MODELS,
  type KitModels,
  type LanguageModelRef,
  type ImageModelRef,
  type KitRuntimeOptions,
  type KitEvent,
  type SearchProvider,
  type SearchResult,
  type UsageRecord,
} from "./config.js";

// Onboarding: guidelines → BrandKit
export { onboardBrand, applySuggestions, type OnboardBrandInput, type OnboardBrandResult, type SourceReport } from "./onboarding/pipeline.js";
export { chunkText, type DocumentInput, type DocumentExtraction } from "./onboarding/extract-document.js";
export type { ImageInput, ImageAnalysis } from "./onboarding/analyze-image.js";
export { matchFont, matchFonts, stripWeightAndStyle, type FontMatch } from "./onboarding/match-fonts.js";
export { parseDocument, loadDocument, loadImage, documentTypeFor, imageMediaTypeFor, type DocumentType } from "./documents/parse.js";

// Generation: BrandKit → assets
export { generatePosts, buildPostPrompt, checkPost, splitTrailingHashtags, type PostBrief, type GeneratedPost, type GeneratePostsResult } from "./generate/posts.js";
export { runContentPipeline, type PipelineBrief, type PipelinePost, type PipelineResult, type Strategy, type Research } from "./generate/pipeline.js";
export { generateBrandImage, aspectRatioFor, type ImageRequest, type ImageResult, type BrandImage } from "./generate/images.js";
export { writeCarousel, renderCarousel, type CarouselBrief, type Carousel, type CarouselSlide, type RenderedSlide } from "./generate/carousel.js";
export { enhanceBrief, enhanceImageSubject } from "./generate/enhance.js";

// Prompt building blocks (use them with your own model calls)
export { brandInstructions } from "./prompts/brand-instructions.js";
export { buildImagePrompt, buildSlidePrompt, resolveVisualStyle } from "./prompts/image-prompt.js";
export { contactPolicySection, hasContactDetails } from "./prompts/contact-policy.js";
export { HOOK_FORMULAS, HOOK_TYPES, type HookType } from "./prompts/hooks.js";
export { PILLAR_DEFINITIONS, distributePosts } from "./prompts/pillars.js";
export { PLATFORM_RULES, PLATFORM_CHAR_LIMITS, FORMAT_ASPECT_RATIO, type ImageFormat } from "./prompts/platforms.js";

// Providers
export { braveSearch, type BraveSearchOptions } from "./providers/brave.js";
