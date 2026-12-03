import type { Platform } from "../brand/schema.js";

export const PLATFORM_RULES: Record<Platform, string> = {
  linkedin: `LinkedIn:
- Professional, value-driven
- Up to 3,000 characters (sweet spot 600-1,200)
- First line is the hook (question, number, or bold statement) — no emoji in it
- Short paragraphs, generous line breaks
- End with a clear CTA or a question
- 3-5 relevant hashtags at the end`,

  instagram: `Instagram:
- Conversational, visual-first
- Up to 2,200 characters (sweet spot 300-600)
- First line must work as the preview — make it count
- Line breaks and emoji for scannability
- End with a CTA (comment, save, share, link in bio)
- 5-15 targeted hashtags in a separate block after the caption`,

  x: `X (Twitter):
- Punchy and direct
- 280 characters maximum, including hashtags
- Front-load the key message; every word earns its place
- 0-2 hashtags, integrated naturally
- Opinionated, quotable lines perform well`,

  facebook: `Facebook:
- Warm, community-focused, shareable
- Sweet spot 100-500 characters
- Questions and conversation starters drive engagement
- Emoji welcome, not excessive
- 0-3 hashtags
- End with a CTA that invites comments or shares`,

  tiktok: `TikTok caption:
- Casual, authentic, trend-aware
- Sweet spot 100-300 characters
- Hook in the first three words
- Casual language and emoji
- 3-5 niche hashtags (mix broad and specific)
- CTA: follow, comment, duet, stitch`,

  threads: `Threads:
- Conversational, real-time, reply-friendly
- 500 characters maximum
- Open with a relatable observation, question, or hot take
- Minimal or no hashtags (0-1 topic tag max)
- Short, natural sentences that invite replies`,

  bluesky: `Bluesky:
- Concise, community-oriented, authentic
- 300 graphemes/characters maximum
- Direct, personality-forward framing without corporate jargon
- 0-2 relevant hashtags, naturally placed
- Encourage discussion or sharing`,
};

/** Hard character limits used to validate generated copy. */
export const PLATFORM_CHAR_LIMITS: Record<Platform, number> = {
  linkedin: 3000,
  instagram: 2200,
  x: 280,
  facebook: 63206,
  tiktok: 2200,
  threads: 500,
  bluesky: 300,
};

export type ImageFormat = "square" | "portrait" | "landscape" | "story";

export const FORMAT_ASPECT_RATIO: Record<ImageFormat, `${number}:${number}`> = {
  square: "1:1",
  portrait: "4:5",
  landscape: "16:9",
  story: "9:16",
};

/** Every platform has a default — the original crashed on "twitter" because it had none. */
export const DEFAULT_POST_FORMAT: Record<Platform, ImageFormat> = {
  linkedin: "landscape",
  instagram: "square",
  x: "landscape",
  facebook: "landscape",
  tiktok: "story",
  threads: "portrait",
  bluesky: "landscape",
};

export const DEFAULT_CAROUSEL_FORMAT: Record<Platform, ImageFormat> = {
  linkedin: "portrait",
  instagram: "portrait",
  x: "square",
  facebook: "square",
  tiktok: "story",
  threads: "portrait",
  bluesky: "square",
};
