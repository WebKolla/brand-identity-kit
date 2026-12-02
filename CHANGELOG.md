# Changelog

## 0.1.0 — 2026-12-02

First open-source release, extracted from a production marketing platform. The brand onboarding and asset-generation engine was ported to a standalone, provider-agnostic library and CLI. The web app, admin, auth, billing and social publishing were left out.

### Fixed while extracting

**Onboarding**
- Document and image results were matched to files by array index *after* failures were removed, so one failed upload shifted every later file's data onto the wrong file. Results now stay paired with their inputs.
- Whole documents were sent to the model with no size limit; long brand books could exceed the context window. They are now chunked and merged.
- A brand with a single image got no visual DNA (synthesis required two or more). One image is now used directly, and brands with no images get a visual DNA derived from their voice.
- The Google Fonts list had 104 families, so most real Google Fonts were reported as unavailable. It now has the full catalogue (about 1,960), with a regeneration script.
- Suggested typography used the raw extracted string ("Montserrat Bold") as the font family. It now uses the canonical family name.
- Colours extracted from guidelines counted towards completeness but were never used. They now seed the palette when none is set, flagged for review.
- Brand images were forced into four photographic styles, so logos and illustrations were described as photos. Illustration, flat-graphic and 3D styles were added.

**Generation**
- The multi-agent pipeline ignored the assembled brand kit. Copy saw only tone, pillars and word lists, and images saw only the brand name, so visual DNA, palette, audience, examples and document knowledge never reached generation. Every stage now uses the full kit.
- One image was shared across all platforms, and the generated image prompt was dropped before reaching the post. Each post now gets its own image at its platform's aspect ratio, and the prompt is kept.
- Image failures were swallowed and returned `imageUrl: null` with no reason. Failures are now reported per post.
- Choosing "twitter" with images crashed image generation (the platform had no dimensions). Platform aliases are now normalised to `x`.
- Carousel typography and colours were read from fields the stored profile never had (`headingFont`, `textOnDark`), so every carousel used defaults. They now come from the brand kit.
- Carousel defaults hard-coded the original product's own orange brand colour. Defaults are now neutral.
- Short carousels were padded with "Slide N" placeholder slides. The writer now retries once and fails clearly if the count is still wrong.
- Requests for N posts across M platforms used `round(N / M)` per platform (5 posts on 2 platforms asked for 6). Requests are now explicit per platform, and counts are checked.
- Generated images were stored as short-lived provider URLs that expired. Images are now returned as bytes.
- Research JSON parsing could throw and crash the pipeline. Research now uses structured output, is optional, and can't fail the run.
- Free-text JSON parsing was replaced with schema-validated structured output everywhere.
- The "Document insights" prompt section labelled fields such as `colours` as if they were document names.
- Hashtags could appear both in the copy and in the hashtag list. They are now de-duplicated.
- New checks: platform character limits and banned words, plus prompt-injection framing for documents and search results.

### Added
- `onboardBrand`, `buildBrandKit`, `generatePosts`, `runContentPipeline`, `generateBrandImage`, `writeCarousel`, `renderCarousel`, `enhanceBrief`, `enhanceImageSubject`.
- `brand-kit` CLI: `init`, `onboard`, `show`, `posts`, `image`, `carousel`.
- Works with any AI SDK provider. Defaults use the Vercel AI Gateway.
- Progress events, abort signals, bounded concurrency, and per-stage usage reporting.
