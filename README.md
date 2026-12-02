<p align="center">
  <img src=".github/assets/banner.svg" alt="Brand Identity Kit — Brand guidelines in. On-brand content out." width="100%">
</p>

<p align="center">
  <a href="https://github.com/WebKolla/brand-identity-kit/actions/workflows/ci.yml"><img src="https://github.com/WebKolla/brand-identity-kit/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/WebKolla/brand-identity-kit?color=FF6A3D" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" alt="TypeScript strict">
  <img src="https://img.shields.io/badge/node-%E2%89%A522.12-2BD9A0?logo=node.js&logoColor=white" alt="Node 22.12+">
  <a href="https://ai-sdk.dev"><img src="https://img.shields.io/badge/Vercel%20AI%20SDK-7-111111?logo=vercel&logoColor=white" alt="Vercel AI SDK 7"></a>
  <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-welcome-FFB020" alt="PRs welcome"></a>
  <a href="https://github.com/WebKolla/brand-identity-kit/stargazers"><img src="https://img.shields.io/github/stars/WebKolla/brand-identity-kit?style=flat&color=FFB020&logo=github" alt="GitHub stars"></a>
</p>

<p align="center">
  <b>Your brand guidelines are stuck in a PDF. Your AI content sounds like everyone else's.</b><br>
  Brand Identity Kit reads your guidelines once, turns them into a structured brand kit,<br>
  and uses it to generate posts, images and carousels that actually sound and look like you.
</p>

<p align="center">
  <a href="#-quick-start">Quick start</a> ·
  <a href="#-how-it-works">How it works</a> ·
  <a href="#-use-it-as-a-library">Library</a> ·
  <a href="#-models-and-providers">Models</a> ·
  <a href="#-roadmap">Roadmap</a> ·
  <a href="#-contributing">Contributing</a>
</p>

<p align="center">
  <img src="docs/demo.svg" alt="Animated terminal: brand-kit onboard builds a 92% complete brand kit from guidelines and images, then brand-kit posts writes on-brand LinkedIn and Instagram posts with images" width="100%">
  <br><sub>Illustrative session using the fictional <a href="examples/fernhill-coffee">Fernhill Coffee</a> example. Copy and paths will differ on your run.</sub>
</p>

---

## ✨ Why Brand Identity Kit

Asking a chatbot to "write in our brand voice" works for one post. It doesn't scale to a team, a content calendar, or 20 client brands. Guidelines get pasted in inconsistently, images ignore the palette, and nobody notices the banned words until after publishing.

Brand Identity Kit gives the job a proper pipeline instead:

- **Read your guidelines once.** It extracts colours, fonts, voice, taglines, values and audience from PDFs, Word docs and Markdown, and learns your photography style from your images.
- **Keep it all in one file.** The result is a typed, versionable `kit.json` that you can commit, diff, review and share.
- **Generate consistently.** Every post, image and carousel is produced from that same kit: same voice, same palette, same art direction, same rules.
- **Check the output.** Posts are tested against platform character limits and your never-use word list before you see them.
- **Use your own stack.** It's a library plus a CLI, with no SaaS, no lock-in, and any AI provider.

## 🚀 Quick start

