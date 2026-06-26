import { DemandRepository } from "@/lib/db/repository";
import { isLikelyDemandSignal } from "@/lib/pipeline/filter";
import { extractDemandSignals } from "@/lib/pipeline/deepseek";
import { buildOpportunities } from "@/lib/pipeline/scoring";
import { sourceAdapters } from "@/lib/sources";
import type { SourceName } from "@/lib/types";

export type PipelineRunOptions = {
  limitPerSource?: number;
  sources?: SourceName[];
};

export async function runPipeline(options: PipelineRunOptions = {}) {
  const repository = await DemandRepository.create();
  const ingestConfig = await repository.getIngestConfig();
  const selectedSources = new Set(options.sources ?? sourceAdapters.map((adapter) => adapter.name));
  const limitPerSource = options.limitPerSource ?? ingestConfig.limitPerSource;
  const summary = {
    fetched: 0,
    inserted: 0,
    analyzed: 0,
    signals: 0,
    opportunities: 0,
    runs: [] as Array<{ source: string; fetched: number; inserted: number; status: string; error?: string }>,
  };

  for (const adapter of sourceAdapters) {
    if (!selectedSources.has(adapter.name)) {
      continue;
    }

    const runId = await repository.createFetchRun(adapter.name);
    try {
      const fetched = await adapter.fetch({ limit: limitPerSource, config: ingestConfig });
      const { inserted } = await repository.insertRawPosts(fetched);
      await repository.finishFetchRun(runId, "completed", fetched.length, inserted);
      summary.fetched += fetched.length;
      summary.inserted += inserted;
      summary.runs.push({ source: adapter.name, fetched: fetched.length, inserted, status: "completed" });
    } catch (error) {
      await repository.finishFetchRun(runId, "failed", 0, 0, error instanceof Error ? error.message : String(error));
      summary.runs.push({
        source: adapter.name,
        fetched: 0,
        inserted: 0,
        status: "failed",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const rawPosts = await repository.getNewRawPosts(80);
  const candidates = rawPosts.filter(isLikelyDemandSignal);
  const ignoredIds = rawPosts.filter((post) => !candidates.includes(post)).map((post) => post.id);
  await repository.markRawPosts(ignoredIds, "ignored");

  const extraction = await extractDemandSignals(candidates);
  await repository.insertLlmRun(extraction.llmRun);
  await repository.insertSignals(extraction.signals);
  await repository.markRawPosts(candidates.map((post) => post.id), "processed");

  const allSignals = await repository.getAllSignals(600);
  const allRawPosts = await repository.query("SELECT * FROM raw_posts ORDER BY published_at DESC LIMIT 1000");
  const mappedRawPosts = allRawPosts.map((row) => ({
    id: String(row.id),
    source: String(row.source) as SourceName,
    externalId: String(row.external_id),
    url: String(row.url),
    title: String(row.title),
    authorHash: row.author_hash ? String(row.author_hash) : null,
    contentText: String(row.content_text),
    contentExcerpt: String(row.content_excerpt),
    contentHash: String(row.content_hash),
    score: Number(row.score ?? 0),
    commentCount: Number(row.comment_count ?? 0),
    publishedAt: String(row.published_at),
    fetchedAt: String(row.fetched_at),
    rawJson: String(row.raw_json),
    retentionUntil: String(row.retention_until),
    status: String(row.status) as "new" | "processed" | "ignored",
  }));
  const opportunities = buildOpportunities(allSignals, mappedRawPosts);
  await repository.replaceOpportunities(opportunities);

  summary.analyzed = candidates.length;
  summary.signals = extraction.signals.length;
  summary.opportunities = opportunities.length;

  return summary;
}
