import type { Client, InValue } from "@libsql/client";
import { getDbClient } from "@/lib/db/client";
import { ensureDatabase } from "@/lib/db/migrations";
import { getEnv, hasDatabaseEnv, splitList } from "@/lib/env";
import { anonymize, makeContentHash } from "@/lib/hash";
import { daysFromNow, nowIso } from "@/lib/time";
import type { DashboardData, DemandSignal, Opportunity, RawPost, RawPostInput, SourceName } from "@/lib/types";
import { demoDashboardData } from "@/lib/demo-data";

type Row = Record<string, unknown>;

function valueToString(value: unknown): string {
  return typeof value === "string" ? value : String(value ?? "");
}

function valueToNumber(value: unknown): number {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== "string" || value.length === 0) {
    return fallback;
  }

  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function rowToRawPost(row: Row): RawPost {
  return {
    id: valueToString(row.id),
    source: valueToString(row.source) as SourceName,
    externalId: valueToString(row.external_id),
    url: valueToString(row.url),
    title: valueToString(row.title),
    authorHash: row.author_hash ? valueToString(row.author_hash) : null,
    contentText: valueToString(row.content_text),
    contentExcerpt: valueToString(row.content_excerpt),
    contentHash: valueToString(row.content_hash),
    score: valueToNumber(row.score),
    commentCount: valueToNumber(row.comment_count),
    publishedAt: valueToString(row.published_at),
    fetchedAt: valueToString(row.fetched_at),
    rawJson: valueToString(row.raw_json),
    retentionUntil: valueToString(row.retention_until),
    status: valueToString(row.status) as RawPost["status"],
  };
}

function rowToSignal(row: Row): DemandSignal {
  return {
    id: valueToString(row.id),
    rawPostId: valueToString(row.raw_post_id),
    problem: valueToString(row.problem),
    audience: valueToString(row.audience),
    currentSolution: valueToString(row.current_solution),
    painLevel: valueToNumber(row.pain_level),
    urgency: valueToNumber(row.urgency),
    willingnessToPay: valueToNumber(row.willingness_to_pay),
    productAngle: valueToString(row.product_angle),
    evidence: parseJson<string[]>(row.evidence_json, []),
    tags: parseJson<string[]>(row.tags_json, []),
    confidence: valueToNumber(row.confidence),
    model: valueToString(row.model),
    createdAt: valueToString(row.created_at),
  };
}

function rowToOpportunity(row: Row): Opportunity {
  return {
    id: valueToString(row.id),
    clusterId: row.cluster_id ? valueToString(row.cluster_id) : null,
    title: valueToString(row.title),
    audience: valueToString(row.audience),
    problemSummary: valueToString(row.problem_summary),
    productAngle: valueToString(row.product_angle),
    mvp: valueToString(row.mvp),
    score: valueToNumber(row.score),
    painScore: valueToNumber(row.pain_score),
    velocityScore: valueToNumber(row.velocity_score),
    wtpScore: valueToNumber(row.wtp_score),
    evidenceCount: valueToNumber(row.evidence_count),
    sourceMix: parseJson<Record<string, number>>(row.source_mix_json, {}),
    trend: parseJson<Array<{ date: string; count: number }>>(row.trend_json, []),
    tags: parseJson<string[]>(row.tags_json, []),
    createdAt: valueToString(row.created_at),
    updatedAt: valueToString(row.updated_at),
  };
}

export class DemandRepository {
  constructor(private readonly client: Client) {}

  static async create() {
    const client = getDbClient();
    await ensureDatabase(client);
    return new DemandRepository(client);
  }

  async createFetchRun(source: string) {
    const id = crypto.randomUUID();
    await this.client.execute({
      sql: "INSERT INTO fetch_runs (id, source, status, started_at) VALUES (?, ?, ?, ?)",
      args: [id, source, "running", nowIso()],
    });
    return id;
  }

  async finishFetchRun(id: string, status: "completed" | "failed", fetchedCount: number, insertedCount: number, error?: string) {
    await this.client.execute({
      sql: `UPDATE fetch_runs
        SET status = ?, fetched_count = ?, inserted_count = ?, finished_at = ?, error = ?
        WHERE id = ?`,
      args: [status, fetchedCount, insertedCount, nowIso(), error ?? null, id],
    });
  }

