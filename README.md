<div align="center">

<a href="https://github.com/WebKolla/brand-identity-kit"><img src="docs/banner.png" alt="Brand Identity Kit: turn brand guidelines into a structured brand kit, then generate on-brand posts, images and carousels" width="100%"></a>

<h3>Brand guidelines in. On-brand posts, images and carousels out.</h3>

<p>An open-source TypeScript engine that reads your brand book, learns your palette, fonts, voice and visual style,<br>
and turns them into a <code>kit.json</code> that every generator follows. Library + CLI. Any <a href="https://ai-sdk.dev">Vercel AI SDK</a> model.</p>

[![CI](https://github.com/WebKolla/brand-identity-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/WebKolla/brand-identity-kit/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-C65D3B.svg)](LICENSE)
[![Node 22+](https://img.shields.io/badge/node-%E2%89%A522.12-3B2A20.svg?logo=nodedotjs&logoColor=white)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6.svg?logo=typescript&logoColor=white)](tsconfig.json)
[![Vercel AI SDK](https://img.shields.io/badge/Vercel%20AI%20SDK-any%20model-000000.svg?logo=vercel&logoColor=white)](https://ai-sdk.dev)
[![Tests: no API keys](https://img.shields.io/badge/tests-no%20API%20keys%20needed-7A8F6B.svg)](#contributing)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-D9A066.svg)](CONTRIBUTING.md)
[![GitHub stars](https://img.shields.io/github/stars/WebKolla/brand-identity-kit?style=social)](https://github.com/WebKolla/brand-identity-kit/stargazers)

[**Quick start**](#quick-start-cli) · [**Library**](#library) · [**The brand kit**](#the-brand-kit) · [**Models**](#models-and-providers) · [**Roadmap**](#roadmap) · [**FAQ**](#faq)

</div>

<br>

<p align="center">
  <img src="docs/demo.svg" alt="Animated terminal: brand-kit onboard builds a 92% complete brand kit from guidelines and images, then brand-kit posts writes on-brand LinkedIn and Instagram posts with images" width="100%">
  <br><sub>Illustrative session using the fictional <a href="examples/fernhill-coffee">Fernhill Coffee</a> example. Copy and paths will differ on your run.</sub>
</p>

## Why Brand Identity Kit?

Ask any model for "a LinkedIn post for our brand" and you get the same beige, emoji-heavy copy everyone else gets. The model has never read your brand book. Brand Identity Kit fixes that at the source:

- 🎨 **Your brand becomes data, not a vibe.** Guidelines (PDF, DOCX, Markdown), brand photos and a few fields you fill in are distilled into one validated `kit.json`: palette, typography, voice sliders, content pillars, banned words, audience and a learned **visual DNA** (lighting, mood, lens, grading, composition).
- ✍️ **Every generator reads the whole kit.** Posts, images and carousels all use the same source of truth, so the copy sounds like you and the images look like you.
- ✅ **Checked, not just generated.** Every post is checked against platform character limits and your banned-word list. Auto-filled fields are flagged for review instead of silently overwriting what you set.
- 🔌 **Any model, no lock-in.** Claude, GPT, Gemini, Llama or anything else the Vercel AI SDK supports. One `AI_GATEWAY_API_KEY` covers them all by default.
- 🧱 **Headless by design.** No UI, accounts, billing or publishing. Drop it behind your own app, API, n8n flow or cron job. Results come back as plain JSON plus bytes, with token usage per stage so you can meter it.
- 🧪 **Production-tested.** Extracted from a live marketing platform, with 76 tests that run against mock models. See [what was fixed on the way out](CHANGELOG.md).

### Who is it for?

| You are… | Use it to… |
|---|---|
| **A developer adding AI content to a product** | Give every customer a brand kit and generate on-brand assets from your backend with one function call. |
| **An agency or freelancer** | Onboard a new client from their brand book in minutes, then batch out posts and carousels that already match. |
| **A founder doing your own marketing** | Write once what your brand sounds like, then stop re-explaining it to a chatbot every time. |

## How it works

```mermaid
flowchart LR
    subgraph IN[" Your sources "]
      B[brand.json]
      G[Guidelines<br/>PDF · DOCX · MD]
      I[Brand images]
    end
    subgraph ON[" brand-kit onboard "]
      X[Extract colours, fonts,<br/>voice, audience]
      V[Synthesise<br/>visual DNA]
      F[Match fonts<br/>~1,960 Google Fonts]
    end
    K[(kit.json)]
    subgraph OUT[" Generate "]
      P[Posts<br/>LinkedIn · Instagram · X<br/>Facebook · TikTok]
      IM[On-brand images]
      C[Carousels<br/>+ rendered slides]
      S[Your own prompts<br/>brandInstructions]
    end
    B --> X
    G --> X
    I --> V
    X --> F
    X --> K
    V --> K
    F --> K
    K --> P
    K --> IM
    K --> C
    K --> S
```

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

Requires Node 22.12+ and one API key.

> [!NOTE]
> The npm package is on its way. Until then, install from source:
> ```bash
> git clone https://github.com/WebKolla/brand-identity-kit.git && cd brand-identity-kit
> npm install && npm run build && npm link
> ```

```bash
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

> [!TIP]
> Want to see the brand system prompt your posts are written with? Run `brand-kit show <dir> --prompt`. You can paste it into any chat model too.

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

## Roadmap

These are ideas, not promises. 👍 the matching issue, or open one, to vote.

- [ ] Publish to npm (`npm install brand-identity-kit`)
- [ ] MCP server, so Claude, Cursor and other agents can read your brand kit and generate on-brand assets directly
- [ ] More platforms: Threads, Bluesky, Pinterest, YouTube community posts
- [ ] Short-form video scripts and storyboards from the same kit
- [ ] Brand kit diffing: show what changed when guidelines are updated
- [ ] A hosted playground to try the Fernhill Coffee example in the browser

## FAQ

**Is this a replacement for Canva or a design tool?** No. It's the brand brain that sits *behind* your tools. It produces copy, images and slides that follow your brand, and you decide where they go.

**Which model should I use?** The defaults work well: a fast model for extraction and a quality model for copy. For carousels with text inside the image, pick an image model that renders typography well, and review the slides.

**Does my brand data leave my machine?** Only to the services you configure. Brand guidelines, briefs and kit data go to your model providers. If you turn on research (`posts --research`, or a `search` provider in code), the model writes search queries from your brand and brief, and those queries go to the search provider (Brave Search by default). Leave research off and no search requests are made. The library makes no other network calls and has no telemetry.

**Can I use it in a commercial product?** Yes. It's MIT licensed. Keep the license notice.

**Can it post to social networks for me?** Not on purpose. Publishing, scheduling and approval are left to you, so it fits whatever stack you already have.

## Origin

Brand Identity Kit was extracted from a production marketing platform. [CHANGELOG.md](CHANGELOG.md) lists the defects that were fixed along the way.

## Contributing

Issues and PRs are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md). `npm test` runs entirely against mock models, with no API keys needed.

Good first contributions:

- A new platform preset in [`src/prompts/platforms.ts`](src/prompts/platforms.ts) (Threads, Bluesky or Pinterest)
- Another `SearchProvider` beside Brave in [`src/providers/`](src/providers)
- A second example brand in [`examples/`](examples), ideally a very different voice from Fernhill Coffee
- More hook formulas in [`src/prompts/hooks.ts`](src/prompts/hooks.ts)

### Contributors

<a href="https://github.com/WebKolla/brand-identity-kit/graphs/contributors"><img src="https://contrib.rocks/image?repo=WebKolla/brand-identity-kit" alt="Contributors"></a>

## Star history

If Brand Identity Kit saves you from one more "make it pop" conversation, a ⭐ helps other people find it.

<a href="https://star-history.com/#WebKolla/brand-identity-kit&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=WebKolla/brand-identity-kit&type=Date&theme=dark">
    <img alt="Star history chart" src="https://api.star-history.com/svg?repos=WebKolla/brand-identity-kit&type=Date" width="600">
  </picture>
</a>

## Credits

Created by **[Chin Perera](https://github.com/WebKolla)**. Built on the [Vercel AI SDK](https://ai-sdk.dev), [Zod](https://zod.dev), [Commander](https://github.com/tj/commander.js), [mammoth](https://github.com/mwilliamson/mammoth.js), [pdf-parse](https://www.npmjs.com/package/pdf-parse) and the [Google Fonts](https://fonts.google.com) catalogue. If you use it in research or writing, see [CITATION.cff](CITATION.cff).

Brand Identity Kit is an independent open-source project and isn't affiliated with or endorsed by Vercel, Google, Anthropic, OpenAI or any social network. Product names are trademarks of their respective owners.

## License

[MIT](LICENSE) © Chin Perera and Brand Identity Kit contributors
