import { githubAdapter } from "@/lib/sources/github";
import { hackerNewsAdapter } from "@/lib/sources/hackernews";
import { redditAdapter } from "@/lib/sources/reddit";
import type { SourceAdapter } from "@/lib/sources/types";

export const sourceAdapters: SourceAdapter[] = [redditAdapter, hackerNewsAdapter, githubAdapter];
