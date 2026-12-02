/**
 * Programmatic use of Brand Identity Kit.
 *
 *   AI_GATEWAY_API_KEY=... npx tsx examples/programmatic.ts
 *
 * Swap in any AI SDK provider via `models` (see README).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import {
  generateBrandImage,
  loadDocument,
  onboardBrand,
  runContentPipeline,
  writeCarousel,
  type BrandProfileInput,
} from "brand-identity-kit";

const dir = new URL("./fernhill-coffee/", import.meta.url);
const profile = JSON.parse(await readFile(new URL("brand.json", dir), "utf8")) as BrandProfileInput;
const guidelines = await loadDocument(new URL("sources/brand-guidelines.md", dir).pathname);

// 1. Guidelines → BrandKit
const { kit, report } = await onboardBrand(
  { profile, documents: [guidelines] },
  { onEvent: (e) => e.type === "stage_start" && console.log(`> ${e.message}`) },
);
console.log(`Kit is ${kit.meta.completeness}% complete; review: ${report.suggested.join(", ") || "nothing"}`);

// 2. BrandKit → posts with images
const { posts, warnings } = await runContentPipeline(kit, {
  brief: "Announce our new Ethiopian natural, landing next Monday",
  platforms: ["linkedin", "instagram"],
  withImages: true,
});

const out = new URL("./output/", import.meta.url);
await mkdir(out, { recursive: true });
for (const [i, post] of posts.entries()) {
  console.log(`\n[${post.platform}] ${post.copy}\n${post.hashtags.join(" ")}`);
  if (post.image) await writeFile(new URL(`post-${i + 1}.png`, out), post.image.data);
}
if (warnings.length) console.warn(warnings);

// 3. A standalone image and a carousel
const hero = await generateBrandImage(kit, { subject: "A roaster checking a sample tray by the window", platform: "linkedin" });
await writeFile(new URL("hero.png", out), hero.images[0]!.data);

const { carousel } = await writeCarousel(kit, { brief: "How to dial in a light roast", platform: "instagram", slides: 6 });
console.log(carousel.slides.map((s) => `${s.index}. ${s.heading}`).join("\n"));
