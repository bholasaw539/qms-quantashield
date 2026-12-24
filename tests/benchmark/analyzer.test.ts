import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { analyzeSolidityProject } from "@/lib/analyzer";

function loadFixture(name: string) {
  const fullPath = path.resolve(process.cwd(), "contracts-benchmark", name);
  return { path: name, content: readFileSync(fullPath, "utf8") };
}

describe("Benchmark Lab — Solidity AST Analyzer", () => {
  it("reports zero findings for SafeCounter.sol (no crypto code)", () => {
    const res = analyzeSolidityProject([loadFixture("SafeCounter.sol")]);
    expect(res.files[0].parsedOk).toBe(true);
    expect(res.findings).toHaveLength(0);
    expect(res.readiness.cryptoExposure).toBe("none_detected");
    expect(res.readiness.ratingLabel).toBe("Low Crypto Exposure");
  });

  it("ignores crypto keywords inside comments and strings (false-positive test)", () => {
    const res = analyzeSolidityProject([loadFixture("CommentedFalsePositive.sol")]);
    expect(res.files[0].parsedOk).toBe(true);
    expect(res.findings).toHaveLength(0);
  });

  it("distinguishes standard OZ ECDSA/EIP-712 from high-severity bugs", () => {
    const res = analyzeSolidityProject([loadFixture("StandardPermitToken.sol")]);
    const ruleIds = new Set(res.findings.map((f) => f.ruleId));
    expect(ruleIds.has("QS-CRYPTO-002")).toBe(true);
    expect(ruleIds.has("QS-CRYPTO-006")).toBe(true);
    // Must NOT fire unchecked ecrecover, tx.origin, or missing replay protection
    expect(ruleIds.has("QS-SIG-001")).toBe(false);
    expect(ruleIds.has("QS-SIG-003")).toBe(false);
    expect(ruleIds.has("QS-SIG-004")).toBe(false);
    expect(res.findings.every((f) => f.severity !== "critical" && f.severity !== "high")).toBe(true);
  });

  it("detects ecrecover, unchecked zero-addr, malleability, replay, tx.origin, and missing zero-addr setter", () => {
    const res = analyzeSolidityProject([loadFixture("VulnerableEcrecover.sol")]);
    const ruleIds = new Set(res.findings.map((f) => f.ruleId));
    expect(ruleIds.has("QS-CRYPTO-001")).toBe(true);
    expect(ruleIds.has("QS-CRYPTO-004")).toBe(true);
    expect(ruleIds.has("QS-SIG-001")).toBe(true);
    expect(ruleIds.has("QS-SIG-002")).toBe(true);
    expect(ruleIds.has("QS-SIG-003")).toBe(true);
    expect(ruleIds.has("QS-SIG-004")).toBe(true);
    expect(ruleIds.has("QS-SIG-005")).toBe(true);
    expect(ruleIds.has("QS-KEY-004")).toBe(true);
    expect(res.readiness.overallScore).not.toBeNull();
    expect(res.readiness.overallScore!).toBeLessThan(70);
  });

  it("detects hardcoded secp256k1 half-order constant and 65-byte length check", () => {
    const res = analyzeSolidityProject([loadFixture("HardcodedSigLength.sol")]);
    const ruleIds = new Set(res.findings.map((f) => f.ruleId));
    expect(ruleIds.has("QS-CRYPTO-003")).toBe(true);
    expect(ruleIds.has("QS-CRYPTO-007")).toBe(true);
  });

  it("detects proxy/upgradeable architecture in SimpleProxy.sol", () => {
    const res = analyzeSolidityProject([loadFixture("SimpleProxy.sol")]);
    const ruleIds = new Set(res.findings.map((f) => f.ruleId));
    expect(ruleIds.has("QS-UPG-002")).toBe(true);
  });

  it("detects verified QMS Testnet hazards (PREVRANDAO, blobbasefee, foreign chainId)", () => {
    const res = analyzeSolidityProject([loadFixture("QmsHazards.sol")]);
    const ruleIds = new Set(res.findings.map((f) => f.ruleId));
    expect(ruleIds.has("QS-QMS-001")).toBe(true);
    expect(ruleIds.has("QS-QMS-002")).toBe(true);
    expect(ruleIds.has("QS-QMS-003")).toBe(true);
  });

  it("recognizes EIP-1271 and pluggable verifier as positive readiness signals", () => {
    const res = analyzeSolidityProject([loadFixture("PluggableVerifier.sol")]);
    const ruleIds = new Set(res.findings.map((f) => f.ruleId));
    expect(ruleIds.has("QS-CRYPTO-005")).toBe(true);
    expect(ruleIds.has("QS-UPG-003")).toBe(true);
  });

  it("handles malformed Solidity gracefully without crashing or inventing a score", () => {
    const res = analyzeSolidityProject([loadFixture("Malformed.sol")]);
    expect(res.files[0].parsedOk).toBe(false);
    expect(res.readiness.overallScore).toBeNull();
    expect(res.readiness.ratingLabel).toBe("Insufficient Data");
    expect(res.limitationNotes.length).toBeGreaterThan(0);
  });

  it("produces reproducible identical sourceHash independent of file order", () => {
    const a = loadFixture("SafeCounter.sol");
    const b = loadFixture("QmsHazards.sol");
    const r1 = analyzeSolidityProject([a, b]);
    const r2 = analyzeSolidityProject([b, a]);
    expect(r1.sourceHash).toBe(r2.sourceHash);
  });

  it("detects PQ standard identifiers (ML-DSA, ML-KEM, SLH-DSA, Ed25519) in AST", () => {
    const pqSample = {
      path: "PqRefs.sol",
      content: `
        pragma solidity ^0.8.20;
        contract PqRefs {
          function verifyMLDSA(bytes calldata sig) external pure returns (bool) { return sig.length > 0; }
          function checkMLKEM() external pure returns (uint256) { return 203; }
          function checkSLHDSA() external pure returns (uint256) { return 205; }
          function checkEd25519() external pure returns (uint256) { return 25519; }
        }
      `,
    };
    const res = analyzeSolidityProject([pqSample]);
    const ruleIds = new Set(res.findings.map((f) => f.ruleId));
    expect(ruleIds.has("QS-PQ-001")).toBe(true);
    expect(ruleIds.has("QS-PQ-002")).toBe(true);
    expect(ruleIds.has("QS-PQ-003")).toBe(true);
    expect(ruleIds.has("QS-PQ-004")).toBe(true);
    expect(res.readiness.cryptoExposure).toBe("pq_aware");
  });
});
