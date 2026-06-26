import type { RawPost } from "@/lib/types";

const positivePatterns = [
  /\bhow do (you|i|we)\b/i,
  /\bstruggling with\b/i,
  /\blooking for\b/i,
  /\balternative to\b/i,
  /\btoo expensive\b/i,
  /\bfeature request\b/i,
  /\bany tool\b/i,
  /\bpain\b/i,
  /\bmanual\b/i,
  /\bspreadsheet\b/i,
  /\bworkflow\b/i,
  /\bautomation\b/i,
  /\bpricing\b/i,
  /\bcan't find\b/i,
  /\bwish there was\b/i,
];

const negativePatterns = [
  /\bhiring\b/i,
  /\bshow hn\b/i,
  /\bself[- ]promotion\b/i,
  /\bgiveaway\b/i,
  /\bmeme\b/i,
  /\bcrypto airdrop\b/i,
];

export function isLikelyDemandSignal(post: RawPost) {
  const text = `${post.title}\n${post.contentText}`;
  if (post.contentText.length < 60) {
    return false;
  }

  if (negativePatterns.some((pattern) => pattern.test(text))) {
    return false;
  }

  const patternScore = positivePatterns.reduce((score, pattern) => score + (pattern.test(text) ? 1 : 0), 0);
  const engagementScore = post.score >= 3 || post.commentCount >= 2 ? 1 : 0;
  return patternScore + engagementScore >= 1;
}
