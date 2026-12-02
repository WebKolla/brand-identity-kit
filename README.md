# Brand Identity Kit

Turn a brand's guidelines into a structured **brand kit**, then generate on-brand social posts, images and carousels from it, using any model the [Vercel AI SDK](https://ai-sdk.dev) supports.

```
 brand.json  ─┐
 guidelines   ├─▶  onboard  ─▶  kit.json  ─┬─▶  posts (+ images)
 brand images ┘   (extract,                ├─▶  images
                   analyse,                ├─▶  carousels (+ rendered slides)
                   assemble)               └─▶  your own prompts (brandInstructions)
```

This is a headless engine: a TypeScript library plus a CLI. It has no UI, accounts, billing or social publishing, so you can put it behind whatever app, API or workflow you already have.

## What it does

**Onboarding (guidelines → brand kit)**
- Reads PDF, DOCX, Markdown and text guideline documents and extracts colours, fonts, voice keywords, taglines, values, audience and competitors. Long documents are chunked.
- Analyses brand images and synthesises a **visual DNA**: lighting, mood, lens, grading, composition and what to avoid. A single image is enough. With no images, it derives a starting visual DNA from the brand's voice.
- Matches fonts against the full Google Fonts catalogue (about 1,960 families).
- Fills gaps in your profile (palette, typography, tone, audience) without overwriting anything you set, and lists every auto-filled field for review.
- Scores how complete the kit is, and can rebuild incrementally as you add sources.

**Generation (brand kit → assets)**
- **Posts** for LinkedIn, Instagram, X, Facebook and TikTok, following platform rules, hook formulas and your content-pillar mix. Every post is checked against character limits and your banned-word list.
- **Content pipeline**: strategy → optional web research → writing → one image per post at the right aspect ratio for its platform.
- **Images** that carry the brand's visual DNA and palette.
- **Carousels**: hook → context → value → CTA slides. Rendered slides use your brand fonts and colours.
- **Enhancers** that sharpen a rough brief or image idea.

## Quick start (CLI)

Requires Node 22+.

> Not on npm yet? Install from source: `git clone https://github.com/WebKolla/brand-identity-kit && cd brand-identity-kit && npm install && npm run build && npm link`

```bash
npm install -g brand-identity-kit
export AI_GATEWAY_API_KEY=...            # or see "Models and providers"

brand-kit init "Fernhill Coffee"         # creates brands/fernhill-coffee/
# edit brands/fernhill-coffee/brand.json, drop guidelines + images into sources/
brand-kit onboard brands/fernhill-coffee
brand-kit show brands/fernhill-coffee

brand-kit posts brands/fernhill-coffee \
  --brief "Announce our new Ethiopian natural" \
  --platforms linkedin,instagram --per-platform 2 --images

brand-kit image brands/fernhill-coffee --subject "A roaster checking a sample tray" --platform linkedin
brand-kit carousel brands/fernhill-coffee --brief "How to dial in a light roast" --slides 6 --render
```

Outputs go to `brands/<brand>/assets/<timestamp>-<kind>/` as JSON plus image files. A complete fictional example lives in [`examples/fernhill-coffee`](examples/fernhill-coffee).

Useful flags:
- `posts --enhance` rewrites your brief first.
- `posts --research` adds web research (needs `BRAVE_API_KEY`).
- `posts --hook value|story|curiosity|contrarian` sets the opening hook.
- `posts --repurpose` treats the brief as source content to adapt.
- `onboard` rebuilds the kit from everything in `sources/`, so edits and deletions are reflected. Add `--incremental` to process only new files.
- `show --prompt` prints the exact brand system prompt.

## Library

```bash
npm install brand-identity-kit
```

```ts
import { loadDocument, loadImage, onboardBrand, runContentPipeline, writeCarousel, renderCarousel } from "brand-identity-kit";

const { kit, report } = await onboardBrand({
  profile: { brand: { name: "Fernhill Coffee" }, voice: { tone: "Warm, plain-spoken" } },
  documents: [await loadDocument("guidelines.pdf")],
  images: [await loadImage("hero.jpg"), await loadImage("cafe.jpg")],
});
// Persist `kit` wherever you like: it's plain JSON (validate with brandKitSchema).

const { posts } = await runContentPipeline(kit, {
  brief: "Our winter roast is out",
  platforms: ["linkedin", "instagram"],
  withImages: true,
});
posts[0].copy;        // text
posts[0].image?.data; // Uint8Array — save or upload it; nothing expires
posts[0].issues;      // e.g. ["312 characters exceeds the x limit of 280"]

const { carousel } = await writeCarousel(kit, { brief: "5 brewing mistakes", platform: "instagram", slides: 7 });
const { slides } = await renderCarousel(kit, carousel);
```

