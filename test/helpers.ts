import { MockImageModelV4, MockLanguageModelV4 } from "ai/test";
import { buildBrandKit } from "../src/brand/kit.js";
import type { BrandKit, BrandProfileInput, VisualStyle } from "../src/brand/schema.js";

export interface Call {
  instructions: string;
  prompt: string;
  hasImage: boolean;
}

type Responder = (call: Call, index: number) => unknown;

/** Flatten an AI SDK prompt into plain strings so tests can assert on it. */
function flatten(prompt: Array<{ role: string; content: unknown }>): Call {
  let instructions = "";
  let text = "";
  let hasImage = false;
  for (const msg of prompt) {
    if (msg.role === "system") instructions += String(msg.content);
    else if (Array.isArray(msg.content)) {
      for (const part of msg.content as Array<{ type: string; text?: string; mediaType?: string }>) {
        if (part.type === "text") text += part.text ?? "";
        if (part.type === "file" || part.type === "image") hasImage = true;
      }
    }
  }
  return { instructions, prompt: text, hasImage };
}

/**
 * A mock language model. `respond` returns either a string (sent as-is) or an
 * object (sent as JSON). Throw from it to simulate a provider error.
 */
export function mockModel(respond: Responder) {
  const calls: Call[] = [];
  const model = new MockLanguageModelV4({
    doGenerate: async (options) => {
      const call = flatten(options.prompt as Array<{ role: string; content: unknown }>);
      calls.push(call);
      const value = respond(call, calls.length - 1);
      const text = typeof value === "string" ? value : JSON.stringify(value);
      return {
        content: [{ type: "text", text }],
        finishReason: { unified: "stop", raw: undefined },
        usage: {
          inputTokens: { total: 100, noCache: 100, cacheRead: undefined, cacheWrite: undefined },
          outputTokens: { total: 50, text: 50, reasoning: undefined },
        },
        warnings: [],
      };
    },
  });
  return { model, calls };
}

export const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function mockImageModel(opts: { fail?: (prompt: string) => boolean } = {}) {
  const calls: Array<{ prompt: string; aspectRatio?: string }> = [];
  const model = new MockImageModelV4({
    maxImagesPerCall: 4,
    doGenerate: async (options) => {
      const prompt = options.prompt ?? "";
      calls.push({ prompt, ...(options.aspectRatio ? { aspectRatio: options.aspectRatio } : {}) });
      if (opts.fail?.(prompt)) throw new Error("provider exploded");
      return {
        images: Array.from({ length: options.n }, () => PNG_BYTES),
        warnings: [],
        response: { timestamp: new Date(0), modelId: "mock-image", headers: undefined },
      };
    },
  });
  return { model, calls };
}

export const STYLE: VisualStyle = {
  style: { primary: "editorial", quality: "magazine finish", lighting: "hard window light", mood: "calm, confident" },
  technical: { camera: "50mm, f/2.8", rendering: "film grain", colorGrading: "muted earth tones" },
  materials: { surfaces: "raw linen, oak", people: "unretouched skin" },
  environment: { setting: "sunlit studio", timeOfDay: "morning", atmosphere: "still" },
  composition: { perspective: "eye level", framing: "rule of thirds", subjectPlacement: "left third", negativeSpace: "generous, top right" },
  keywords: { include: ["tactile", "honest"], avoid: ["neon", "glossy"] },
};

export const PROFILE: BrandProfileInput = {
  brand: {
    name: "Fernhill Coffee",
    description: "Small-batch roaster supplying independent cafes.",
    website: "fernhill.example",
  },
  voice: {
    tone: "Warm, plain-spoken, quietly expert",
    pillars: ["Traceable sourcing", "Craft over hype"],
    wordsToUse: ["roast", "origin"],
    wordsToAvoid: ["synergy", "disrupt"],
  },
  audience: { description: "Independent cafe owners" },
  visual: {
    palette: { primary: "#2F4F3A", accent: "#D98E04", textOnDark: "#FAF7F0" },
    typography: { heading: { family: "Fraunces", weight: 800 }, body: { family: "Work Sans" } },
  },
};

export function kit(overrides: Partial<Parameters<typeof buildBrandKit>[1]> = {}, profile: BrandProfileInput = PROFILE): BrandKit {
  return buildBrandKit(profile, { now: new Date("2026-01-01T00:00:00Z"), visualDna: STYLE, ...overrides });
}