  async insertRawPosts(posts: RawPostInput[]) {
    const env = getEnv();
    let inserted = 0;
    const rawPosts: RawPost[] = [];

    for (const post of posts) {
      const id = crypto.randomUUID();
      const fetchedAt = nowIso();
      const contentHash = makeContentHash([post.source, post.externalId, post.url, post.title, post.contentText]);
      const rawPost: RawPost = {
        id,
        source: post.source,
        externalId: post.externalId,
        url: post.url,
        title: post.title.trim().slice(0, 500),
        authorHash: anonymize(post.author),
        contentText: post.contentText.trim(),
        contentExcerpt: post.contentText.trim().slice(0, 420),
        contentHash,
        score: post.score,
        commentCount: post.commentCount,
        publishedAt: post.publishedAt,
        fetchedAt,
        rawJson: JSON.stringify(post.rawJson),
        retentionUntil: daysFromNow(env.RAW_CONTENT_RETENTION_DAYS),
        status: "new",
      };

      const result = await this.client.execute({
        sql: `INSERT OR IGNORE INTO raw_posts (
          id, source, external_id, url, title, author_hash, content_text, content_excerpt,
          content_hash, score, comment_count, published_at, fetched_at, raw_json, retention_until, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          rawPost.id,
          rawPost.source,
          rawPost.externalId,
          rawPost.url,
          rawPost.title,
          rawPost.authorHash,
          rawPost.contentText,
          rawPost.contentExcerpt,
          rawPost.contentHash,
          rawPost.score,
          rawPost.commentCount,
          rawPost.publishedAt,
          rawPost.fetchedAt,
          rawPost.rawJson,
          rawPost.retentionUntil,
          rawPost.status,
        ],
      });

      if (result.rowsAffected > 0) {
        inserted += 1;
        rawPosts.push(rawPost);
      }
    }

    return { inserted, rawPosts };
  }

  async getNewRawPosts(limit = 50) {
    const result = await this.client.execute({
      sql: `SELECT * FROM raw_posts
        WHERE status = 'new'
        ORDER BY score DESC, comment_count DESC, published_at DESC
        LIMIT ?`,
      args: [limit],
    });

    return result.rows.map((row) => rowToRawPost(row as Row));
  }

  async markRawPosts(ids: string[], status: RawPost["status"]) {
    if (ids.length === 0) {
      return;
    }

    const placeholders = ids.map(() => "?").join(",");
    await this.client.execute({
      sql: `UPDATE raw_posts SET status = ? WHERE id IN (${placeholders})`,
      args: [status, ...ids],
    });
  }

  async insertSignals(signals: DemandSignal[]) {
    for (const signal of signals) {
      await this.client.execute({
        sql: `INSERT INTO signals (
          id, raw_post_id, problem, audience, current_solution, pain_level, urgency,
          willingness_to_pay, product_angle, evidence_json, tags_json, confidence, model, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          signal.id,
          signal.rawPostId,
          signal.problem,
          signal.audience,
          signal.currentSolution,
          signal.painLevel,
          signal.urgency,
          signal.willingnessToPay,
          signal.productAngle,
          JSON.stringify(signal.evidence),
          JSON.stringify(signal.tags),
          signal.confidence,
          signal.model,
          signal.createdAt,
        ],
      });
    }
  }

