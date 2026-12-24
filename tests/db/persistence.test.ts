import { describe, expect, it, vi } from "vitest";

describe("SQLite Persistence, Privacy Retention & Immutable Reviews", () => {
  it("stores scans, honors retainSource=false, preserves original finding on review, and cascades delete", async () => {
    vi.resetModules();
    process.env.QUANTASHIELD_DB_PATH = ":memory:";

    const { analyzeSolidityProject } = await import("@/lib/analyzer");
    const {
      addFindingReview,
      deleteScan,
      getDashboardSummary,
      getScanById,
      saveScan,
    } = await import("@/lib/db");

    const code = `
      pragma solidity ^0.8.20;
      contract TestVault {
        function go(bytes32 h, uint8 v, bytes32 r, bytes32 s) external pure returns (address) {
          return ecrecover(h, v, r, s);
        }
      }
    `;
    const analysis = analyzeSolidityProject([{ path: "TestVault.sol", content: code }]);
    const saved = saveScan({
      sourceType: "paste",
      targetLabel: "TestVault",
      contractAddress: null,
      network: "local",
      chainId: null,
      sourceVerified: null,
      proxyInfo: null,
      retainSource: false,
      filesContent: new Map([["TestVault.sol", code]]),
      analysis,
    });

    const detail = getScanById(saved.id);
    expect(detail).not.toBeNull();
    // Privacy check: source content is NOT stored when retainSource = false
    expect(detail!.files[0].content).toBeNull();
    expect(detail!.findings.length).toBeGreaterThan(0);

    // Review decision does NOT overwrite original finding evidence
    const firstFinding = detail!.findings[0];
    const origEvidence = firstFinding.evidence;
    const rev = addFindingReview(firstFinding.id, "dismissed", "False positive for test");
    expect(rev).not.toBeNull();

    const afterReview = getScanById(saved.id)!;
    const updatedFinding = afterReview.findings.find((f) => f.id === firstFinding.id)!;
    expect(updatedFinding.evidence).toBe(origEvidence);
    expect(updatedFinding.latestReview?.status).toBe("dismissed");

    // Summary reflects real stored counts
    const summary = getDashboardSummary();
    expect(summary.totalScans).toBe(1);

    // Cascade delete removes everything
    expect(deleteScan(saved.id)).toBe(true);
    expect(getScanById(saved.id)).toBeNull();
    expect(getDashboardSummary().totalScans).toBe(0);
  });
});
