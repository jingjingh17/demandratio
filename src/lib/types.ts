export type SourceName = "reddit" | "hackernews" | "github";

export type RawPostInput = {
  source: SourceName;
  externalId: string;
  url: string;
  title: string;
  author: string | null;
  contentText: string;
  score: number;
  commentCount: number;
  publishedAt: string;
  rawJson: unknown;
};

export type RawPost = {
  id: string;
  source: SourceName;
  externalId: string;
  url: string;
  title: string;
  authorHash: string | null;
  contentText: string;
  contentExcerpt: string;
  contentHash: string;
  score: number;
  commentCount: number;
  publishedAt: string;
  fetchedAt: string;
  rawJson: string;
  retentionUntil: string;
  status: "new" | "processed" | "ignored";
};

export type DemandSignal = {
  id: string;
  rawPostId: string;
  problem: string;
  audience: string;
  currentSolution: string;
  painLevel: number;
  urgency: number;
  willingnessToPay: number;
  productAngle: string;
  evidence: string[];
  tags: string[];
  confidence: number;
  model: string;
  createdAt: string;
};

export type Opportunity = {
  id: string;
  clusterId: string | null;
  title: string;
  audience: string;
  problemSummary: string;
  productAngle: string;
  mvp: string;
  score: number;
  painScore: number;
  velocityScore: number;
  wtpScore: number;
  evidenceCount: number;
  sourceMix: Record<string, number>;
  trend: Array<{ date: string; count: number }>;
  tags: string[];
  createdAt: string;
  updatedAt: string;
};

export type DashboardData = {
  stats: {
    opportunityCount: number;
    rawClueCount: number;
    signalCount: number;
    avgScore: number;
    deepseekCostUsd: number;
    latestRunStatus: string;
    schedulerEnabled: boolean;
    demoMode: boolean;
  };
  opportunities: Opportunity[];
  signals: DemandSignal[];
  sourceHealth: Array<{
    source: SourceName;
    rawCount: number;
    signalCount: number;
    lastFetchedAt: string | null;
  }>;
  runs: Array<{
    id: string;
    source: string;
    status: string;
    fetchedCount: number;
    insertedCount: number;
    startedAt: string;
    finishedAt: string | null;
    error: string | null;
  }>;
  ingestConfig: {
    redditSubreddits: string[];
    hnQueries: string[];
    githubQueries: string[];
    limitPerSource: number;
  };
};
