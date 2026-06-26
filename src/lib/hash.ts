import { createHash } from "node:crypto";

export function sha256(input: string) {
  return createHash("sha256").update(input).digest("hex");
}

export function anonymize(input: string | null | undefined) {
  if (!input) {
    return null;
  }

  return sha256(input).slice(0, 24);
}

export function makeContentHash(parts: Array<string | number | null | undefined>) {
  return sha256(
    parts
      .map((part) => String(part ?? ""))
      .join("\n")
      .trim()
      .toLowerCase(),
  );
}
