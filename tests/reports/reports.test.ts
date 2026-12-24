import { describe, expect, it } from "vitest";
import {
  buildPassportPayload,
  buildSarifReport,
  computeIntegrityHash,
  hashAccessToken,
} from "@/lib/reports";
import type { ScanDetail } from "@/lib/db";

const sampleDetail: ScanDetail = {
  scan: {
    id: "scan-1",
    sourceType: "paste",
    targetLabel: "SamplePassport",
    contractAddress: null,
    network: "local",
    chainId: null,
    sourceHash: "abc123",
    scannerVersion: "0.1.0",
    rulesVersion: "1.0.0",
    compilerVersion: "^0.8.20",
    status: "completed",
    sourceVerified: null,
    proxyInfo: null,
    overallScore: 72,
    ratingLabel: "Moderate Migration Work",
    cryptoExposure: "classical_only",
    counts: { critical: 0, high: 1, medium: 0, low: 0, info: 0, total: 1 },
    retainSource: true,
    limitationNotes: ["Static AST only"],
    createdAt: "2026-12-24T00:00:00.000Z",
  },
  methodologyNote: "5-category weighted score",
  limitationsNote: "Automated analysis only",
  durationMs: 12,
  files: [],
  categories: [
    {
      category: "pq_qms_integration",
      label: "Post-Quantum & QMS Integration",
      weight: 15,
      score: 70,
      maxScore: 100,
      dataStatus: "assessed",
      deductions: [],
      rationale: "ok",
    },
  ],
  findings: [
    {
      id: "f1",
      scanId: "scan-1",
      ruleId: "QS-QMS-001",
      fingerprint: "fp-1",
      classification: "confirmed_pattern",
      severity: "high",
      confidence: "high",
      category: "pq_qms_integration",
      title: "block.prevrandao returns 0 on QMS Testnet",
      filePath: "Sample.sol",
      lineStart: 5,
      lineEnd: 5,
      evidence: "return block.prevrandao;",
      explanation: "Returns 0",
      impact: "Predictable",
      remediation: "Use commit-reveal",
      references: [],
      latestReview: null,
    },
  ],
};

describe("Phase 3 — Security Passport, Integrity Hash & SARIF", () => {
  it("computes deterministic SHA-256 integrity hash and detects tampering", () => {
    const payload = buildPassportPayload("qs-test1", sampleDetail, "2026-12-24T00:00:00.000Z");
    const h1 = computeIntegrityHash(payload);
    const h2 = computeIntegrityHash(payload);
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);

    const tampered = { ...payload, counts: { ...payload.counts, high: 0 } };
    expect(computeIntegrityHash(tampered)).not.toBe(h1);
  });

  it("hashes private access tokens deterministically without storing plaintext", () => {
    const tok = "secret-token-abc";
    const h = hashAccessToken(tok);
    expect(h).not.toBe(tok);
    expect(h).toHaveLength(64);
  });

  it("generates valid SARIF v2.1.0 structure with rule, level, and location", () => {
    const sarif = buildSarifReport(sampleDetail.findings);
    expect(sarif.version).toBe("2.1.0");
    expect(sarif.runs[0].results[0].ruleId).toBe("QS-QMS-001");
    expect(sarif.runs[0].results[0].level).toBe("error");
    expect(sarif.runs[0].results[0].locations[0].physicalLocation.region.startLine).toBe(5);
  });
});
