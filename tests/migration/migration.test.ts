import { describe, expect, it } from "vitest";
import { buildMigrationPlan } from "@/lib/migration";
import type { StoredFinding } from "@/lib/analyzer/types";

function makeFinding(ruleId: string, dismissed = false): StoredFinding {
  return {
    id: `f-${ruleId}`,
    scanId: "s1",
    ruleId,
    fingerprint: `fp-${ruleId}`,
    classification: "confirmed_pattern",
    severity: "high",
    confidence: "high",
    category: "signature_compatibility",
    title: ruleId,
    filePath: "Test.sol",
    lineStart: 1,
    lineEnd: 1,
    evidence: "code",
    explanation: "exp",
    impact: "imp",
    remediation: "rem",
    references: [],
    latestReview: dismissed
      ? { status: "dismissed", note: "False positive", createdAt: new Date().toISOString() }
      : null,
  };
}

describe("Module D — PQ Migration Assistant", () => {
  it("prioritizes immediate fixes first and flags specialist review items", () => {
    const plan = buildMigrationPlan("s1", "TestContract", [
      makeFinding("QS-CRYPTO-001"),
      makeFinding("QS-CRYPTO-003"),
      makeFinding("QS-QMS-001"),
      makeFinding("QS-SIG-003"),
    ]);
    expect(plan.immediateCount).toBe(1);
    expect(plan.highCount).toBe(1);
    expect(plan.plannedCount).toBe(2);
    expect(plan.specialistReviewCount).toBe(1);
    expect(plan.items[0].ruleId).toBe("QS-QMS-001");
  });

  it("excludes dismissed findings from the generated checklist", () => {
    const plan = buildMigrationPlan("s1", "TestContract", [
      makeFinding("QS-QMS-001", true),
      makeFinding("QS-CRYPTO-002", false),
    ]);
    expect(plan.items.map((i) => i.ruleId)).toEqual(["QS-CRYPTO-002"]);
  });
});