  async insertLlmRun(run: {
    provider: string;
    model: string;
    promptVersion: string;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
    status: string;
    error?: string | null;
  }) {
    await this.client.execute({
      sql: `INSERT INTO llm_runs (
        id, provider, model, prompt_version, input_tokens, output_tokens, estimated_cost_usd,
        status, error, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        crypto.randomUUID(),
        run.provider,
        run.model,
        run.promptVersion,
        run.inputTokens,
        run.outputTokens,
        run.estimatedCostUsd,
        run.status,
        run.error ?? null,
        nowIso(),
      ],
    });
  }

  async replaceOpportunities(opportunities: Opportunity[]) {
    await this.client.execute("DELETE FROM opportunities");
    for (const opportunity of opportunities) {
      await this.client.execute({
        sql: `INSERT INTO opportunities (
          id, cluster_id, title, audience, problem_summary, product_angle, mvp, score,
          pain_score, velocity_score, wtp_score, evidence_count, source_mix_json,
          trend_json, tags_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          opportunity.id,
          opportunity.clusterId,
          opportunity.title,
          opportunity.audience,
          opportunity.problemSummary,
          opportunity.productAngle,
          opportunity.mvp,
          opportunity.score,
          opportunity.painScore,
          opportunity.velocityScore,
          opportunity.wtpScore,
          opportunity.evidenceCount,
          JSON.stringify(opportunity.sourceMix),
          JSON.stringify(opportunity.trend),
          JSON.stringify(opportunity.tags),
          opportunity.createdAt,
          opportunity.updatedAt,
        ],
      });
    }
  }

  async getAllSignals(limit = 500) {
    const result = await this.client.execute({
      sql: `SELECT * FROM signals ORDER BY created_at DESC LIMIT ?`,
      args: [limit],
    });

    return result.rows.map((row) => rowToSignal(row as Row));
  }

  async getDashboardData(): Promise<DashboardData> {
    const [
      opportunitiesResult,
      signalsResult,
      sourceResult,
      runsResult,
      statsResult,
      costResult,
      schedulerResult,
      configResult,
    ] = await Promise.all([
      this.client.execute("SELECT * FROM opportunities ORDER BY score DESC LIMIT 50"),
      this.client.execute("SELECT * FROM signals ORDER BY created_at DESC LIMIT 25"),
      this.client.execute(`SELECT
          raw_posts.source AS source,
          COUNT(DISTINCT raw_posts.id) AS raw_count,
          COUNT(DISTINCT signals.id) AS signal_count,
          MAX(raw_posts.fetched_at) AS last_fetched_at
        FROM raw_posts
        LEFT JOIN signals ON signals.raw_post_id = raw_posts.id
        GROUP BY raw_posts.source`),
      this.client.execute("SELECT * FROM fetch_runs ORDER BY started_at DESC LIMIT 8"),
      this.client.execute(`SELECT
          (SELECT COUNT(*) FROM opportunities) AS opportunity_count,
          (SELECT COUNT(*) FROM raw_posts) AS raw_clue_count,
          (SELECT COUNT(*) FROM signals) AS signal_count,
          (SELECT COALESCE(AVG(score), 0) FROM opportunities) AS avg_score,
          (SELECT COALESCE(status, 'idle') FROM fetch_runs ORDER BY started_at DESC LIMIT 1) AS latest_run_status`),
      this.client.execute("SELECT COALESCE(SUM(estimated_cost_usd), 0) AS cost FROM llm_runs"),
      this.client.execute("SELECT value FROM app_settings WHERE key = 'scheduler_enabled'"),
      this.client.execute("SELECT key, value FROM app_settings WHERE key IN ('reddit_subreddits', 'hn_queries', 'github_queries', 'limit_per_source')"),
    ]);

    const statsRow = (statsResult.rows[0] ?? {}) as Row;
    const costRow = (costResult.rows[0] ?? {}) as Row;
    const schedulerRow = (schedulerResult.rows[0] ?? {}) as Row;
    const config = this.parseIngestConfig(configResult.rows as Row[]);

    return {
      stats: {
        opportunityCount: valueToNumber(statsRow.opportunity_count),
        rawClueCount: valueToNumber(statsRow.raw_clue_count),
        signalCount: valueToNumber(statsRow.signal_count),
        avgScore: Math.round(valueToNumber(statsRow.avg_score)),
        deepseekCostUsd: Number(valueToNumber(costRow.cost).toFixed(4)),
        latestRunStatus: valueToString(statsRow.latest_run_status || "idle"),
        schedulerEnabled: valueToString(schedulerRow.value) === "true",
        demoMode: false,
      },
      opportunities: opportunitiesResult.rows.map((row) => rowToOpportunity(row as Row)),
      signals: signalsResult.rows.map((row) => rowToSignal(row as Row)),
      sourceHealth: sourceResult.rows.map((row) => ({
        source: valueToString((row as Row).source) as SourceName,
        rawCount: valueToNumber((row as Row).raw_count),
        signalCount: valueToNumber((row as Row).signal_count),
        lastFetchedAt: (row as Row).last_fetched_at ? valueToString((row as Row).last_fetched_at) : null,
      })),
      runs: runsResult.rows.map((row) => ({
        id: valueToString((row as Row).id),
        source: valueToString((row as Row).source),
        status: valueToString((row as Row).status),
        fetchedCount: valueToNumber((row as Row).fetched_count),
        insertedCount: valueToNumber((row as Row).inserted_count),
        startedAt: valueToString((row as Row).started_at),
        finishedAt: (row as Row).finished_at ? valueToString((row as Row).finished_at) : null,
        error: (row as Row).error ? valueToString((row as Row).error) : null,
      })),
      ingestConfig: config,
    };
  }

  async query<T = Row>(sql: string, args: InValue[] = []) {
    const result = await this.client.execute({ sql, args });
    return result.rows as T[];
  }

  async getSetting(key: string) {
    const result = await this.client.execute({
      sql: "SELECT value FROM app_settings WHERE key = ?",
      args: [key],
    });
    return result.rows[0] ? valueToString((result.rows[0] as Row).value) : null;
  }

  async setSetting(key: string, value: string) {
    await this.client.execute({
      sql: `INSERT INTO app_settings (key, value, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      args: [key, value, nowIso()],
    });
  }

  async getIngestConfig() {
    const result = await this.client.execute({
      sql: "SELECT key, value FROM app_settings WHERE key IN ('reddit_subreddits', 'hn_queries', 'github_queries', 'limit_per_source')",
    });
    return this.parseIngestConfig(result.rows as Row[]);
  }

  async setIngestConfig(config: DashboardData["ingestConfig"]) {
    const normalized = normalizeIngestConfig(config);
    await Promise.all([
      this.setSetting("reddit_subreddits", normalized.redditSubreddits.join(",")),
      this.setSetting("hn_queries", normalized.hnQueries.join(",")),
      this.setSetting("github_queries", normalized.githubQueries.join(",")),
      this.setSetting("limit_per_source", String(normalized.limitPerSource)),
    ]);
    return normalized;
  }

  private parseIngestConfig(rows: Row[]): DashboardData["ingestConfig"] {
    const env = getEnv();
    const values = new Map(rows.map((row) => [valueToString(row.key), valueToString(row.value)]));
    return normalizeIngestConfig({
      redditSubreddits: splitList(values.get("reddit_subreddits") || env.INGEST_REDDIT_SUBREDDITS),
      hnQueries: splitList(values.get("hn_queries") || env.INGEST_HN_QUERIES),
      githubQueries: splitList(values.get("github_queries") || env.INGEST_GITHUB_QUERIES),
      limitPerSource: Number(values.get("limit_per_source") || 40),
    });
  }
}

export function normalizeIngestConfig(config: DashboardData["ingestConfig"]): DashboardData["ingestConfig"] {
  return {
    redditSubreddits: config.redditSubreddits.map((item) => item.trim()).filter(Boolean).slice(0, 30),
    hnQueries: config.hnQueries.map((item) => item.trim()).filter(Boolean).slice(0, 30),
    githubQueries: config.githubQueries.map((item) => item.trim()).filter(Boolean).slice(0, 30),
    limitPerSource: Math.min(200, Math.max(5, Math.round(Number(config.limitPerSource) || 40))),
  };
}

export async function getDashboardDataSafe(): Promise<DashboardData> {
  const env = getEnv();
  const emptyData: DashboardData = {
    stats: {
      opportunityCount: 0,
      rawClueCount: 0,
      signalCount: 0,
      avgScore: 0,
      deepseekCostUsd: 0,
      latestRunStatus: hasDatabaseEnv(env) ? "idle" : "not_configured",
      schedulerEnabled: false,
      demoMode: false,
    },
    opportunities: [],
    signals: [],
    sourceHealth: [
      { source: "reddit", rawCount: 0, signalCount: 0, lastFetchedAt: null },
      { source: "hackernews", rawCount: 0, signalCount: 0, lastFetchedAt: null },
      { source: "github", rawCount: 0, signalCount: 0, lastFetchedAt: null },
    ],
    runs: [],
    ingestConfig: {
      redditSubreddits: splitList(env.INGEST_REDDIT_SUBREDDITS),
      hnQueries: splitList(env.INGEST_HN_QUERIES),
      githubQueries: splitList(env.INGEST_GITHUB_QUERIES),
      limitPerSource: 40,
    },
  };

  if (!hasDatabaseEnv(env)) {
    return env.DEMO_DATA_ENABLED ? demoDashboardData : emptyData;
  }

  if (env.DEMO_DATA_ENABLED) {
    return demoDashboardData;
  }

  try {
    const repository = await DemandRepository.create();
    const data = await repository.getDashboardData();
    return data;
  } catch (error) {
    console.error("Falling back to demo dashboard data", error);
    return env.DEMO_DATA_ENABLED ? demoDashboardData : emptyData;
  }
}
