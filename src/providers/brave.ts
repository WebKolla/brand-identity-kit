import type { SearchProvider, SearchResult } from "../config.js";

export interface BraveSearchOptions {
  /** Defaults to process.env.BRAVE_API_KEY. */
  apiKey?: string;
  /** Results per query (max 20). Default 8. */
  count?: number;
  /** Request timeout in ms. Default 10s. */
  timeoutMs?: number;
}

/** Web search via the Brave Search API (https://brave.com/search/api/). */
export function braveSearch(options: BraveSearchOptions = {}): SearchProvider {
  const apiKey = options.apiKey ?? process.env.BRAVE_API_KEY;
  if (!apiKey) throw new Error("Brave Search needs an API key (BRAVE_API_KEY)");
  const count = Math.min(Math.max(options.count ?? 8, 1), 20);

  return {
    name: "Brave Search",
    async search(query: string): Promise<SearchResult[]> {
      const url = new URL("https://api.search.brave.com/res/v1/web/search");
      url.searchParams.set("q", query);
      url.searchParams.set("count", String(count));
      const res = await fetch(url, {
        headers: { "X-Subscription-Token": apiKey, Accept: "application/json" },
        signal: AbortSignal.timeout(options.timeoutMs ?? 10_000),
      });
      if (!res.ok) throw new Error(`Brave Search error ${res.status}`);
      const data = (await res.json()) as { web?: { results?: Array<{ title?: string; url?: string; description?: string }> } };
      return (data.web?.results ?? []).map((r) => ({
        title: r.title ?? "",
        url: r.url ?? "",
        snippet: (r.description ?? "").replace(/<[^>]+>/g, ""),
      }));
    },
  };
}