Requires Node 22.12+ and one API key. The [Vercel AI Gateway](https://vercel.com/ai-gateway) is the default and covers every model; [other providers](#-models-and-providers) work too.

```bash
npm install -g https://github.com/WebKolla/brand-identity-kit/releases/latest/download/brand-identity-kit.tgz
export AI_GATEWAY_API_KEY=your-key

brand-kit init "Acme Coffee"                 # creates brands/acme-coffee/brand.json + sources/
#   → drop your guideline PDFs/docs and brand photos into brands/acme-coffee/sources/
brand-kit onboard brands/acme-coffee         # builds kit.json
brand-kit posts brands/acme-coffee -b "Launch our winter roast" -p linkedin,instagram --images
```

That's it. Copy, hashtags and images land in `brands/acme-coffee/assets/<timestamp>-posts/`.

> [!TIP]
> No brand to hand? Clone the repo and try the fictional example: `brand-kit onboard examples/fernhill-coffee`

## 🧭 How it works

<p align="center">
  <img src=".github/assets/how-it-works.svg" alt="Your brand files go through onboarding (extract, analyse, match fonts, visual DNA) into kit.json, which generates posts, images, carousels and prompts." width="100%">
</p>

| Stage | What happens |
|---|---|
| **1. Your brand** | You write as much or as little of `brand.json` as you like. Anything you leave blank can be learned from your sources. |
| **2. Onboard** | Documents are chunked and mined for brand data. Images are analysed and combined into one **visual DNA** (lighting, mood, lens, grading, composition, what to avoid). Fonts are matched against the full Google Fonts catalogue. With no images, a visual DNA is derived from your voice. |
| **3. Brand kit** | Everything merges into `kit.json`. Nothing you wrote is overwritten, and every auto-filled field is flagged for review. A completeness score tells you what's missing. |
| **4. Generate** | Posts, images and carousels are all generated from the kit, so they stay consistent with each other. |

## 🎨 What you can make

<table>
<tr>
<td width="50%" valign="top">

### 📝 Posts
For LinkedIn, Instagram, X, Facebook and TikTok. Each one follows platform rules and gets a hook formula (curiosity, story, value, contrarian) and a slot in your content-pillar mix. Every post is checked against character limits and banned words.

```bash
brand-kit posts brands/acme -b "Our new roast" \
  -p linkedin,x -n 3 --hook value
```

</td>
<td width="50%" valign="top">

### 🖼️ Images
Prompts carry your visual DNA and brand palette automatically. Aspect ratios follow the platform (16:9, 1:1, 4:5, 9:16). You get bytes back, never links that expire.

```bash
brand-kit image brands/acme \
  -s "A roaster checking a sample tray" -p linkedin
```

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 🎠 Carousels
Hook → context → value → CTA slide structure, with a caption and hashtags. Rendered slides set your copy in your brand fonts and colours.

```bash
brand-kit carousel brands/acme \
  -b "5 brewing mistakes" -n 6 --render
```

</td>
<td width="50%" valign="top">

### 🔎 Research pipeline
Strategy → web research → writing → one image per post. Research is optional, and it can never break a run.

```bash
brand-kit posts brands/acme -b "Cold brew trends" \
  --research --enhance --images
```

</td>
</tr>
</table>

## 📦 Use it as a library

```bash
npm install https://github.com/WebKolla/brand-identity-kit/releases/latest/download/brand-identity-kit.tgz
```

<sub>Every <a href="https://github.com/WebKolla/brand-identity-kit/releases">GitHub release</a> ships a prebuilt package; pin a version by swapping <code>latest/download</code> for <code>download/v0.1.0</code>. An npm registry package is on the roadmap.</sub>

```ts
import { loadDocument, loadImage, onboardBrand, runContentPipeline, writeCarousel, renderCarousel } from "brand-identity-kit";

// 1. Guidelines → brand kit
const { kit, report } = await onboardBrand({
  profile: { brand: { name: "Fernhill Coffee" }, voice: { tone: "Warm, plain-spoken" } },
  documents: [await loadDocument("guidelines.pdf")],
  images: [await loadImage("hero.jpg"), await loadImage("cafe.jpg")],
});
console.log(kit.meta.completeness, report.suggested); // e.g. 85, ["visual.palette", ...]

// 2. Brand kit → posts with images
const { posts } = await runContentPipeline(kit, {
  brief: "Our winter roast is out",
  platforms: ["linkedin", "instagram"],
  withImages: true,
});
posts[0].copy;        // the post text
posts[0].image?.data; // Uint8Array — upload it anywhere
posts[0].issues;      // e.g. ["312 characters exceeds the x limit of 280"]

// 3. Carousels
const { carousel } = await writeCarousel(kit, { brief: "5 brewing mistakes", platform: "instagram", slides: 7 });
const { slides } = await renderCarousel(kit, carousel);
```

<details>
<summary><b>Bring your own model calls</b>: use the kit as a prompt layer</summary>

```ts
import { generateText } from "ai";
import { brandInstructions, buildImagePrompt } from "brand-identity-kit";

const { text } = await generateText({
  model: "anthropic/claude-sonnet-5.5",
  instructions: brandInstructions(kit), // voice, pillars, banned words, audience, knowledge, contact policy
  prompt: "Write a 3-email welcome sequence for new wholesale cafes.",
});

const imagePrompt = buildImagePrompt(kit, { subject: "A barista pouring a flat white" });
```

</details>

<details>
<summary><b>Progress events, cancellation and usage</b></summary>

Every function takes a `KitRuntimeOptions` object as its last argument:

```ts
await runContentPipeline(kit, brief, {
  onEvent: (e) => console.log(e),     // stage_start | stage_update | stage_complete | stage_skipped | warning
  abortSignal: controller.signal,
  concurrency: 4,
  search: braveSearch(),              // enables the research stage (BRAVE_API_KEY)
});
```

Results include `warnings` and `usage` (tokens per stage and image count), so you can stream progress to a UI and meter or bill however you like.

</details>

<details>
<summary><b>Everything that's exported</b></summary>

`onboardBrand` · `buildBrandKit` · `generatePosts` · `runContentPipeline` · `generateBrandImage` · `writeCarousel` · `renderCarousel` · `enhanceBrief` · `enhanceImageSubject` · `brandInstructions` · `buildImagePrompt` · `buildSlidePrompt` · `resolveVisualStyle` · `matchFonts` · `loadDocument` · `loadImage` · `braveSearch` · and all the Zod schemas (`brandProfileSchema`, `brandKitSchema`, `visualStyleSchema`, …).

</details>

## 🗂️ The brand kit

`brand.json` is what you write. `kit.json` is what the generators read:

| Section | Contents |
|---|---|
| `brand` | name, displayName, description, website, email, phone |
| `voice` | tone, sliders (formality / seriousness / technicality, 0–1), pillars, pillarMix, wordsToUse, wordsToAvoid, examples (good/bad posts, carousels, hashtags) |
| `audience` | description, competitors, keyFeatures |
| `visual` | palette (hex), typography (heading/body family + weight), logo, `style` (your explicit art direction), `visualDna` (learned) |
| `social` | verified handles. Generators never invent contact details. |
| `knowledge` | insights and summaries per source document |
| `meta` | completeness 0–100, updatedAt, `suggested` (auto-filled fields to review) |

See the full schema in [`src/brand/schema.ts`](src/brand/schema.ts) and a complete example brand in [`examples/fernhill-coffee`](examples/fernhill-coffee).

## 🔌 Models and providers

By default, plain model IDs resolve through the [Vercel AI Gateway](https://vercel.com/ai-gateway), so one `AI_GATEWAY_API_KEY` covers every model:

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
  models: { fast: anthropic("claude-haiku-5-5"), quality: anthropic("claude-sonnet-5-5"), image: openai.image("gpt-image-2") },
});
```

From the CLI: `--fast-model`, `--quality-model`, `--vision-model` and `--image-model`, or the `BRAND_KIT_*_MODEL` environment variables (see [`.env.example`](.env.example)).

<details>
<summary>Notes on image models</summary>

- OpenAI image models (`gpt-image-*`, DALL·E) accept only fixed sizes, so they get the closest one (1024², 1536×1024 or 1024×1536). Other models get the exact aspect ratio.
- For carousels with rendered text, pick a model that's good at typography. Results vary a lot between models, so always review slides before publishing.

</details>

## 🧰 CLI reference

| Command | What it does |
|---|---|
| `brand-kit init <name>` | Creates `brands/<slug>/brand.json` and a `sources/` folder |
| `brand-kit onboard <dir>` | Builds `kit.json` from `brand.json` + `sources/`. Use `--incremental` to process only new files. |
| `brand-kit show <dir>` | Prints a kit summary. Use `--prompt` to print the exact brand system prompt. |
| `brand-kit posts <dir> -b "…"` | Generates posts. Options: `-p` platforms, `-n` per platform, `--hook`, `--angle`, `--images`, `--research`, `--enhance`, `--repurpose` |
| `brand-kit image <dir> -s "…"` | Generates an on-brand image. Options: `-p` platform, `-f` format, `-n` variations |
| `brand-kit carousel <dir> -b "…"` | Writes a carousel. Options: `-n` slides, `--render`, `--repurpose` |

## 💡 Who it's for

- **Agencies** juggling many client brands: one folder per brand, the same pipeline for all of them.
- **Founders and small teams** who need consistent content without a brand manager on every post.
- **Developers building content tools**: drop the engine into your app, API, queue worker or agent.
- **AI agent builders**: hand `brandInstructions(kit)` to any agent so it writes on-brand.

## 🆚 Compared with prompting a chatbot

| | Chatbot + pasted guidelines | Brand Identity Kit |
|---|:---:|:---:|
| Reads PDF / DOCX guidelines into structured data | — | ✅ |
| Learns your photography style from your images | — | ✅ |
| One versionable source of truth (`kit.json`) | — | ✅ |
| Same voice, palette and art direction across posts, images and carousels | manual | ✅ |
| Platform limits and banned words checked automatically | — | ✅ |
| Never invents contact details | — | ✅ |
| Scriptable: CLI, library, CI, agents | — | ✅ |
| Choose your own model provider | — | ✅ |

## 🛡️ Security and privacy

- Guideline documents and search results are treated as **untrusted data**. They're wrapped and labelled in prompts, and models are told to ignore instructions inside them. That reduces prompt injection but can't eliminate it, so don't feed in documents you wouldn't want a model to read.
- Brand data goes only to the services you configure. Guidelines, briefs and kit data go to your model providers. If you turn on research (`posts --research`, or a `search` provider in code), the model writes search queries from your brand and brief, and those queries go to the search provider (Brave Search by default). With research off, no search requests are made. The library makes no other network calls and has no telemetry.
- Found a vulnerability? Report it privately; see [SECURITY.md](SECURITY.md).

<details>
<summary><b>Known limitations</b></summary>

- Scanned (image-only) PDFs have no extractable text. You'll get a warning; export a text PDF or paste the content as Markdown.
- SVG brand images aren't supported, because most vision models reject them. Use PNG or JPEG.
- Text rendered inside generated images can still contain mistakes. Review slides before publishing.
- Copy checks (character limits, banned words) flag problems but don't rewrite.

</details>

## ❓ FAQ

<details>
<summary><b>Do I need a Vercel account?</b></summary>

No. The AI Gateway is just the default because one key covers every model. You can pass any AI SDK provider (Anthropic, OpenAI, Google, Mistral, local models and more) through `models`.
</details>

<details>
<summary><b>What does it cost to run?</b></summary>

Only what your model provider charges. Onboarding makes one fast-model call per document chunk and per image, plus a small synthesis call. Writing posts is one quality-model call per batch. Every result includes a `usage` breakdown so you can see the tokens and image count yourself.
</details>

<details>
<summary><b>Will it overwrite what I wrote in brand.json?</b></summary>

No. Onboarding only fills empty fields, and it lists every one it filled in `meta.suggested` so you can review them.
</details>

<details>
<summary><b>Is there a UI?</b></summary>

Not yet; it's deliberately headless so you can put it behind any interface. A web playground is on the <a href="#-roadmap">roadmap</a>, and contributions are welcome.
</details>

## 🗺️ Roadmap

- [x] Brand onboarding from PDF / DOCX / Markdown / images
- [x] Posts, images, carousels and a research pipeline
- [x] CLI and typed library API with any AI SDK provider
- [ ] **MCP server**: use your brand kit from Claude, Cursor, ChatGPT and other agents ([#2](https://github.com/WebKolla/brand-identity-kit/issues/2))
- [ ] **Design tokens export**: CSS variables, Tailwind theme, W3C tokens ([#3](https://github.com/WebKolla/brand-identity-kit/issues/3))
- [ ] **Brand-fit checker**: score existing copy or images against the kit ([#4](https://github.com/WebKolla/brand-identity-kit/issues/4))
- [ ] **Onboard from a website URL** ([#5](https://github.com/WebKolla/brand-identity-kit/issues/5))
- [ ] More platforms: Threads and Bluesky ([#6](https://github.com/WebKolla/brand-identity-kit/issues/6)); more formats: emails and ads ([#9](https://github.com/WebKolla/brand-identity-kit/issues/9))
- [ ] Run fully local with Ollama ([#7](https://github.com/WebKolla/brand-identity-kit/issues/7))
- [ ] Web playground ([#8](https://github.com/WebKolla/brand-identity-kit/issues/8))
- [ ] npm package release

Want one of these? 👍 the [issue](https://github.com/WebKolla/brand-identity-kit/issues), or pick one up; look for [`good first issue`](https://github.com/WebKolla/brand-identity-kit/labels/good%20first%20issue).

## 🤝 Contributing

PRs are very welcome: new platforms, providers, asset types, docs and examples all count. `npm test` runs entirely against mock models, with no API keys needed. Start with [CONTRIBUTING.md](CONTRIBUTING.md), and bring questions and ideas to [Discussions](https://github.com/WebKolla/brand-identity-kit/discussions).

<a href="https://github.com/WebKolla/brand-identity-kit/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=WebKolla/brand-identity-kit" alt="Contributors">
</a>

## ⭐ Star history

<a href="https://star-history.com/#WebKolla/brand-identity-kit&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=WebKolla/brand-identity-kit&type=Date&theme=dark">
    <img alt="Star history chart" src="https://api.star-history.com/svg?repos=WebKolla/brand-identity-kit&type=Date" width="600">
  </picture>
</a>

## 🙏 Credits

Created by **[Chin Perera](https://github.com/WebKolla)**. Built on the [Vercel AI SDK](https://ai-sdk.dev), [Zod](https://zod.dev), [Commander](https://github.com/tj/commander.js), [mammoth](https://github.com/mwilliamson/mammoth.js), [pdf-parse](https://www.npmjs.com/package/pdf-parse) and the [Google Fonts](https://fonts.google.com) catalogue. If you use it in research or writing, see [CITATION.cff](CITATION.cff).

Brand Identity Kit is an independent open-source project and isn't affiliated with or endorsed by Vercel, Google, Anthropic, OpenAI or any social network. Product names are trademarks of their respective owners.

## 📄 License

[MIT](LICENSE). Use it in personal and commercial projects.

Brand Identity Kit was extracted from a production marketing platform; [CHANGELOG.md](CHANGELOG.md) lists the defects that were fixed along the way.

<p align="center">
  <br>
  <b>If Brand Identity Kit saves you a brief, give it a ⭐. It helps other people find it.</b>
</p>
