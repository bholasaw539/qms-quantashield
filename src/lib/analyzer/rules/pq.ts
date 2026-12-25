import { computeFindingFingerprint } from "@/lib/analyzer/fingerprint";
import {
  getEvidenceLines,
  getLineRange,
  walkAst,
  type ParsedSolidityFile,
} from "@/lib/analyzer/parser";
import type { RawFinding } from "@/lib/analyzer/types";

function makeFinding(partial: Omit<RawFinding, "fingerprint">): RawFinding {
  return {
    ...partial,
    fingerprint: computeFindingFingerprint(partial.ruleId, partial.filePath, partial.evidence),
  };
}

const PQ_MATCHERS = [
  {
    ruleId: "QS-PQ-001",
    regex: /ed25519/i,
    title: "Ed25519 curve reference detected",
    explanation:
      "Ed25519 is a widely used classical elliptic-curve signature algorithm (also paired with ML-DSA-44 in QMS's hybrid *finality* layer). It is NOT quantum-resistant on its own.",
    impact: "Do not treat standalone Ed25519 as post-quantum safe.",
    remediation:
      "Use Ed25519 only inside well-reviewed hybrid designs or legacy interoperability paths, never as a sole long-term post-quantum guarantee.",
    ref: { label: "QMS How It Works (Hybrid Finality)", url: "https://docs.qms.finance/overview/how-qms-works-at-a-glance/" },
  },
  {
    ruleId: "QS-PQ-002",
    regex: /(ml_?dsa|dilithium|fips_?204)/i,
    title: "ML-DSA (FIPS 204) post-quantum reference detected",
    explanation:
      "References to NIST ML-DSA / CRYSTALS-Dilithium (FIPS 204) were found in executable code/identifiers. Note: QMS Testnet does NOT currently document native EVM precompiles for on-chain ML-DSA verification.",
    impact:
      "On-chain pure-Solidity lattice verification can be extremely gas-expensive and complex; unverified custom implementations carry severe implementation risk.",
    remediation:
      "Verify conformance against final NIST FIPS 204 (Aug 13, 2024), benchmark gas usage carefully, and avoid assuming precompiles exist until officially documented by QMS.",
    ref: { label: "NIST FIPS 204 (ML-DSA Final)", url: "https://csrc.nist.gov/pubs/fips/204/final" },
  },
  {
    ruleId: "QS-PQ-003",
    regex: /(ml_?kem|kyber|fips_?203)/i,
    title: "ML-KEM (FIPS 203) reference detected",
    explanation:
      "ML-KEM (derived from CRYSTALS-Kyber) is a **Key-Encapsulation Mechanism** used for establishing shared encryption keys—it is NOT a digital signature algorithm for transaction authorization.",
    impact:
      "Misusing a KEM concept where a digital signature is needed can create broken protocol designs.",
    remediation:
      "Use ML-KEM for off-chain/confidential key exchange workflows; use ML-DSA (FIPS 204) or SLH-DSA (FIPS 205) for digital signatures.",
    ref: { label: "NIST FIPS 203 (ML-KEM Final)", url: "https://csrc.nist.gov/pubs/fips/203/final" },
  },
  {
    ruleId: "QS-PQ-004",
    regex: /(slh_?dsa|sphincs|fips_?205)/i,
    title: "SLH-DSA (FIPS 205) hash-based signature reference detected",
    explanation:
      "SLH-DSA (derived from SPHINCS+) is a stateless hash-based post-quantum signature standard. It offers conservative hash-based assumptions but produces much larger signatures and slower signing than ML-DSA.",
    impact: "Large calldata sizes (~7.8–49 KB) lead to substantial gas costs on EVM execution layers.",
    remediation:
      "Reserve SLH-DSA for low-frequency, high-assurance anchors (e.g., recovery keys, governance roots) and validate carefully against NIST FIPS 205.",
    ref: { label: "NIST FIPS 205 (SLH-DSA Final)", url: "https://csrc.nist.gov/pubs/fips/205/final" },
  },
] as const;

