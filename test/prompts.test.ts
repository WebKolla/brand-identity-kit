import { describe, expect, it } from "vitest";
import { buildBrandKit } from "../src/brand/kit.js";
import { brandInstructions } from "../src/prompts/brand-instructions.js";
import { contactPolicySection } from "../src/prompts/contact-policy.js";
import { buildImagePrompt, buildSlidePrompt, resolveVisualStyle } from "../src/prompts/image-prompt.js";
import { distributePosts } from "../src/prompts/pillars.js";
import { buildPostPrompt } from "../src/generate/posts.js";
import { PROFILE, kit } from "./helpers.js";

describe("brandInstructions", () => {
  it("includes the brand's voice, pillars and banned words", () => {
    const text = brandInstructions(kit());
    expect(text).toContain("Fernhill Coffee");
    expect(text).toContain("Warm, plain-spoken");
    expect(text).toContain("- Traceable sourcing");
    expect(text).toContain("- synergy");
  });

  it("labels document insights by meaning, not by raw key", () => {
    const text = brandInstructions(kit({ insights: { taglines: ["Roasted on Mondays"], colours: ["#000000"] } }));
    expect(text).toContain("Taglines and key phrases: Roasted on Mondays");
    expect(text).not.toMatch(/### colours/);
  });

  it("caps the knowledge base so huge documents can't blow the context window", () => {
    const sources = Array.from({ length: 20 }, (_, i) => ({ name: `doc${i}.pdf`, kind: "document" as const, summary: "x".repeat(2000) }));
    const text = brandInstructions(kit({ sources }));
    expect(text.length).toBeLessThan(20_000);
  });

  it("skips one oversized summary without dropping the ones after it", () => {
    const sources = [
      { name: "huge.pdf", kind: "document" as const, summary: "h".repeat(30_000) },
      { name: "small.md", kind: "document" as const, summary: "SMALL SUMMARY" },
    ];
    const text = brandInstructions(kit({ sources }));
    expect(text).toContain("SMALL SUMMARY");
    expect(text).not.toContain("hhhh");
  });

  it("uses carousel examples for carousels and post examples for posts", () => {
    const k = buildBrandKit({
      brand: { name: "A" },
      voice: { examples: { posts: { good: ["POST EXAMPLE"] }, carousels: { good: ["CAROUSEL EXAMPLE"] } } },
    });
    expect(brandInstructions(k, "posts")).toContain("POST EXAMPLE");
    expect(brandInstructions(k, "carousels")).toContain("CAROUSEL EXAMPLE");
    expect(brandInstructions(k, "carousels")).not.toContain("POST EXAMPLE");
  });
});

describe("contact policy", () => {
  it("forbids fabricated contact details when none are verified", () => {
    const text = contactPolicySection(buildBrandKit({ brand: { name: "A" } }));
    expect(text).toMatch(/do not fabricate/i);
  });

  it("lists verified details verbatim", () => {
    const text = contactPolicySection(buildBrandKit({ brand: { name: "A", email: "hi@a.test" }, social: { instagram: "@a" } }));
    expect(text).toContain("- Email: hi@a.test");
    expect(text).toContain("- instagram: @a");
  });
});

describe("image prompts", () => {
  it("apply visual DNA and the brand palette (the original pipeline ignored both)", () => {
    const prompt = buildImagePrompt(kit(), { subject: "A barista pouring a flat white" });
    expect(prompt).toContain("Subject: A barista pouring a flat white");
    expect(prompt).toContain("hard window light");
    expect(prompt).toContain("primary #2F4F3A");
    expect(prompt).toContain("Avoid: neon, glossy");
    expect(prompt).toMatch(/Avoid:.*\btext\b/);
  });

  it("let an explicit brand style override visual DNA", () => {
    const k = kit({}, { ...PROFILE, visual: { ...PROFILE.visual, style: { style: { primary: "illustration", quality: "flat vector", lighting: "flat", mood: "playful" } } } });
    expect(resolveVisualStyle(k).style.primary).toBe("illustration");
    expect(resolveVisualStyle(k).technical.camera).toBe("50mm, f/2.8");
  });

  it("accept a deep-partial explicit style (just a mood)", () => {
    const k = kit({}, { ...PROFILE, visual: { ...PROFILE.visual, style: { style: { mood: "playful" }, keywords: { include: ["sunny"] } } } });
    const style = resolveVisualStyle(k);
    expect(style.style.mood).toBe("playful");
    expect(style.style.lighting).toBe("hard window light");
    expect(style.keywords.include).toContain("sunny");
  });

  it("render carousel text in the brand's fonts and colours", () => {
    const prompt = buildSlidePrompt(kit(), { heading: "Know your origin", body: "Every bag is traceable.", visual: "green coffee cherries" }, { index: 2, total: 6 });
    expect(prompt).toContain('"Know your origin" — Fraunces, weight 800');
    expect(prompt).toContain("Work Sans");
    expect(prompt).toContain("#FAF7F0");
    expect(prompt).toContain("#D98E04");
    expect(prompt).not.toContain("#FD7B41");
  });

  it("forbid rendered contact details when the brand has none", () => {
    const k = buildBrandKit({ brand: { name: "A" } });
    const prompt = buildSlidePrompt(k, { heading: "H", body: "", visual: "v" }, { index: 1, total: 3 });
    expect(prompt).toMatch(/never render a URL/);
    expect(prompt).not.toContain("BODY:");
  });
});

describe("post prompt", () => {
  it("asks for an exact count per platform (the original rounded 5 posts / 2 platforms to 6)", () => {
    const prompt = buildPostPrompt(kit(), { brief: "Launch", platforms: ["linkedin", "twitter"], postsPerPlatform: 2 });
    expect(prompt).toContain("Exactly 4 posts: 2 for linkedin, 2 for x.");
    expect(prompt).toContain("280 characters maximum");
  });

  it("supports threads and bluesky platform rules and character limits", () => {
    const prompt = buildPostPrompt(kit(), { brief: "Launch", platforms: ["threads", "bluesky"], postsPerPlatform: 1 });
    expect(prompt).toContain("Exactly 2 posts: 1 for threads, 1 for bluesky.");
    expect(prompt).toContain("500 characters maximum");
    expect(prompt).toContain("300 graphemes/characters maximum");
  });

  it("applies the pillar mix across the whole batch", () => {
    const k = kit({}, { ...PROFILE, voice: { ...PROFILE.voice, pillarMix: { educational: 50, promotional: 50 } } });
    const prompt = buildPostPrompt(k, { brief: "x", platforms: ["linkedin", "instagram"], postsPerPlatform: 1 });
    expect(prompt).toContain("1 × Educational");
    expect(prompt).toContain("1 × Promotional");
  });

  it("validates input", () => {
    expect(() => buildPostPrompt(kit(), { brief: " ", platforms: ["linkedin"] })).toThrow(/brief/);
    expect(() => buildPostPrompt(kit(), { brief: "x", platforms: [] })).toThrow(/platform/);
    expect(() => buildPostPrompt(kit(), { brief: "x", platforms: ["linkedin"], postsPerPlatform: 0 })).toThrow();
  });
});

describe("distributePosts", () => {
  it("always sums to the post count", () => {
    for (let n = 1; n <= 12; n++) {
      const d = distributePosts(n, { insights: 30, educational: 25, behind_scenes: 25, personal: 15, promotional: 5 });
      expect(Object.values(d).reduce((a, b) => a + (b ?? 0), 0)).toBe(n);
    }
  });

  it("returns nothing for an empty mix", () => {
    expect(distributePosts(5, {})).toEqual({});
  });
});
