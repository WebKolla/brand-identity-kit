#!/usr/bin/env node
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { Command, Option } from "commander";
import { brandKitSchema, brandProfileSchema, PLATFORMS, type BrandKit, type BrandProfileInput } from "../brand/schema.js";
import type { KitEvent, KitModels, KitRuntimeOptions } from "../config.js";
import { documentTypeFor, imageMediaTypeFor, loadDocument, loadImage } from "../documents/parse.js";
import { renderCarousel, writeCarousel } from "../generate/carousel.js";
import { enhanceBrief } from "../generate/enhance.js";
import { generateBrandImage, type BrandImage } from "../generate/images.js";
import { runContentPipeline } from "../generate/pipeline.js";
import { onboardBrand } from "../onboarding/pipeline.js";
import { brandInstructions } from "../prompts/brand-instructions.js";
import { HOOK_TYPES, type HookType } from "../prompts/hooks.js";
import { braveSearch } from "../providers/brave.js";
import { slugify, timestamp } from "./util.js";

if (existsSync(".env")) {
  try {
    process.loadEnvFile(".env");
  } catch {
    // ignore malformed .env; real env vars still apply
  }
}

const pkg = JSON.parse(await readFile(new URL("../../package.json", import.meta.url), "utf8")) as { version: string };

const program = new Command()
  .name("brand-kit")
  .description("Turn brand guidelines into a brand kit, then generate on-brand assets.")
  .version(pkg.version)
  .addOption(new Option("--fast-model <id>", "model for extraction and analysis").env("BRAND_KIT_FAST_MODEL"))
  .addOption(new Option("--quality-model <id>", "model for writing copy").env("BRAND_KIT_QUALITY_MODEL"))
  .addOption(new Option("--vision-model <id>", "model for analysing images").env("BRAND_KIT_VISION_MODEL"))
  .addOption(new Option("--image-model <id>", "model for generating images").env("BRAND_KIT_IMAGE_MODEL"))
  .option("-q, --quiet", "only print results and warnings");

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function runtime(extra: Partial<KitRuntimeOptions> = {}): KitRuntimeOptions {
  const opts = program.opts<{ fastModel?: string; qualityModel?: string; visionModel?: string; imageModel?: string; quiet?: boolean }>();
  const models: Partial<KitModels> = {};
  if (opts.fastModel) models.fast = opts.fastModel;
  if (opts.qualityModel) models.quality = opts.qualityModel;
  if (opts.visionModel) models.vision = opts.visionModel;
  if (opts.imageModel) models.image = opts.imageModel;
  return { models, onEvent: (e) => logEvent(e, !!opts.quiet), ...extra };
}

function logEvent(event: KitEvent, quiet: boolean): void {
  if (event.type === "warning") return void console.error(`  ! ${event.message}`);
  if (quiet) return;
  if (event.type === "stage_start") console.error(`> ${event.message}`);
  else if (event.type === "stage_update") console.error(`  ${event.message}`);
  else if (event.type === "stage_complete" && event.message) console.error(`  ✓ ${event.message}`);
  else if (event.type === "stage_skipped") console.error(`  - ${event.stage}: ${event.reason}`);
}

async function readJson<T>(path: string): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") throw new Error(`Not found: ${path}`);
    throw new Error(`Could not parse ${path}: ${(err as Error).message}`);
  }
}

async function loadKit(dir: string): Promise<BrandKit> {
  const path = join(dir, "kit.json");
  if (!existsSync(path)) throw new Error(`No kit.json in ${dir}. Run \`brand-kit onboard ${dir}\` first.`);
  const parsed = brandKitSchema.safeParse(await readJson(path));
  if (!parsed.success) throw new Error(`kit.json is invalid:\n${parsed.error.message}`);
  return parsed.data;
}

async function outputDir(dir: string, kind: string): Promise<string> {
  const out = join(dir, "assets", `${timestamp()}-${kind}`);
  await mkdir(out, { recursive: true });
  return out;
}

function extFor(image: BrandImage): string {
  return image.mediaType.split("/")[1]?.replace("jpeg", "jpg") ?? "png";
}