export function runPqRules(file: ParsedSolidityFile): RawFinding[] {
  if (!file.ast) return [];
  const findings: RawFinding[] = [];
  const seen = new Set<string>();

  // Only inspect AST identifiers, contract names, function names, and import paths — NOT comments!
  walkAst(file.ast, (node) => {
    let text: string | null = null;
    if (node.type === "Identifier" && typeof node.name === "string") text = node.name;
    else if (node.type === "ContractDefinition" && typeof node.name === "string") text = node.name;
    else if (node.type === "FunctionDefinition" && typeof node.name === "string") text = node.name;
    else if (node.type === "ImportDirective" && typeof node.path === "string") text = node.path;
    else if (node.type === "MemberAccess" && typeof node.memberName === "string") text = node.memberName;

    if (!text) {
      // Fall through for FunctionCall hash-primitive checks below
    } else {
      for (const matcher of PQ_MATCHERS) {
        if (matcher.regex.test(text) && !seen.has(matcher.ruleId)) {
          seen.add(matcher.ruleId);
          const loc = getLineRange(node);
          findings.push(
            makeFinding({
              ruleId: matcher.ruleId,
              classification: "informational",
              severity: "info",
              confidence: "high",
              category: "pq_qms_integration",
              title: matcher.title,
              filePath: file.path,
              lineStart: loc.start,
              lineEnd: loc.end,
              evidence: getEvidenceLines(file.lines, loc.start, loc.end, 2),
              explanation: matcher.explanation,
              impact: matcher.impact,
              remediation: matcher.remediation,
              references: [matcher.ref],
            })
          );
        }
      }
    }

    // QS-PQ-005: 256-bit hash primitives (Grover-resistant sizing)
    if (
      node.type === "FunctionCall" &&
      typeof node.expression === "object" &&
      node.expression !== null &&
      (node.expression as { type?: string }).type === "Identifier" &&
      ((node.expression as { name?: string }).name === "keccak256" ||
        (node.expression as { name?: string }).name === "sha256") &&
      !seen.has("QS-PQ-005")
    ) {
      seen.add("QS-PQ-005");
      const hashName = String((node.expression as { name?: string }).name);
      const loc = getLineRange(node);
      findings.push(
        makeFinding({
          ruleId: "QS-PQ-005",
          classification: "informational",
          severity: "info",
          confidence: "high",
          category: "pq_qms_integration",
          title: `Hash primitive detected (${hashName}, 256-bit output)`,
          filePath: file.path,
          lineStart: loc.start,
          lineEnd: loc.end,
          evidence: getEvidenceLines(file.lines, loc.start, loc.end, 1),
          explanation:
            `\`${hashName}\` produces a 256-bit digest. Unlike elliptic-curve signatures (broken by Shor's algorithm), 256-bit hashes retain ~128-bit effective security against Grover's quantum search algorithm.`,
          impact: "Lower post-quantum urgency than signature primitives; still audit hash preimage encoding to avoid collisions.",
          remediation:
            "Keep using standard 256-bit hashes (`keccak256` / `sha256`) with unambiguous `abi.encode` or EIP-712 structured hashing.",
          references: [
            { label: "Solidity Cryptographic Functions", url: "https://docs.soliditylang.org/en/latest/units-and-global-variables.html#mathematical-and-cryptographic-functions" },
            { label: "NIST Post-Quantum Cryptography", url: "https://csrc.nist.gov/projects/post-quantum-cryptography" },
          ],
        })
      );
    }

    // QS-PQ-006: Legacy 160-bit ripemd160 hash primitive
    if (
      node.type === "FunctionCall" &&
      typeof node.expression === "object" &&
      node.expression !== null &&
      (node.expression as { type?: string }).type === "Identifier" &&
      (node.expression as { name?: string }).name === "ripemd160" &&
      !seen.has("QS-PQ-006")
    ) {
      seen.add("QS-PQ-006");
      const loc = getLineRange(node);
      findings.push(
        makeFinding({
          ruleId: "QS-PQ-006",
          classification: "potential_risk",
          severity: "medium",
          confidence: "high",
          category: "cryptographic_dependency",
          title: "Legacy 160-bit ripemd160() hash dependency",
          filePath: file.path,
          lineStart: loc.start,
          lineEnd: loc.end,
          evidence: getEvidenceLines(file.lines, loc.start, loc.end, 1),
          explanation:
            "`ripemd160` outputs only 160 bits (~80-bit classical collision resistance, further reduced under Grover's algorithm). It provides weaker long-term margins than 256-bit hashes.",
          impact: "Lower collision and quantum-search safety margin for long-lived commitments or identifiers.",
          remediation:
            "Prefer `keccak256` or `sha256` (256-bit) for new contracts and migration designs.",
          references: [
            { label: "Solidity Cryptographic Functions", url: "https://docs.soliditylang.org/en/latest/units-and-global-variables.html#mathematical-and-cryptographic-functions" },
          ],
        })
      );
    }
  });

  return findings;
}
