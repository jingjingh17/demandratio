import { z } from "zod";
import { getEnv } from "@/lib/env";
import { nowIso } from "@/lib/time";
import type { DemandSignal, RawPost } from "@/lib/types";

const promptVersion = "demand-extraction-v1";

const extractedSignalSchema = z.object({
  problem: z.string().min(1),
  audience: z.string().min(1),
  current_solution: z.string().default("Unknown"),
  pain_level: z.number().int().min(1).max(5),
  urgency: z.number().int().min(1).max(5),
  willingness_to_pay: z.number().int().min(1).max(5),
  product_angle: z.string().min(1),
  evidence: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(1).default(0.7),
});

const responseSchema = z.object({
  signals: z.array(
    z.object({
      raw_post_id: z.string(),
      signal: extractedSignalSchema.nullable(),
    }),
  ),
});

export type ExtractionResult = {
  signals: DemandSignal[];
  llmRun: {
    provider: string;
    model: string;
    promptVersion: string;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
    status: string;
    error?: string | null;
  };
};

function estimateTokens(text: string) {
  return Math.ceil(text.length / 4);
}

function estimateDeepSeekCost(model: string, inputTokens: number, outputTokens: number) {
  const lower = model.toLowerCase();
  const inputRate = lower.includes("pro") ? 0.42 : 0.14;
  const outputRate = lower.includes("pro") ? 1.68 : 0.28;
  return (inputTokens / 1_000_000) * inputRate + (outputTokens / 1_000_000) * outputRate;
}

function heuristicSignal(post: RawPost): DemandSignal | null {
  const text = `${post.title}\n${post.contentText}`.toLowerCase();
  const tags = [
    text.includes("pricing") || text.includes("expensive") ? "pricing" : null,
    text.includes("automation") || text.includes("manual") ? "automation" : null,
    text.includes("github") || text.includes("api") ? "developer-tools" : null,
    text.includes("freelance") || text.includes("client") ? "freelance" : null,
    text.includes("feedback") || text.includes("feature request") ? "feedback" : null,
  ].filter(Boolean) as string[];

  return {
    id: crypto.randomUUID(),
    rawPostId: post.id,
    problem: post.title,
    audience: post.source === "github" ? "Software teams and maintainers" : "People discussing this workflow online",
    currentSolution: "Manual workaround or fragmented existing tools",
    painLevel: Math.min(5, Math.max(2, Math.ceil((post.commentCount + post.score) / 10))),
    urgency: post.commentCount > 10 ? 4 : 3,
    willingnessToPay: text.includes("paid") || text.includes("pricing") || text.includes("expensive") ? 4 : 2,
    productAngle: "Validate a focused workflow tool around this repeated complaint.",
    evidence: [post.contentExcerpt.slice(0, 220)],
    tags: tags.length ? tags : ["workflow"],
    confidence: 0.55,
    model: "heuristic-fallback",
    createdAt: nowIso(),
  };
}

export async function extractDemandSignals(posts: RawPost[]): Promise<ExtractionResult> {
  const env = getEnv();
  const model = env.DEEPSEEK_MODEL_FAST;

  if (posts.length === 0) {
    return {
      signals: [],
      llmRun: {
        provider: "deepseek",
        model,
        promptVersion,
        inputTokens: 0,
        outputTokens: 0,
        estimatedCostUsd: 0,
        status: "skipped",
      },
    };
  }

  if (!env.DEEPSEEK_API_KEY) {
    const signals = posts.flatMap((post) => {
      const signal = heuristicSignal(post);
      return signal ? [signal] : [];
    });

    return {
      signals,
      llmRun: {
        provider: "local",
        model: "heuristic-fallback",
        promptVersion,
        inputTokens: 0,
        outputTokens: 0,
        estimatedCostUsd: 0,
        status: "completed",
      },
    };
  }

  const payload = posts.map((post) => ({
    raw_post_id: post.id,
    source: post.source,
    title: post.title,
    score: post.score,
    comment_count: post.commentCount,
    published_at: post.publishedAt,
    content_excerpt: post.contentText.slice(0, 1800),
  }));

  const system = [
    "You extract product demand signals for indie developers.",
    "Return strict JSON only.",
    "Preserve evidence but avoid copying long user content.",
    "If a post is not a real pain point or product opportunity, set signal to null.",
    "Use 1-5 integers for pain_level, urgency, and willingness_to_pay.",
  ].join(" ");

  const user = `Analyze these raw clues and return JSON with shape {"signals":[{"raw_post_id":"...","signal":{...}|null}]}.\n\n${JSON.stringify(payload)}`;
  const inputTokens = estimateTokens(system + user);

  try {
    const response = await fetch(`${env.DEEPSEEK_BASE_URL.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        temperature: 0.1,
      }),
    });

    if (!response.ok) {
      throw new Error(`DeepSeek request failed: ${response.status} ${await response.text()}`);
    }

    const completion = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const content = completion.choices?.[0]?.message?.content ?? "{}";
    const parsed = responseSchema.parse(JSON.parse(content));
    const outputTokens = completion.usage?.completion_tokens ?? estimateTokens(content);
    const actualInputTokens = completion.usage?.prompt_tokens ?? inputTokens;

    return {
      signals: parsed.signals.flatMap((item) => {
        if (!item.signal) {
          return [];
        }

        return [
          {
            id: crypto.randomUUID(),
            rawPostId: item.raw_post_id,
            problem: item.signal.problem,
            audience: item.signal.audience,
            currentSolution: item.signal.current_solution,
            painLevel: item.signal.pain_level,
            urgency: item.signal.urgency,
            willingnessToPay: item.signal.willingness_to_pay,
            productAngle: item.signal.product_angle,
            evidence: item.signal.evidence.slice(0, 4),
            tags: item.signal.tags.slice(0, 6),
            confidence: item.signal.confidence,
            model,
            createdAt: nowIso(),
          },
        ];
      }),
      llmRun: {
        provider: "deepseek",
        model,
        promptVersion,
        inputTokens: actualInputTokens,
        outputTokens,
        estimatedCostUsd: Number(estimateDeepSeekCost(model, actualInputTokens, outputTokens).toFixed(6)),
        status: "completed",
      },
    };
  } catch (error) {
    const signals = posts.flatMap((post) => {
      const signal = heuristicSignal(post);
      return signal ? [signal] : [];
    });

    return {
      signals,
      llmRun: {
        provider: "deepseek",
        model,
        promptVersion,
        inputTokens,
        outputTokens: 0,
        estimatedCostUsd: 0,
        status: "failed_fallback_used",
        error: error instanceof Error ? error.message : String(error),
      },
    };
  }
}