function parsePlatforms(value: string): string[] {
  return value.split(",").map((p) => p.trim()).filter(Boolean);
}

function int(value: string): number {
  const n = Number(value);
  if (!Number.isInteger(n)) throw new Error(`Expected an integer, got "${value}"`);
  return n;
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

program
  .command("init")
  .description("create a brand folder with a brand.json to fill in")
  .argument("<name>", "brand name")
  .option("-d, --dir <dir>", "where to create it", "brands")
  .action(async (name: string, opts: { dir: string }) => {
    const dir = resolve(opts.dir, slugify(name));
    if (existsSync(join(dir, "brand.json"))) throw new Error(`${join(dir, "brand.json")} already exists`);
    await mkdir(join(dir, "sources"), { recursive: true });
    const template: BrandProfileInput = {
      brand: { name, description: "", website: "" },
      voice: { tone: "", pillars: [], wordsToUse: [], wordsToAvoid: [], examples: { posts: { good: [], bad: [] } } },
      audience: { description: "", competitors: [], keyFeatures: [] },
      visual: { palette: {}, typography: {} },
      social: {},
    };
    await writeFile(join(dir, "brand.json"), JSON.stringify(template, null, 2) + "\n");
    console.log(`Created ${dir}
  1. Fill in brand.json (anything you leave blank can be learned from your sources)
  2. Put guideline documents (.pdf .docx .md .txt) and brand images (.png .jpg .webp) in sources/
  3. Run: brand-kit onboard ${dir}`);
  });

program
  .command("onboard")
  .description("read brand.json and sources/, then write kit.json")
  .argument("<dir>", "brand folder")
  .option("--doc <paths...>", "extra documents")
  .option("--image <paths...>", "extra images")
  .option("--incremental", "only process files not already in kit.json, and keep everything else")
  .option("--no-derive-style", "don't derive visual DNA from voice when there are no images")
  .action(async (dirArg: string, opts: { doc?: string[]; image?: string[]; incremental?: boolean; deriveStyle: boolean }) => {
    const dir = resolve(dirArg);
    const profile = brandProfileSchema.safeParse(await readJson(join(dir, "brand.json")));
    if (!profile.success) throw new Error(`brand.json is invalid:\n${profile.error.message}`);

    const sourceDir = join(dir, "sources");
    const sourceFiles = existsSync(sourceDir)
      ? (await readdir(sourceDir)).filter((f) => !f.startsWith(".")).map((f) => join(sourceDir, f))
      : [];
    // Default: rebuild from every source, so edited or deleted files are reflected exactly.
    // --incremental: keep the existing kit and only process files it hasn't seen.
    const previousKit = opts.incremental && existsSync(join(dir, "kit.json")) ? await loadKit(dir) : undefined;
    const seen = new Set((previousKit?.knowledge?.sources ?? []).map((s) => `${s.kind}:${s.name}`));
    const isNew = (kind: string) => (f: string) => !seen.has(`${kind}:${basename(f)}`);
    const docPaths = [...sourceFiles.filter((f) => documentTypeFor(f)), ...(opts.doc ?? [])].filter(isNew("document"));
    const imagePaths = [...sourceFiles.filter((f) => imageMediaTypeFor(f)), ...(opts.image ?? [])].filter(isNew("image"));
    if (previousKit) console.error(`Incremental: ${docPaths.length} new document(s), ${imagePaths.length} new image(s)`);
    const skipped = sourceFiles.filter((f) => !documentTypeFor(f) && !imageMediaTypeFor(f));
    for (const f of skipped) console.error(`  ! Skipping unsupported file ${f}`);

    const documents = [];
    for (const path of docPaths) {
      const doc = await loadDocument(path);
      if (doc.warning) console.error(`  ! ${doc.name}: ${doc.warning}`);
      documents.push(doc);
    }
    const images = await Promise.all(imagePaths.map(loadImage));

    const { kit, report } = await onboardBrand(
      { profile: profile.data, documents, images, ...(previousKit ? { previousKit } : {}), deriveVisualStyle: opts.deriveStyle },
      runtime(),
    );
    await writeFile(join(dir, "kit.json"), JSON.stringify(kit, null, 2) + "\n");
    await writeFile(join(dir, "onboarding-report.json"), JSON.stringify(report, null, 2) + "\n");

    console.log(`\nBrand kit written to ${join(dir, "kit.json")} — ${kit.meta.completeness}% complete`);
    if (report.suggested.length > 0) {
      console.log(`Filled from your sources (review these): ${report.suggested.join(", ")}`);
    }
    console.log(`Tokens: ${report.usage.inputTokens} in / ${report.usage.outputTokens} out`);
  });

program
  .command("show")
  .description("print a brand kit summary, or the full system prompt with --prompt")
  .argument("<dir>", "brand folder")
  .option("--prompt", "print the brand system prompt used for copy")
  .action(async (dirArg: string, opts: { prompt?: boolean }) => {
    const kit = await loadKit(resolve(dirArg));
    if (opts.prompt) return void console.log(brandInstructions(kit));
    const v = kit.visual;
    console.log(
      [
        `${kit.brand.displayName ?? kit.brand.name} — ${kit.meta.completeness}% complete (updated ${kit.meta.updatedAt})`,
        kit.brand.description && `About: ${kit.brand.description}`,
        kit.voice?.tone && `Voice: ${kit.voice.tone}`,
        kit.voice?.pillars?.length && `Pillars: ${kit.voice.pillars.join("; ")}`,
        kit.audience?.description && `Audience: ${kit.audience.description}`,
        v?.palette && `Palette: ${Object.entries(v.palette).filter(([k]) => k !== "extra").map(([k, c]) => `${k} ${c}`).join(", ")}`,
        v?.typography && `Type: ${v.typography.heading?.family ?? "—"} / ${v.typography.body?.family ?? "—"}`,
        v?.visualDna && `Visual DNA: ${v.visualDna.style.primary}; ${v.visualDna.style.mood}; ${v.visualDna.style.lighting}`,
        kit.knowledge?.sources?.length && `Sources: ${kit.knowledge.sources.map((s) => s.name).join(", ")}`,
        kit.meta.suggested?.length && `Needs review: ${kit.meta.suggested.join(", ")}`,
      ]
        .filter(Boolean)
        .join("\n"),
    );
  });

program
  .command("posts")
  .description("generate posts (and optionally images) for one or more platforms")
  .argument("<dir>", "brand folder")
  .requiredOption("-b, --brief <text>", "what to write about")
  .option("-p, --platforms <list>", `comma-separated: ${PLATFORMS.join(", ")}`, "linkedin")
  .option("-n, --per-platform <n>", "posts per platform", int, 1)
  .addOption(new Option("--hook <type>", "opening hook style").choices([...HOOK_TYPES]))
  .addOption(new Option("--angle <angle>").choices(["educational", "promotional", "storytelling", "engagement"]))
  .option("--repurpose", "treat the brief as source content to adapt")
  .option("--images", "render an image for each post")
  .option("--enhance", "sharpen the brief before writing")
  .option("--research", "research the topic first (needs BRAVE_API_KEY)")
  .action(
    async (
      dirArg: string,
      opts: {
        brief: string; platforms: string; perPlatform: number; hook?: HookType; angle?: "educational";
        repurpose?: boolean; images?: boolean; enhance?: boolean; research?: boolean;
      },
    ) => {
      const dir = resolve(dirArg);
      const kit = await loadKit(dir);
      const rt = runtime(opts.research ? { search: braveSearch() } : {});
      const brief = opts.enhance ? await enhanceBrief(kit, opts.brief, rt) : opts.brief;
      if (opts.enhance) console.error(`Enhanced brief:\n${brief}\n`);

      const result = await runContentPipeline(
        kit,
        {
          brief,
          platforms: parsePlatforms(opts.platforms),
          postsPerPlatform: opts.perPlatform,
          ...(opts.hook ? { hook: opts.hook } : {}),
          ...(opts.angle ? { angle: opts.angle } : {}),
          mode: opts.repurpose ? "repurpose" : "original",
          withImages: !!opts.images,
          research: !!opts.research,
        },
        rt,
      );

      const out = await outputDir(dir, "posts");
      const saved = await Promise.all(
        result.posts.map(async (post, i) => {
          const { image, ...rest } = post;
          let imageFile: string | undefined;
          if (image) {
            imageFile = `post-${i + 1}-${post.platform}.${extFor(image)}`;
            await writeFile(join(out, imageFile), image.data);
          }
          return { ...rest, ...(imageFile ? { imageFile } : {}) };
        }),
      );
      await writeFile(
        join(out, "posts.json"),
        JSON.stringify({ brief, strategy: result.strategy, research: result.research, posts: saved, warnings: result.warnings, usage: result.usage }, null, 2) + "\n",
      );

      for (const post of saved) {
        console.log(`\n── ${post.platform.toUpperCase()}${post.pillar ? ` · ${post.pillar}` : ""} ──\n${post.copy}\n\n${post.hashtags.join(" ")}`);
        if (post.imageFile) console.log(`[image: ${join(out, post.imageFile)}]`);
      }
      console.log(`\nSaved to ${out}`);
    },
  );

program
  .command("image")
  .description("generate an on-brand image")
  .argument("<dir>", "brand folder")
  .requiredOption("-s, --subject <text>", "what the image shows")
  .option("-p, --platform <platform>", "sets the aspect ratio", "instagram")
  .addOption(new Option("-f, --format <format>").choices(["square", "portrait", "landscape", "story"]))
  .option("-n, --count <n>", "variations (1-4)", int, 1)
  .action(async (dirArg: string, opts: { subject: string; platform: string; format?: "square"; count: number }) => {
    const dir = resolve(dirArg);
    const kit = await loadKit(dir);
    const result = await generateBrandImage(
      kit,
      { subject: opts.subject, platform: opts.platform, count: opts.count, ...(opts.format ? { format: opts.format } : {}) },
      runtime(),
    );
    const out = await outputDir(dir, "image");
    await writeFile(join(out, "prompt.txt"), result.prompt + "\n");
    for (const [i, image] of result.images.entries()) {
      const file = join(out, `image-${i + 1}.${extFor(image)}`);
      await writeFile(file, image.data);
      console.log(file);
    }
  });

program
  .command("carousel")
  .description("write a carousel and (optionally) render the slides")
  .argument("<dir>", "brand folder")
  .requiredOption("-b, --brief <text>", "what the carousel is about")
  .option("-p, --platform <platform>", "target platform", "instagram")
  .option("-n, --slides <n>", "number of slides (3-12)", int, 6)
  .option("--repurpose", "treat the brief as source content to adapt")
  .option("--render", "render slide images with text")
  .action(async (dirArg: string, opts: { brief: string; platform: string; slides: number; repurpose?: boolean; render?: boolean }) => {
    const dir = resolve(dirArg);
    const kit = await loadKit(dir);
    const rt = runtime();
    const { carousel, warnings } = await writeCarousel(
      kit,
      { brief: opts.brief, platform: opts.platform, slides: opts.slides, mode: opts.repurpose ? "repurpose" : "original" },
      rt,
    );
    const out = await outputDir(dir, "carousel");
    const slideFiles: Record<number, string> = {};
    const renderWarnings: string[] = [];
    if (opts.render) {
      const rendered = await renderCarousel(kit, carousel, rt);
      renderWarnings.push(...rendered.warnings);
      for (const slide of rendered.slides) {
        if (!slide.image) continue;
        const file = `slide-${slide.index}.${extFor(slide.image)}`;
        await writeFile(join(out, file), slide.image.data);
        slideFiles[slide.index] = file;
      }
    }
    await writeFile(
      join(out, "carousel.json"),
      JSON.stringify({ ...carousel, slides: carousel.slides.map((s) => ({ ...s, imageFile: slideFiles[s.index] })), warnings: [...warnings, ...renderWarnings] }, null, 2) + "\n",
    );
    for (const s of carousel.slides) console.log(`\n[${s.index}] ${s.heading}\n    ${s.body}`);
    console.log(`\n${carousel.caption}\n${carousel.hashtags.join(" ")}\n\nSaved to ${out}`);
  });

program.parseAsync().catch((err: unknown) => {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
