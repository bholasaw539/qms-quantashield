import {
  PQ_CATEGORY_META,
  type CategoryScore,
  type PqCategory,
  type RawFinding,
  type ReadinessSummary,
} from "@/lib/analyzer/types";

const PENALTY_BY_RULE: Record<string, number> = {
  "QS-CRYPTO-001": 18,
  "QS-CRYPTO-002": 10,
  "QS-CRYPTO-003": 16,
  "QS-CRYPTO-004": 10,
  "QS-CRYPTO-007": 18,
  "QS-SIG-001": 30,
  "QS-SIG-002": 16,
  "QS-SIG-003": 28,
  "QS-SIG-004": 24,
  "QS-SIG-005": 15,
  "QS-SIG-006": 6,
  "QS-KEY-001": 18,
  "QS-KEY-002": 10,
  "QS-KEY-003": 8,
  "QS-KEY-004": 10,
  "QS-UPG-001": 18,
  "QS-UPG-004": 22,
  "QS-QMS-001": 30,
  "QS-QMS-002": 15,
  "QS-QMS-003": 8,
  "QS-PQ-006": 14,
  "QS-SEC-001": 35,
  "QS-SEC-002": 16,
  "QS-SEC-003": 24,
  "QS-SEC-004": 6,
  "QS-SEC-005": 24,
  "QS-SEC-006": 14,
  "QS-SEC-007": 22,
};

const BONUS_BY_RULE: Record<string, number> = {
  "QS-CRYPTO-005": 10, // EIP-1271 positive signal
  "QS-UPG-002": 8, // Proxy/upgradeability path
  "QS-UPG-003": 12, // Pluggable verifier interface
};

export function computeReadinessScore(
  findings: RawFinding[],
  parsedFileCount: number,
  sourceAvailable: boolean
): ReadinessSummary {
  const categoriesOrder: PqCategory[] = [
    "cryptographic_dependency",
    "signature_compatibility",
    "key_management",
    "upgradeability_migration",
    "pq_qms_integration",
  ];

  const methodologyNote =
    "Transparent weighted score across 5 categories (Crypto Deps 25%, Signatures 25%, Key Mgmt 15%, Migration 20%, PQ/QMS 15%). Missing source code is marked N/A rather than guessed.";
  const limitationsNote =
    "A high score reflects fewer detected migration blockers—it does NOT mean a contract is quantum-safe, audited, or certified. Automated AST checks cannot replace manual cryptography review.";

  if (!sourceAvailable || parsedFileCount === 0) {
    return {
      overallScore: null,
      assessedWeight: 0,
      ratingLabel: "Insufficient Data",
      cryptoExposure: "unknown",
      categories: categoriesOrder.map((cat) => ({
        category: cat,
        label: PQ_CATEGORY_META[cat].label,
        weight: PQ_CATEGORY_META[cat].weight,
        score: null,
        maxScore: 100,
        dataStatus: "missing_info",
        deductions: [],
        rationale: "Verified Solidity source code could not be parsed. Bytecode-only inspection is not equivalent to source analysis.",
      })),
      methodologyNote,
      limitationsNote,
    };
  }

  const ruleIds = new Set(findings.map((f) => f.ruleId));
  const hasClassicalCrypto =
    ruleIds.has("QS-CRYPTO-001") ||
    ruleIds.has("QS-CRYPTO-002") ||
    ruleIds.has("QS-CRYPTO-003") ||
    ruleIds.has("QS-CRYPTO-004") ||
    ruleIds.has("QS-CRYPTO-006");
  const hasPqAware =
    ruleIds.has("QS-PQ-002") || ruleIds.has("QS-PQ-003") || ruleIds.has("QS-PQ-004");

  const cryptoExposure: ReadinessSummary["cryptoExposure"] = hasPqAware
    ? "pq_aware"
    : hasClassicalCrypto
      ? "classical_only"
      : "none_detected";

  // Count each rule once per category to avoid exploding deductions in big multi-file projects
  const categories: CategoryScore[] = categoriesOrder.map((cat) => {
    const meta = PQ_CATEGORY_META[cat];
    const catFindings = findings.filter((f) => f.category === cat);
    const seenRulePenalty = new Set<string>();
    const deductions: CategoryScore["deductions"] = [];
    let score = 100;

    for (const f of catFindings) {
      if (seenRulePenalty.has(f.ruleId)) continue;
      seenRulePenalty.add(f.ruleId);

      const penalty = PENALTY_BY_RULE[f.ruleId];
      if (penalty) {
        score -= penalty;
        deductions.push({ ruleId: f.ruleId, points: -penalty, reason: f.title });
      }
      const bonus = BONUS_BY_RULE[f.ruleId];
      if (bonus) {
        score += bonus;
        deductions.push({ ruleId: f.ruleId, points: bonus, reason: `Positive signal: ${f.title}` });
      }
    }

    const clamped = Math.max(0, Math.min(100, score));
    const hasCryptoDepInScope = cat === "signature_compatibility" && !hasClassicalCrypto && !catFindings.length;
    if (hasCryptoDepInScope) {
      return {
        category: cat,
        label: meta.label,
        weight: meta.weight,
        score: null,
        maxScore: 100,
        dataStatus: "missing_info",
        deductions: [],
        rationale: "No on-chain signature verification logic was detected in this source code (N/A).",
      };
    }

    return {
      category: cat,
      label: meta.label,
      weight: meta.weight,
      score: clamped,
      maxScore: 100,
      dataStatus: catFindings.some((f) => f.confidence === "low") ? "partial" : "assessed",
      deductions,
      rationale:
        deductions.length === 0
          ? `No rule findings triggered in ${meta.label}. Note: absence of findings does not guarantee complete security.`
          : `${deductions.length} unique rule signal(s) applied to ${meta.label}.`,
    };
  });

  let weightedSum = 0;
  let assessedWeight = 0;
  for (const c of categories) {
    if (c.score !== null) {
      weightedSum += c.score * c.weight;
      assessedWeight += c.weight;
    }
  }

  const overallScore = assessedWeight > 0 ? Math.round(weightedSum / assessedWeight) : null;
  let ratingLabel = "Insufficient Data";
  if (overallScore !== null) {
    if (cryptoExposure === "none_detected" && overallScore >= 85) {
      ratingLabel = "Low Crypto Exposure";
    } else if (overallScore >= 85) {
      ratingLabel = "Migration-Ready Patterns";
    } else if (overallScore >= 65) {
      ratingLabel = "Moderate Migration Work";
    } else if (overallScore >= 40) {
      ratingLabel = "Elevated Risk Signals";
    } else {
      ratingLabel = "High Attention Needed";
    }
  }

  return {
    overallScore,
    assessedWeight,
    ratingLabel,
    cryptoExposure,
    categories,
    methodologyNote,
    limitationsNote,
  };
}
