import { describe, expect, it } from "vitest";
import { RULE_CATALOG } from "@/lib/analyzer/catalog";
import { runLiveBenchmarkSuite } from "@/lib/benchmark";

describe("Rule Catalog & Live Benchmark Suite", () => {
  it("has unique rule IDs across the entire catalog", () => {
    const ids = RULE_CATALOG.map((r) => r.ruleId);
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(35);
  });

  it("passes 100% of controlled benchmark fixtures with 0 false positives and 0 false negatives", () => {
    const report = runLiveBenchmarkSuite();
    expect(report.passedCases).toBe(report.totalCases);
    expect(report.falsePositivesCount).toBe(0);
    expect(report.falseNegativesCount).toBe(0);
  });
});
