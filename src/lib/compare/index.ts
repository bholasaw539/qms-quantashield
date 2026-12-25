import type { ScanDetail } from "@/lib/db";
import type { Severity, StoredFinding } from "@/lib/analyzer/types";

export interface ScanDiffResult {
  baseScan: ScanDetail["scan"];
  targetScan: ScanDetail["scan"];
  sameSourceHash: boolean;
  comparable: boolean;
  comparabilityWarnings: string[];
  scoreDelta: number | null;
  categoryDeltas: {
    category: string;
    label: string;
    baseScore: number | null;
    targetScore: number | null;
    delta: number | null;
  }[];
  newFindings: StoredFinding[];
  resolvedFindings: StoredFinding[];
  persistentFindings: StoredFinding[];
  changedSeverity: {
    fingerprint: string;
    ruleId: string;
    title: string;
    baseSeverity: Severity;
    targetSeverity: Severity;
  }[];
  unchangedCount: number;
}

export function compareScans(base: ScanDetail, target: ScanDetail): ScanDiffResult {
  const comparabilityWarnings: string[] = [];
  if (base.scan.scannerVersion !== target.scan.scannerVersion) {
    comparabilityWarnings.push(
      `Scanner version differs (${base.scan.scannerVersion} vs ${target.scan.scannerVersion}). Diffs may reflect engine changes.`
    );
  }
  if (base.scan.rulesVersion !== target.scan.rulesVersion) {
    comparabilityWarnings.push(
      `Detection rules version differs (${base.scan.rulesVersion} vs ${target.scan.rulesVersion}). Diffs may include newly added or adjusted rules.`
    );
  }
  if (base.scan.sourceVerified === false || target.scan.sourceVerified === false) {
    comparabilityWarnings.push(
      "At least one scan lacked verified Solidity source code; comparison results are incomplete."
    );
  }

  const baseMap = new Map<string, StoredFinding>();
  for (const f of base.findings) baseMap.set(f.fingerprint, f);

  const targetMap = new Map<string, StoredFinding>();
  for (const f of target.findings) targetMap.set(f.fingerprint, f);

  const newFindings: StoredFinding[] = [];
  const resolvedFindings: StoredFinding[] = [];
  const persistentFindings: StoredFinding[] = [];
  const changedSeverity: ScanDiffResult["changedSeverity"] = [];
  let unchangedCount = 0;

  for (const [fp, tf] of targetMap.entries()) {
    const bf = baseMap.get(fp);
    if (!bf) {
      newFindings.push(tf);
    } else if (bf.severity !== tf.severity) {
      changedSeverity.push({
        fingerprint: fp,
        ruleId: tf.ruleId,
        title: tf.title,
        baseSeverity: bf.severity,
        targetSeverity: tf.severity,
      });
    } else {
      unchangedCount += 1;
      persistentFindings.push(tf);
    }
  }

  for (const [fp, bf] of baseMap.entries()) {
    if (!targetMap.has(fp)) {
      resolvedFindings.push(bf);
    }
  }

  const baseCatMap = new Map(base.categories.map((c) => [c.category, c]));
  const categoryDeltas = target.categories.map((tc) => {
    const bc = baseCatMap.get(tc.category);
    const baseScore = bc?.score ?? null;
    const targetScore = tc.score;
    return {
      category: tc.category,
      label: tc.label,
      baseScore,
      targetScore,
      delta: baseScore !== null && targetScore !== null ? targetScore - baseScore : null,
    };
  });

  const scoreDelta =
    base.scan.overallScore !== null && target.scan.overallScore !== null
      ? target.scan.overallScore - base.scan.overallScore
      : null;

  return {
    baseScan: base.scan,
    targetScan: target.scan,
    sameSourceHash: base.scan.sourceHash === target.scan.sourceHash,
    comparable: comparabilityWarnings.length === 0,
    comparabilityWarnings,
    scoreDelta,
    categoryDeltas,
    newFindings,
    resolvedFindings,
    persistentFindings,
    changedSeverity,
    unchangedCount,
  };
}
