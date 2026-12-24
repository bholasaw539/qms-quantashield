import { createHash } from "node:crypto";
import type { SourceFileInput } from "@/lib/analyzer/types";

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export function normalizeSnippet(text: string): string {
  return text.trim().replace(/\s+/g, " ").slice(0, 240);
}

/**
 * Deterministic source fingerprint across one or more files.
 * Independent of upload ordering so identical codebases produce identical hashes.
 */
export function computeSourceHash(files: SourceFileInput[]): string {
  const sorted = [...files]
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((f) => `${f.path}\n${sha256Hex(f.content.replace(/\r\n/g, "\n"))}`);
  return sha256Hex(sorted.join("\n---\n"));
}

/**
 * Stable finding fingerprint used for reproducible scan comparison (Phase 2).
 */
export function computeFindingFingerprint(ruleId: string, filePath: string, evidence: string): string {
  return sha256Hex(`${ruleId}::${filePath.toLowerCase()}::${normalizeSnippet(evidence)}`);
}
