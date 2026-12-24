import { describe, expect, it } from "vitest";
import { compareScans } from "@/lib/compare";
import type { ScanDetail } from "@/lib/db";

function mockDetail(
  id: string,
  rulesVersion: string,
  overallScore: number,
  findings: { fp: string; ruleId: string; severity: "high" | "medium" | "low" }[]
): ScanDetail {
  return {
    scan: {
      id,
      sourceType: "paste",
      targetLabel: `Scan ${id}`,
      contractAddress: null,
      network: "local",
      chainId: null,
      sourceHash: `hash-${id}`,
      scannerVersion: "0.1.0",
      rulesVersion,
      compilerVersion: null,
      status: "completed",
      sourceVerified: null,
      proxyInfo: null,
      overallScore,
      ratingLabel: "Test",
      cryptoExposure: "classical_only",
      counts: { critical: 0, high: 0, medium: 0, low: 0, info: 0, total: findings.length },
      retainSource: true,
      limitationNotes: [],
      createdAt: new Date().toISOString(),
    },
    methodologyNote: "",
    limitationsNote: "",
    durationMs: 10,
    files: [],
    categories: [
      {
        category: "signature_compatibility",
        label: "Signature Compatibility",
        weight: 25,
        score: overallScore,
        maxScore: 100,
        dataStatus: "assessed",
        deductions: [],
        rationale: "",
      },
    ],
    findings: findings.map((f) => ({
      id: `${id}-${f.fp}`,
      scanId: id,
      ruleId: f.ruleId,
      fingerprint: f.fp,
      classification: "potential_risk",
      severity: f.severity,
      confidence: "high",
      category: "signature_compatibility",
      title: f.ruleId,
      filePath: "A.sol",
      lineStart: 1,
      lineEnd: 1,
      evidence: "x",
      explanation: "",
      impact: "",
      remediation: "",
      references: [],
      latestReview: null,
    })),
  };
}

describe("Reproducible Scan Comparison", () => {
  it("computes new, resolved, changed severity, and score delta accurately", () => {
    const a = mockDetail("a", "1.0.0", 60, [
      { fp: "fp1", ruleId: "QS-SIG-001", severity: "high" },
      { fp: "fp2", ruleId: "QS-SIG-002", severity: "medium" },
    ]);
    const b = mockDetail("b", "1.0.0", 80, [
      { fp: "fp2", ruleId: "QS-SIG-002", severity: "low" },
      { fp: "fp3", ruleId: "QS-CRYPTO-002", severity: "low" },
    ]);
    const diff = compareScans(a, b);
    expect(diff.comparable).toBe(true);
    expect(diff.scoreDelta).toBe(20);
    expect(diff.resolvedFindings.map((f) => f.fingerprint)).toEqual(["fp1"]);
    expect(diff.newFindings.map((f) => f.fingerprint)).toEqual(["fp3"]);
    expect(diff.changedSeverity).toHaveLength(1);
    expect(diff.changedSeverity[0].baseSeverity).toBe("medium");
    expect(diff.changedSeverity[0].targetSeverity).toBe("low");
  });

  it("emits comparability warning when rulesVersion differs", () => {
    const a = mockDetail("a", "1.0.0", 70, []);
    const b = mockDetail("b", "1.1.0", 75, []);
    const diff = compareScans(a, b);
    expect(diff.comparable).toBe(false);
    expect(diff.comparabilityWarnings.length).toBeGreaterThan(0);
  });
});
