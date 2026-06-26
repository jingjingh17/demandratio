import type { RawPostInput, SourceName } from "@/lib/types";

export type FetchContext = {
  limit: number;
  config?: {
    redditSubreddits: string[];
    hnQueries: string[];
    githubQueries: string[];
  };
};

export type SourceAdapter = {
  name: SourceName;
  fetch: (context: FetchContext) => Promise<RawPostInput[]>;
};
