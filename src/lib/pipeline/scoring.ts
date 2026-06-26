import { daysAgo, nowIso } from "@/lib/time";
import type { DemandSignal, Opportunity, RawPost } from "@/lib/types";

function normalizeScore(value: number, max = 5) {
  return Math.min(100, Math.max(0, (value / max) * 100));
}

function titleCase(input: string) {
  return input
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 12)
    .join(" ")
    .replace(/^\w/, (char) => char.toUpperCase());
}

function dominantTags(signals: DemandSignal[]) {
  const counts = new Map<string, number>();
  for (const signal of signals) {
    for (const tag of signal.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([tag]) => tag);
}

function clusterKey(signal: DemandSignal) {
  const tags = signal.tags.map((tag) => tag.toLowerCase()).sort();
  return tags[0] ?? signal.audience.toLowerCase().split(/\W+/).slice(0, 2).join("-");
}

export function buildOpportunities(signals: DemandSignal[], rawPosts: RawPost[]) {
  const postById = new Map(rawPosts.map((post) => [post.id, post]));
  const groups = new Map<string, DemandSignal[]>();

  for (const signal of signals) {
    const key = clusterKey(signal);
    const group = groups.get(key) ?? [];
    group.push(signal);
    groups.set(key, group);
  }

  const opportunities: Opportunity[] = [];
  for (const [key, group] of groups) {
    const posts = group.flatMap((signal) => {
      const post = postById.get(signal.rawPostId);
      return post ? [post] : [];
    });
    const avgPain = group.reduce((sum, signal) => sum + signal.painLevel, 0) / group.length;
    const avgUrgency = group.reduce((sum, signal) => sum + signal.urgency, 0) / group.length;
    const avgWtp = group.reduce((sum, signal) => sum + signal.willingnessToPay, 0) / group.length;
    const recentCount = posts.filter((post) => post.publishedAt >= daysAgo(14)).length;
    const frequency = Math.min(100, group.length * 12);
    const velocity = Math.min(100, recentCount * 18 + avgUrgency * 8);
    const painScore = normalizeScore(avgPain);
    const wtpScore = normalizeScore(avgWtp);
    const score = Math.round(painScore * 0.28 + frequency * 0.24 + velocity * 0.18 + wtpScore * 0.22 + 8);
    const tags = dominantTags(group);
    const sourceMix = posts.reduce<Record<string, number>>((mix, post) => {
      mix[post.source] = (mix[post.source] ?? 0) + 1;
      return mix;
    }, {});
    const trend = ["T-4", "T-3", "T-2", "T-1", "Now"].map((label, index) => ({
      date: label,
      count: Math.max(1, Math.round((group.length / 5) * (index + 1))),
    }));
    const lead = [...group].sort((a, b) => b.painLevel + b.willingnessToPay - (a.painLevel + a.willingnessToPay))[0];

    opportunities.push({
      id: crypto.randomUUID(),
      clusterId: null,
      title: titleCase(lead.problem),
      audience: lead.audience,
      problemSummary: lead.problem,
      productAngle: lead.productAngle,
      mvp: `Ship a focused MVP for ${lead.audience.toLowerCase()}: collect the workflow inputs, automate the painful step, and expose a clear evidence trail.`,
      score,
      painScore: Math.round(painScore),
      velocityScore: Math.round(velocity),
      wtpScore: Math.round(wtpScore),
      evidenceCount: group.reduce((sum, signal) => sum + signal.evidence.length, 0),
      sourceMix,
      trend,
      tags: tags.length ? tags : [key],
      createdAt: nowIso(),
      updatedAt: nowIso(),
    });
  }

  return [...opportunities].sort((a, b) => b.score - a.score).slice(0, 50);
}
