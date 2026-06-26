import { getEnv, splitList } from "@/lib/env";
import type { RawPostInput } from "@/lib/types";
import type { FetchContext, SourceAdapter } from "@/lib/sources/types";

type RedditListing = {
  data?: {
    children?: Array<{
      data?: {
        id?: string;
        name?: string;
        subreddit?: string;
        title?: string;
        selftext?: string;
        author?: string;
        permalink?: string;
        url?: string;
        score?: number;
        num_comments?: number;
        created_utc?: number;
      };
    }>;
  };
};

let tokenCache: { token: string; expiresAt: number } | null = null;

async function getAccessToken() {
  const env = getEnv();
  if (!env.REDDIT_CLIENT_ID || !env.REDDIT_CLIENT_SECRET) {
    return null;
  }

  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) {
    return tokenCache.token;
  }

  const basic = Buffer.from(`${env.REDDIT_CLIENT_ID}:${env.REDDIT_CLIENT_SECRET}`).toString("base64");
  const response = await fetch("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": env.REDDIT_USER_AGENT,
    },
    body: "grant_type=client_credentials",
  });

  if (!response.ok) {
    throw new Error(`Reddit OAuth failed: ${response.status} ${await response.text()}`);
  }

  const data = (await response.json()) as { access_token: string; expires_in: number };
  tokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
  return tokenCache.token;
}

export const redditAdapter: SourceAdapter = {
  name: "reddit",
  async fetch(context: FetchContext) {
    const env = getEnv();
    const token = await getAccessToken();
    if (!token) {
      return [];
    }

    const subreddits = context.config?.redditSubreddits.length
      ? context.config.redditSubreddits
      : splitList(env.INGEST_REDDIT_SUBREDDITS);
    const perSubreddit = Math.max(5, Math.ceil(context.limit / Math.max(subreddits.length, 1)));
    const results: RawPostInput[] = [];

    for (const subreddit of subreddits) {
      const url = new URL(`https://oauth.reddit.com/r/${encodeURIComponent(subreddit)}/new`);
      url.searchParams.set("limit", String(perSubreddit));

      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
          "User-Agent": env.REDDIT_USER_AGENT,
        },
      });

      if (!response.ok) {
        throw new Error(`Reddit fetch failed for r/${subreddit}: ${response.status}`);
      }

      const listing = (await response.json()) as RedditListing;
      for (const child of listing.data?.children ?? []) {
        const post = child.data;
        if (!post?.id || !post.title) {
          continue;
        }

        const contentText = [post.title, post.selftext ?? ""].filter(Boolean).join("\n\n");
        results.push({
          source: "reddit",
          externalId: post.name ?? post.id,
          url: post.permalink ? `https://www.reddit.com${post.permalink}` : post.url ?? "",
          title: post.title,
          author: post.author ?? null,
          contentText,
          score: post.score ?? 0,
          commentCount: post.num_comments ?? 0,
          publishedAt: new Date((post.created_utc ?? Date.now() / 1000) * 1000).toISOString(),
          rawJson: post,
        });
      }
    }

    return results.slice(0, context.limit);
  },
};
