import { getEnv, splitList } from "@/lib/env";
import type { RawPostInput } from "@/lib/types";
import type { FetchContext, SourceAdapter } from "@/lib/sources/types";

type HnHit = {
  objectID: string;
  title?: string;
  story_title?: string;
  url?: string;
  story_url?: string;
  author?: string;
  points?: number;
  num_comments?: number;
  created_at?: string;
  comment_text?: string;
  story_text?: string;
};

type HnResponse = {
  hits?: HnHit[];
};

export const hackerNewsAdapter: SourceAdapter = {
  name: "hackernews",
  async fetch(context: FetchContext) {
    const queries = context.config?.hnQueries.length ? context.config.hnQueries : splitList(getEnv().INGEST_HN_QUERIES);
    const perQuery = Math.max(5, Math.ceil(context.limit / Math.max(queries.length, 1)));
    const results: RawPostInput[] = [];

    for (const query of queries) {
      const url = new URL("https://hn.algolia.com/api/v1/search_by_date");
      url.searchParams.set("query", query);
      url.searchParams.set("tags", "story,comment");
      url.searchParams.set("hitsPerPage", String(perQuery));

      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Hacker News fetch failed: ${response.status}`);
      }

      const data = (await response.json()) as HnResponse;
      for (const hit of data.hits ?? []) {
        const title = hit.title ?? hit.story_title ?? query;
        const body = hit.story_text ?? hit.comment_text ?? "";
        const targetUrl = hit.url ?? hit.story_url ?? `https://news.ycombinator.com/item?id=${hit.objectID}`;
        results.push({
          source: "hackernews",
          externalId: hit.objectID,
          url: targetUrl,
          title,
          author: hit.author ?? null,
          contentText: [title, body.replace(/<[^>]*>/g, " ")].join("\n\n"),
          score: hit.points ?? 0,
          commentCount: hit.num_comments ?? 0,
          publishedAt: hit.created_at ?? new Date().toISOString(),
          rawJson: hit,
        });
      }
    }

    return results.slice(0, context.limit);
  },
};