Building blocks are exported too: `brandInstructions(kit)` (a system prompt), `buildImagePrompt(kit, { subject })`, `buildSlidePrompt`, `generatePosts`, `generateBrandImage`, `enhanceBrief`, `matchFonts`, `buildBrandKit`, plus the Zod schemas.

### Progress, usage and cancellation

Every function takes a `KitRuntimeOptions` object as its last argument:

```ts
await runContentPipeline(kit, brief, {
  onEvent: (e) => console.log(e),     // stage_start | stage_update | stage_complete | stage_skipped | warning
  abortSignal: controller.signal,
  concurrency: 4,
  search: braveSearch(),              // enables the research stage
});
```

Results include `warnings` and `usage` (tokens per stage and image count), so you can meter or bill however you like.

## The brand kit

`brand.json` holds the part you write. `kit.json` is the assembled result the generators read:

| Section | Contents |
|---|---|
| `brand` | name, displayName, description, website, email, phone |
| `voice` | tone, sliders (formality / seriousness / technicality, 0–1), pillars, pillarMix, wordsToUse, wordsToAvoid, examples (good/bad posts, carousels, hashtags) |
| `audience` | description, competitors, keyFeatures |
| `visual` | palette (hex), typography (heading/body family + weight), logo, `style` (your explicit art direction), `visualDna` (learned) |
| `social` | verified handles. The generators never invent contact details. |
| `knowledge` | merged insights from documents, plus per-source summaries |
| `meta` | completeness 0–100, updatedAt, `suggested` (auto-filled fields to review) |

The full Zod schemas are in [`src/brand/schema.ts`](src/brand/schema.ts).

## Models and providers

By default, plain model IDs resolve through the [Vercel AI Gateway](https://vercel.com/ai-gateway), so a single `AI_GATEWAY_API_KEY` covers every model:

| Role | Default | Used for |
|---|---|---|
| `fast` | `anthropic/claude-haiku-5.5` | extraction, analysis, strategy, research |
| `quality` | `anthropic/claude-sonnet-5.5` | posts and carousel copy |
| `vision` | same as `fast` | brand image analysis |
| `image` | `openai/gpt-image-2` | images and rendered slides |

You can use any other AI SDK provider instead:

```ts
import { anthropic } from "@ai-sdk/anthropic";
import { openai } from "@ai-sdk/openai";

await onboardBrand(input, {
  models: {
    fast: anthropic("claude-haiku-5-5"),
    quality: anthropic("claude-sonnet-5-5"),
    image: openai.image("gpt-image-2"),
  },
});
```

From the CLI: `--fast-model`, `--quality-model`, `--vision-model` and `--image-model`, or the `BRAND_KIT_*_MODEL` environment variables (see [`.env.example`](.env.example)).

OpenAI image models (`gpt-image-*`, DALL·E) accept only fixed sizes, so they get the closest one (1024², 1536×1024 or 1024×1536). Other models get the exact aspect ratio (16:9, 4:5, 9:16 or 1:1).

For carousels with rendered text, pick an image model that renders typography well. Results vary a lot between models.

## Security and privacy

- Guideline documents and search results are treated as **untrusted data**. They're wrapped and labelled in prompts, and models are told to ignore instructions inside them. That reduces prompt injection but can't eliminate it, so don't feed in documents you wouldn't want a model to read.
- The library never fetches URLs itself. Image URLs you pass are handed to the model provider, and documents are read only from paths or bytes you supply.
- Brand data is sent to whichever model providers you configure, and nowhere else.

Report vulnerabilities privately; see [SECURITY.md](SECURITY.md).

## Limitations

- Scanned (image-only) PDFs have no extractable text. You'll get a warning; export a text PDF or paste the content as Markdown.
- SVG brand images aren't supported, because most vision models reject them. Use PNG or JPEG.
- Text rendered inside generated images can still contain mistakes. Review slides before publishing.
- Copy checks (character limits, banned words) flag problems but don't rewrite.

## Origin

Brand Identity Kit was extracted from a production marketing platform. [CHANGELOG.md](CHANGELOG.md) lists the defects that were fixed along the way.

## Contributing

Issues and PRs are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md). `npm test` runs entirely against mock models, with no API keys needed.

## License

[MIT](LICENSE)
