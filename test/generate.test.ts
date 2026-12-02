import { describe, expect, it } from "vitest";
import { generatePosts, normalizeHashtags, splitTrailingHashtags } from "../src/generate/posts.js";
import { runContentPipeline } from "../src/generate/pipeline.js";
import { generateBrandImage, sizingFor } from "../src/generate/images.js";
import { renderCarousel, writeCarousel } from "../src/generate/carousel.js";
import type { SearchProvider } from "../src/config.js";
import { PNG_BYTES, kit, mockImageModel, mockModel } from "./helpers.js";

const post = (platform: string, copy: string, extra: Record<string, unknown> = {}) => ({
  platform, copy, hashtags: ["coffee"], cta: "Try it", pillar: null, imageSubject: null, ...extra,
});

describe("generatePosts", () => {
  it("sends the full brand kit as instructions and returns cleaned posts", async () => {
    const { model, calls } = mockModel(() => ({
      posts: [post("linkedin", "Great roast.\n\n#coffee #Roast", { hashtags: ["#coffee", "coffee"] })],
    }));
    const { posts, warnings } = await generatePosts(kit(), { brief: "New roast", platforms: ["linkedin"] }, { models: { fast: model, quality: model } });
    expect(calls[0]?.instructions).toContain("Small-batch roaster");
    expect(calls[0]?.instructions).toContain("Traceable sourcing");
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({ platform: "linkedin", copy: "Great roast.", hashtags: ["#coffee", "#Roast"], issues: [] });
    expect(posts[0]?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(warnings).toEqual([]);
  });

  it("flags posts that break platform limits or use banned words", async () => {
    const { model } = mockModel(() => ({ posts: [post("x", `${"a".repeat(270)} synergy`)] }));
    const { posts, warnings } = await generatePosts(kit(), { brief: "x", platforms: ["twitter"] }, { models: { fast: model, quality: model } });
    expect(posts[0]?.issues.join(" ")).toMatch(/exceeds the x limit of 280/);
    expect(posts[0]?.issues.join(" ")).toMatch(/avoided word "synergy"/);
    expect(warnings.length).toBe(2);
  });

  it("does not flag banned words that only appear inside other words", async () => {
    const { model } = mockModel(() => ({ posts: [post("linkedin", "We never disrupted anything; the disruptor is elsewhere.")] }));
    const k = kit({}, { brand: { name: "A" }, voice: { wordsToAvoid: ["disrupt"] } });
    const { posts } = await generatePosts(k, { brief: "x", platforms: ["linkedin"] }, { models: { fast: model, quality: model } });
    expect(posts[0]?.issues).toEqual([]);
  });

  it("warns when the model returns the wrong number of posts", async () => {
    const { model } = mockModel(() => ({ posts: [post("linkedin", "one")] }));
    const { warnings } = await generatePosts(kit(), { brief: "x", platforms: ["linkedin"], postsPerPlatform: 2 }, { models: { fast: model, quality: model } });
    expect(warnings.join()).toMatch(/Asked for 2 linkedin post\(s\), got 1/);
  });
});

describe("hashtags", () => {
  it("moves hashtag-only trailing lines out of the copy, even with trailing punctuation", () => {
    expect(splitTrailingHashtags("Hello #world inline\n\n#a #b\n#c")).toEqual({ copy: "Hello #world inline", tags: ["#a", "#b", "#c"] });
    expect(splitTrailingHashtags("Copy\n#growth.")).toEqual({ copy: "Copy", tags: ["#growth"] });
    expect(splitTrailingHashtags("#justatag")).toEqual({ copy: "#justatag", tags: [] });
  });

  it("splits combined entries and de-duplicates case-insensitively", () => {
    expect(normalizeHashtags(["#ai #ml", "AI", "coffee,tea", "#"])).toEqual(["#ai", "#ml", "#coffee", "#tea"]);
  });

  it("uses nullable (not optional) fields so OpenAI strict JSON schema accepts the post schema", async () => {
    const { model } = mockModel(() => ({ posts: [post("linkedin", "x", { pillar: null, imageSubject: null })] }));
    const { posts } = await generatePosts(kit(), { brief: "x", platforms: ["linkedin"] }, { models: { fast: model, quality: model } });
    expect(posts[0]).not.toHaveProperty("pillar");
    expect(posts[0]).not.toHaveProperty("imageSubject");
  });
});

describe("runContentPipeline", () => {
  function pipelineModels(posts: unknown[]) {
    return mockModel((call) => {
      if (call.instructions.includes("social media strategist")) {
        return { postType: "launch", angle: "promotional", hook: "value", toneNote: "upbeat", hashtagStrategy: "niche" };
      }
      if (call.instructions.includes("You research")) {
        return { insights: ["Cold brew demand up (example.com)"], hashtags: ["#coldbrew"], angles: ["discounts"] };
      }
      return { posts };
    });
  }

  it("renders a separate on-brand image per post at each platform's aspect ratio", async () => {
    const { model } = pipelineModels([
      post("linkedin", "LinkedIn copy", { imageSubject: "Roaster checking beans" }),
      post("instagram", "IG copy", { imageSubject: "Latte art close-up" }),
    ]);
    const image = mockImageModel();
    const result = await runContentPipeline(
      kit(),
      { brief: "Launch our winter roast", platforms: ["linkedin", "instagram"], withImages: true },
      { models: { fast: model, quality: model, image: image.model } },
    );
    expect(result.strategy?.hook).toBe("value");
    expect(image.calls.map((c) => c.aspectRatio)).toEqual(["16:9", "1:1"]);
    expect(image.calls[0]?.prompt).toContain("Roaster checking beans");
    expect(image.calls[0]?.prompt).toContain("hard window light"); // visual DNA
    expect(image.calls[0]?.prompt).toContain("#2F4F3A"); // palette
    expect(result.posts[0]?.image?.data).toEqual(PNG_BYTES);
    expect(result.posts[1]?.imagePrompt).toContain("Latte art");
    expect(result.usage.images).toBe(2);
  });

  it("feeds strategy into the writer (hook) and skips research without a provider", async () => {
    const { model, calls } = pipelineModels([post("linkedin", "copy")]);
    const result = await runContentPipeline(kit(), { brief: "x", platforms: ["linkedin"] }, { models: { fast: model, quality: model } });
    const writerCall = calls.find((c) => c.prompt.includes("## What to produce"));
    expect(writerCall?.prompt).toContain("Open with a value hook");
    expect(result.research).toBeUndefined();
  });

  it("uses research when a search provider is configured", async () => {
    const searched: string[] = [];
    const search: SearchProvider = { name: "fake", search: async (q) => (searched.push(q), [{ title: "t", url: "u", snippet: "s" }]) };
    const { model, calls } = pipelineModels([post("linkedin", "copy")]);
    const result = await runContentPipeline(kit(), { brief: "x", platforms: ["linkedin"] }, { models: { fast: model, quality: model }, search });
    expect(result.research?.insights[0]).toMatch(/Cold brew/);
    expect(calls.find((c) => c.prompt.includes("## What to produce"))?.prompt).toContain("Cold brew demand up");
  });

  it("reports image failures per post instead of silently dropping them", async () => {
    const { model } = pipelineModels([
      post("linkedin", "a", { imageSubject: "ok scene" }),
      post("instagram", "b", { imageSubject: "BROKEN scene" }),
    ]);
    const image = mockImageModel({ fail: (p) => p.includes("BROKEN") });
    const result = await runContentPipeline(
      kit(),
      { brief: "x", platforms: ["linkedin", "instagram"], withImages: true },
      { models: { fast: model, quality: model, image: image.model } },
    );
    expect(result.posts[0]?.image).toBeDefined();
    expect(result.posts[1]?.image).toBeUndefined();
    expect(result.posts[1]?.imageError).toMatch(/provider exploded/);
    expect(result.warnings.join()).toMatch(/Image for instagram post failed/);
  });

  it("refuses withImages when no image model is configured", async () => {
    const { model } = pipelineModels([]);
    await expect(
      runContentPipeline(kit(), { brief: "x", platforms: ["linkedin"], withImages: true }, { models: { fast: model, quality: model, image: undefined } }),
    ).rejects.toThrow(/image model/);
  });
});

describe("generateBrandImage", () => {
  it("uses the platform/format aspect ratio and returns bytes", async () => {
    const image = mockImageModel();
    const { model } = mockModel(() => "");
    const result = await generateBrandImage(kit(), { subject: "Beans", platform: "tiktok", count: 2 }, { models: { fast: model, quality: model, image: image.model } });
    expect(result.aspectRatio).toBe("9:16");
    expect(result.images).toHaveLength(2);
    const square = await generateBrandImage(kit(), { subject: "Beans", platform: "tiktok", format: "square" }, { models: { fast: model, quality: model, image: image.model } });
    expect(square.aspectRatio).toBe("1:1");
  });
});

describe("image sizing", () => {
  it("sends sizes to OpenAI image models and aspect ratios to everything else", () => {
    expect(sizingFor("openai/gpt-image-2", "16:9")).toEqual({ size: "1536x1024" });
    expect(sizingFor("openai/gpt-image-2", "4:5")).toEqual({ size: "1024x1536" });
    expect(sizingFor("bfl/flux-2-pro", "16:9")).toEqual({ aspectRatio: "16:9" });
  });
});

describe("carousels", () => {
  const slides = (n: number) => Array.from({ length: n }, (_, i) => ({ heading: `Heading ${i + 1}`, body: `Body ${i + 1}`, visual: `Scene ${i + 1}` }));

  it("retries once when the slide count is wrong instead of padding with placeholders", async () => {
    const { model, calls } = mockModel((_c, i) => ({ caption: "c", hashtags: ["a"], cta: "Save it", slides: slides(i === 0 ? 3 : 5) }));
    const { carousel } = await writeCarousel(kit(), { brief: "Brewing guide", platform: "instagram", slides: 5 }, { models: { fast: model, quality: model } });
    expect(calls).toHaveLength(2);
    expect(calls[1]?.prompt).toContain("Return exactly 5");
    expect(carousel.slides.map((s) => s.index)).toEqual([1, 2, 3, 4, 5]);
    expect(carousel.slides.some((s) => /^Slide \d+$/.test(s.heading))).toBe(false);
  });

  it("trims extra slides without a wasted retry", async () => {
    const { model, calls } = mockModel(() => ({ caption: "c", hashtags: ["#A", "#a"], cta: "c", slides: slides(7) }));
    const { carousel } = await writeCarousel(kit(), { brief: "x", platform: "instagram", slides: 6 }, { models: { fast: model, quality: model } });
    expect(calls).toHaveLength(1);
    expect(carousel.slides).toHaveLength(6);
    expect(carousel.hashtags).toEqual(["#A"]);
  });

  it("keeps the better attempt when the retry is worse", async () => {
    const { model } = mockModel((_c, i) => ({ caption: "c", hashtags: [], cta: "c", slides: slides(i === 0 ? 4 : 2) }));
    await expect(writeCarousel(kit(), { brief: "x", platform: "instagram", slides: 5 }, { models: { fast: model, quality: model } })).rejects.toThrow(/4 slides; 5 were requested/);
  });

  it("fails clearly when the model still returns too few slides", async () => {
    const { model } = mockModel(() => ({ caption: "c", hashtags: [], cta: "c", slides: slides(2) }));
    await expect(writeCarousel(kit(), { brief: "x", platform: "instagram", slides: 4 }, { models: { fast: model, quality: model } })).rejects.toThrow(/2 slides; 4 were requested/);
  });

  it("validates slide count bounds", async () => {
    const { model } = mockModel(() => ({}));
    await expect(writeCarousel(kit(), { brief: "x", platform: "instagram", slides: 2 }, { models: { fast: model, quality: model } })).rejects.toThrow(/3 to 12/);
  });

  it("renders slides with brand typography at the platform's carousel ratio, isolating failures", async () => {
    const { model } = mockModel(() => ({ caption: "c", hashtags: [], cta: "c", slides: slides(3) }));
    const { carousel } = await writeCarousel(kit(), { brief: "x", platform: "linkedin", slides: 3 }, { models: { fast: model, quality: model } });
    const image = mockImageModel({ fail: (p) => p.includes("Scene 2") });
    const { slides: rendered, warnings } = await renderCarousel(kit(), carousel, { models: { fast: model, quality: model, image: image.model } });
    expect(image.calls.every((c) => c.aspectRatio === "4:5")).toBe(true);
    expect(image.calls[0]?.prompt).toContain("Fraunces");
    expect(rendered.map((s) => !!s.image)).toEqual([true, false, true]);
    expect(rendered[1]?.error).toMatch(/provider exploded/);
    expect(warnings.join()).toMatch(/Slide 2 failed/);
  });
});
