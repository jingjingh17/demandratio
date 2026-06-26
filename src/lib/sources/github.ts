import { getEnv, splitList } from "@/lib/env";
import type { RawPostInput } from "@/lib/types";
import type { FetchContext, SourceAdapter } from "@/lib/sources/types";

type GitHubSearchResponse = {
  items?: Array<{
    id: number;
    html_url: string;
    title: string;
    user?: { login?: string };
    body?: string;
    comments?: number;
    created_at: string;
    reactions?: { total_count?: number };
    repository_url?: string;
  }>;
};

export const githubAdapter: SourceAdapter = {
  name: "github",
  async fetch(context: FetchContext) {
    const env = getEnv();
    const queries = context.config?.githubQueries.length ? context.config.githubQueries : splitList(env.INGEST_GITHUB_QUERIES);
    const perQuery = Math.max(5, Math.ceil(context.limit / Math.max(queries.length, 1)));
    const results: RawPostInput[] = [];

    for (const query of queries) {
      const url = new URL("https://api.github.com/search/issues");
      url.searchParams.set("q", `${query} is:issue sort:updated-desc`);
      url.searchParams.set("per_page", String(Math.min(perQuery, 30)));

      const headers: HeadersInit = {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "DemandRadar/0.1",
      };
      if (env.GITHUB_TOKEN) {
        headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
      }

      const response = await fetch(url, { headers });
      if (!response.ok) {
        throw new Error(`GitHub search failed: ${response.status} ${await response.text()}`);
      }

      const data = (await response.json()) as GitHubSearchResponse;
      for (const item of data.items ?? []) {
        results.push({
          source: "github",
          externalId: String(item.id),
          url: item.html_url,
          title: item.title,
          author: item.user?.login ?? null,
          contentText: [item.title, item.body ?? ""].join("\n\n"),
          score: item.reactions?.total_count ?? 0,
          commentCount: item.comments ?? 0,
          publishedAt: item.created_at,
          rawJson: item,
        });
      }
    }

    return results.slice(0, context.limit);
  },
};
