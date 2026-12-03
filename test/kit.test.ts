import { describe, expect, it } from "vitest";
import { buildBrandKit, compact, mergeInsights, scoreCompleteness } from "../src/brand/kit.js";
import { brandKitSchema, normalizePlatform } from "../src/brand/schema.js";
import { PROFILE, STYLE, kit } from "./helpers.js";

describe("buildBrandKit", () => {
  it("produces a kit that validates against the schema", () => {
    const k = kit();
    expect(brandKitSchema.parse(k)).toEqual(k);
    expect(k.meta.updatedAt).toBe("2026-01-01T00:00:00.000Z");
  });

  it("requires a brand name", () => {
    expect(() => buildBrandKit({ brand: { name: "  " } })).toThrow(/name/i);
  });

  it("drops empty strings, lists and sections", () => {
    const k = buildBrandKit({
      brand: { name: "Acme", description: "", website: "  " },
      voice: { tone: "", pillars: ["", "  "], wordsToUse: [] },
      audience: { description: "" },
      social: { linkedin: "" },
    });
    expect(k.brand).toEqual({ name: "Acme" });
    expect(k.voice).toBeUndefined();
    expect(k.audience).toBeUndefined();
    expect(k.social).toBeUndefined();
  });

  it("de-duplicates list fields", () => {
    const k = buildBrandKit({ brand: { name: "A" }, voice: { pillars: ["Speed", "Speed ", "Trust"] } });
    expect(k.voice?.pillars).toEqual(["Speed", "Trust"]);
  });

  it("keeps zero-valued tone sliders", () => {
    const k = buildBrandKit({ brand: { name: "A" }, voice: { sliders: { formality: 0 } } });
    expect(k.voice?.sliders).toEqual({ formality: 0 });
  });

  it("rejects malformed hex colours instead of passing them to image models", () => {
    expect(() => buildBrandKit({ brand: { name: "A" }, visual: { palette: { primary: "blue" } } })).toThrow(/hex/);
  });
});

describe("scoreCompleteness", () => {
  it("is 5 for a name-only brand", () => {
    expect(buildBrandKit({ brand: { name: "A" } }).meta.completeness).toBe(5);
  });

  it("reaches 100 when every input is present", () => {
    const k = kit({ sources: [{ name: "guide.pdf", kind: "document" }] }, {
      ...PROFILE,
      voice: { ...PROFILE.voice, examples: { posts: { good: ["A great post"] } } },
    });
    expect(k.meta.completeness).toBe(100);
    const { meta: _meta, ...rest } = k;
    expect(scoreCompleteness(rest)).toBe(100);
  });

  it("counts visual DNA as visual direction", () => {
    const without = buildBrandKit({ brand: { name: "A" } }).meta.completeness;
    const withDna = buildBrandKit({ brand: { name: "A" } }, { visualDna: STYLE }).meta.completeness;
    expect(withDna - without).toBe(10);
  });
});

describe("mergeInsights", () => {
  it("merges and de-duplicates case-insensitively, normalising hex case", () => {
    const merged = mergeInsights(
      { colours: ["#abcdef"], values: ["Craft"] },
      { colours: ["#ABCDEF", "#123456"], values: ["craft", "Care"] },
      undefined,
    );
    expect(merged.colours).toEqual(["#ABCDEF", "#123456"]);
    expect(merged.values).toEqual(["Craft", "Care"]);
  });
});

describe("compact", () => {
  it("keeps falsy-but-meaningful values", () => {
    expect(compact({ a: 0, b: false, c: "", d: [] })).toEqual({ a: 0, b: false });
  });
});

describe("normalizePlatform", () => {
  it("maps aliases (the original app crashed on 'twitter' images)", () => {
    expect(normalizePlatform("Twitter")).toBe("x");
    expect(normalizePlatform("xcom")).toBe("x");
    expect(normalizePlatform(" LinkedIn ")).toBe("linkedin");
    expect(normalizePlatform("threads.net")).toBe("threads");
    expect(normalizePlatform("bsky")).toBe("bluesky");
    expect(normalizePlatform("bsky.app")).toBe("bluesky");
    expect(() => normalizePlatform("myspace")).toThrow(/Unsupported platform/);
  });
});
