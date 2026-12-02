import type { ImageModel, LanguageModel, LanguageModelUsage } from "ai";

/**
 * Models are anything the Vercel AI SDK accepts: a provider instance such as
 * `anthropic("claude-sonnet-5-5")`, or a plain "provider/model" string that
 * resolves through the AI SDK's global provider (Vercel AI Gateway by default).
 */
/**
 * A model reference: an AI SDK model instance, or a "provider/model" string.
 * (Declared as `string | instance` because the gateway's literal model-ID union
 * is too large for TypeScript to combine with `??` and spreads.)
 */
export type LanguageModelRef = string | Exclude<LanguageModel, string>;
export type ImageModelRef = string | Exclude<ImageModel, string>;

export interface KitModels {
  /** Cheap, fast model for extraction, classification and analysis. */
  fast: LanguageModelRef;
  /** Strongest writer for user-facing copy. */
  quality: LanguageModelRef;
  /** Vision-capable model for analysing brand images. Defaults to `fast`. */
  vision?: LanguageModelRef;
  /** Image model for generating brand imagery. Required only for image/carousel rendering. */
  image?: ImageModelRef;
}

export const DEFAULT_MODELS: KitModels = {
  fast: "anthropic/claude-haiku-5.5",
  quality: "anthropic/claude-sonnet-5.5",
  image: "openai/gpt-image-2",
};

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

/** Optional web search used by the research stage of the content pipeline. */
export interface SearchProvider {
  name: string;
  search(query: string): Promise<SearchResult[]>;
}

export type KitEvent =
  | { type: "stage_start"; stage: string; message: string }
  | { type: "stage_update"; stage: string; message: string }
  | { type: "stage_complete"; stage: string; message?: string; data?: unknown }
  | { type: "stage_skipped"; stage: string; reason: string }
  | { type: "warning"; stage: string; message: string };

export interface UsageRecord {
  stage: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  images?: number;
}

export interface KitRuntimeOptions {
  models?: Partial<KitModels>;
  search?: SearchProvider;
  /** Progress callback — wire it to a log, an SSE stream, or a UI. */
  onEvent?: (event: KitEvent) => void;
  /** Abort long-running work (all model calls receive this signal). */
  abortSignal?: AbortSignal;
  /** Max parallel model calls for fan-out stages (documents, images). Default 4. */
  concurrency?: number;
}

/** Internal resolved context passed between stages. */
export interface KitContext {
  models: KitModels & { vision: LanguageModelRef };
  search?: SearchProvider;
  emit: (event: KitEvent) => void;
  abortSignal?: AbortSignal;
  concurrency: number;
  usage: UsageRecord[];
  warnings: string[];
}

export function createContext(options: KitRuntimeOptions = {}): KitContext {
  const given: Partial<KitModels> = options.models ?? {};
  const fast: LanguageModelRef = given.fast ?? DEFAULT_MODELS.fast;
  const resolved: KitContext["models"] = {
    fast,
    quality: given.quality ?? DEFAULT_MODELS.quality,
    vision: given.vision ?? fast,
  };
  // `image: undefined` explicitly disables image generation; omit it to use the default.
  const image: ImageModelRef | undefined = "image" in given ? given.image : DEFAULT_MODELS.image;
  if (image) resolved.image = image;
  const warnings: string[] = [];
  const onEvent = options.onEvent;
  return {
    models: resolved,
    search: options.search,
    abortSignal: options.abortSignal,
    concurrency: positiveInt(options.concurrency, 4),
    usage: [],
    warnings,
    emit: (event) => {
      if (event.type === "warning") warnings.push(`[${event.stage}] ${event.message}`);
      try {
        onEvent?.(event);
      } catch {
        // A faulty listener must never break generation.
      }
    },
  };
}

/** NaN, 0, negatives and non-numbers fall back to the default instead of silently running nothing. */
function positiveInt(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 1 ? Math.floor(value) : fallback;
}

export function modelName(model: LanguageModelRef | ImageModelRef | undefined): string {
  if (!model) return "none";
  if (typeof model === "string") return model;
  const m = model as { provider?: string; modelId?: string };
  return [m.provider, m.modelId].filter(Boolean).join(":") || "custom";
}

export function recordUsage(
  ctx: KitContext,
  stage: string,
  model: LanguageModelRef | ImageModelRef,
  usage?: Partial<LanguageModelUsage>,
  images?: number,
): void {
  ctx.usage.push({
    stage,
    model: modelName(model),
    inputTokens: usage?.inputTokens ?? 0,
    outputTokens: usage?.outputTokens ?? 0,
    ...(images !== undefined ? { images } : {}),
  });
}

export function summarizeUsage(records: UsageRecord[]) {
  return {
    inputTokens: records.reduce((s, r) => s + r.inputTokens, 0),
    outputTokens: records.reduce((s, r) => s + r.outputTokens, 0),
    images: records.reduce((s, r) => s + (r.images ?? 0), 0),
    byStage: records,
  };
}

/** Run async work over items with bounded concurrency, preserving input order. */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      try {
        results[index] = { status: "fulfilled", value: await fn(items[index] as T, index) };
      } catch (reason) {
        results[index] = { status: "rejected", reason };
      }
    }
  });
  await Promise.all(workers);
  return results;
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
