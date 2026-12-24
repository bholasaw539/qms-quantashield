import { computeFindingFingerprint } from "@/lib/analyzer/fingerprint";
import {
  getEvidenceLines,
  getLineRange,
  walkAst,
  type AstNode,
  type ParsedSolidityFile,
} from "@/lib/analyzer/parser";
import type { RawFinding } from "@/lib/analyzer/types";

const SECP256K1_CONSTANTS = [
  "fffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141", // curve order n
  "7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0", // half-order n/2
];

function makeFinding(
  partial: Omit<RawFinding, "fingerprint">
): RawFinding {
  return {
    ...partial,
    fingerprint: computeFindingFingerprint(partial.ruleId, partial.filePath, partial.evidence),
  };
}

export function runCryptoRules(file: ParsedSolidityFile): RawFinding[] {
  if (!file.ast) return [];
  const findings: RawFinding[] = [];
  const seen = new Set<string>();

  const pushUnique = (finding: RawFinding) => {
    const key = `${finding.ruleId}:${finding.lineStart}`;
    if (!seen.has(key)) {
      seen.add(key);
      findings.push(finding);
    }
  };

  walkAst(file.ast, (node) => {
    // QS-CRYPTO-002: OpenZeppelin / ECDSA import
    if (node.type === "ImportDirective" && typeof node.path === "string") {
      const importPath = node.path;
      const loc = getLineRange(node);
      if (/(^|\/)ECDSA\.sol$/i.test(importPath)) {
        pushUnique(
          makeFinding({
            ruleId: "QS-CRYPTO-002",
            classification: "confirmed_pattern",
            severity: "low",
            confidence: "high",
            category: "cryptographic_dependency",
            title: "ECDSA cryptographic library dependency",
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: loc.end,
            evidence: getEvidenceLines(file.lines, loc.start, loc.end, 1),
            explanation:
              "This contract imports an ECDSA helper library (commonly OpenZeppelin ECDSA). ECDSA is safe and standard on Ethereum and QMS Testnet today, NOT a present-day bug. However, it introduces a future post-quantum migration dependency because elliptic-curve signatures are threatened by Shor's algorithm.",
            impact:
              "Future cryptographic migration will require replacing or wrapping ECDSA verification paths once QMS or target EVM networks support standardized post-quantum signatures.",
            remediation:
              "Keep using audited ECDSA wrappers for present-day safety (preventing malleability and zero-address bugs). For long-lived contracts, isolate signature verification behind a modular verifier interface to ease future migration.",
            references: [
              { label: "OpenZeppelin ECDSA Docs", url: "https://docs.openzeppelin.com/contracts/5.x/api/utils#ECDSA" },
              { label: "NIST FIPS 204 (ML-DSA)", url: "https://csrc.nist.gov/pubs/fips/204/final" },
            ],
          })
        );
      }

      // QS-CRYPTO-006: EIP-712 / ERC20Permit import
      if (/(EIP712|ERC20Permit|IERC20Permit)\.sol$/i.test(importPath)) {
        pushUnique(
          makeFinding({
            ruleId: "QS-CRYPTO-006",
            classification: "confirmed_pattern",
            severity: "low",
            confidence: "high",
            category: "cryptographic_dependency",
            title: "EIP-712 / EIP-2612 typed-data signature dependency",
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: loc.end,
            evidence: getEvidenceLines(file.lines, loc.start, loc.end, 1),
            explanation:
              "Typed-data signing (EIP-712 / EIP-2612 permit) provides strong present-day domain separation against cross-chain and cross-contract replay attacks, while currently relying on ECDSA/secp256k1 signatures.",
            impact:
              "Good classical security hygiene today, but off-chain permit signatures and wallets will need post-quantum signature support in future network upgrades.",
            remediation:
              "Preserve EIP-712 domain separation (name, version, chainId, verifyingContract). Document permit flows in your post-quantum migration plan and avoid hardcoding 65-byte signatures.",
            references: [
              { label: "OpenZeppelin EIP-712 Docs", url: "https://docs.openzeppelin.com/contracts/5.x/api/utils#EIP712" },
              { label: "QMS EVM Compatibility", url: "https://docs.qms.finance/for-developers/evm-compatibility/" },
            ],
          })
        );
      }

      // QS-CRYPTO-005: EIP-1271 import
      if (/(IERC1271|SignatureChecker)\.sol$/i.test(importPath)) {
        pushUnique(
          makeFinding({
            ruleId: "QS-CRYPTO-005",
            classification: "informational",
            severity: "info",
            confidence: "high",
            category: "cryptographic_dependency",
            title: "EIP-1271 contract-based signature validation detected",
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: loc.end,
            evidence: getEvidenceLines(file.lines, loc.start, loc.end, 1),
            explanation:
              "Supporting EIP-1271 (isValidSignature) is a POSITIVE readiness signal. It lets smart-contract accounts verify arbitrary signature schemes, making future adoption of post-quantum smart accounts significantly easier.",
            impact: "Reduces tight coupling to EOA ECDSA signatures.",
            remediation:
              "Ensure signature parameters are accepted as dynamic `bytes` (not fixed `bytes32 r, bytes32 s, uint8 v`) so larger PQ signatures can be forwarded cleanly.",
            references: [
              { label: "OpenZeppelin SignatureChecker", url: "https://docs.openzeppelin.com/contracts/5.x/api/utils#SignatureChecker" },
            ],
          })
        );
      }
    }

    // QS-CRYPTO-001: Direct ecrecover call
    if (
      node.type === "FunctionCall" &&
      typeof node.expression === "object" &&
      node.expression !== null &&
      (node.expression as AstNode).type === "Identifier" &&
      (node.expression as AstNode).name === "ecrecover"
    ) {
      const loc = getLineRange(node);
      pushUnique(
        makeFinding({
          ruleId: "QS-CRYPTO-001",
          classification: "confirmed_pattern",
          severity: "low",
          confidence: "high",
          category: "cryptographic_dependency",
          title: "Direct EVM ecrecover() precompile usage",
          filePath: file.path,
          lineStart: loc.start,
          lineEnd: loc.end,
          evidence: getEvidenceLines(file.lines, loc.start, loc.end, 2),
          explanation:
            "This contract calls Solidity's built-in `ecrecover`, which invokes Ethereum's secp256k1 precompile (0x01). While standard on EVM chains and QMS Testnet today, it directly binds authentication logic to elliptic-curve cryptography vulnerable to future quantum attacks via Shor's algorithm.",
          impact:
            "Tightly coupled `ecrecover` calls require code changes or contract migration when transitioning to post-quantum signatures. Raw calls also skip safety checks included in audited libraries.",
          remediation:
            "Prefer OpenZeppelin's `ECDSA.recover` for immediate safety (zero-address and malleability checks), and consider accepting dynamic `bytes` signatures via EIP-1271 or a pluggable verifier interface for future PQ readiness.",
          references: [
            { label: "Solidity Cryptographic Functions", url: "https://docs.soliditylang.org/en/latest/units-and-global-variables.html#mathematical-and-cryptographic-functions" },
            { label: "NIST FIPS 204 (ML-DSA)", url: "https://csrc.nist.gov/pubs/fips/204/final" },
          ],
        })
      );
    }

    // QS-CRYPTO-002 (call form): ECDSA.recover(...) or ECDSA.tryRecover(...)
    if (
      node.type === "FunctionCall" &&
      typeof node.expression === "object" &&
      node.expression !== null &&
      (node.expression as AstNode).type === "MemberAccess" &&
      ((node.expression as AstNode).memberName === "recover" || (node.expression as AstNode).memberName === "tryRecover")
    ) {
      const expr = (node.expression as AstNode).expression as AstNode | undefined;
      if (expr?.type === "Identifier" && expr.name === "ECDSA") {
        const loc = getLineRange(node);
        pushUnique(
          makeFinding({
            ruleId: "QS-CRYPTO-002",
            classification: "confirmed_pattern",
            severity: "low",
            confidence: "high",
            category: "cryptographic_dependency",
            title: "ECDSA.recover() signature verification call",
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: loc.end,
            evidence: getEvidenceLines(file.lines, loc.start, loc.end, 2),
            explanation:
              "Active call to `ECDSA.recover`/`tryRecover`. Using an audited ECDSA wrapper is good practice today, NOT a present-day defect, but represents a classical secp256k1 dependency to track for post-quantum migration.",
            impact: "Future transition away from secp256k1 will require updating this verification path.",
            remediation:
              "Track this verification entry point in your PQ migration checklist and consider pairing with EIP-1271 or a swappable verifier interface.",
            references: [
              { label: "OpenZeppelin ECDSA Docs", url: "https://docs.openzeppelin.com/contracts/5.x/api/utils#ECDSA" },
            ],
          })
        );
      }
    }

    // QS-CRYPTO-003: secp256k1 curve constant hex literal
    if (node.type === "NumberLiteral" && typeof node.number === "string") {
      const normalized = node.number.toLowerCase().replace(/^0x/, "").replace(/^0+/, "");
      if (SECP256K1_CONSTANTS.includes(normalized)) {
        const loc = getLineRange(node);
        pushUnique(
          makeFinding({
            ruleId: "QS-CRYPTO-003",
            classification: "potential_risk",
            severity: "medium",
            confidence: "high",
            category: "cryptographic_dependency",
            title: "Hardcoded secp256k1 curve constant detected",
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: loc.end,
            evidence: getEvidenceLines(file.lines, loc.start, loc.end, 2),
            explanation:
              "A mathematical constant from the `secp256k1` elliptic curve (order `n` or half-order `n/2`) is hardcoded directly in the contract, usually for custom signature malleability checks.",
            impact:
              "Indicates custom elliptic-curve validation logic that strongly couples the contract to secp256k1 and should be reviewed by a cryptography/security specialist during any migration.",
            remediation:
              "Replace custom curve math with an audited library where possible, and document the curve assumption clearly for future post-quantum migration planning.",
            references: [
              { label: "OpenZeppelin ECDSA Implementation", url: "https://docs.openzeppelin.com/contracts/5.x/api/utils#ECDSA" },
            ],
          })
        );
      }
    }

    // QS-CRYPTO-004: Function with raw (uint8 v, bytes32 r, bytes32 s) params
    if (node.type === "FunctionDefinition" && Array.isArray(node.parameters)) {
      const paramNames = new Set(
        node.parameters
          .map((p) => (p as AstNode).name)
          .filter((n): n is string => typeof n === "string")
          .map((n) => n.toLowerCase())
      );
      if (paramNames.has("v") && paramNames.has("r") && paramNames.has("s")) {
        const loc = getLineRange(node);
        pushUnique(
          makeFinding({
            ruleId: "QS-CRYPTO-004",
            classification: "potential_risk",
            severity: "low",
            confidence: "medium",
            category: "cryptographic_dependency",
            title: "Raw (v, r, s) ECDSA signature parameters",
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: loc.end,
            evidence: getEvidenceLines(file.lines, loc.start, loc.end, 2),
            explanation:
              "This function decomposes signatures into fixed ECDSA `(v, r, s)` parameters. Post-quantum signature schemes such as ML-DSA-44 (~2,420 bytes) and SLH-DSA (~7.8–49 KB) do NOT fit into `(v, r, s)`.",
            impact:
              "External ABI interfaces accepting `(v, r, s)` cannot accept post-quantum signatures without introducing breaking ABI changes or new functions.",
            remediation:
              "For new designs, accept opaque `bytes calldata signature` so contracts, wallets, and smart accounts can evolve to larger signature payloads without breaking the interface.",
            references: [
              { label: "NIST FIPS 204 (ML-DSA)", url: "https://csrc.nist.gov/pubs/fips/204/final" },
            ],
          })
        );
      }
    }

    // QS-CRYPTO-005 (function form): isValidSignature
    if (node.type === "FunctionDefinition" && node.name === "isValidSignature") {
      const loc = getLineRange(node);
      pushUnique(
        makeFinding({
          ruleId: "QS-CRYPTO-005",
          classification: "informational",
          severity: "info",
          confidence: "high",
          category: "cryptographic_dependency",
          title: "EIP-1271 isValidSignature handler implemented",
          filePath: file.path,
          lineStart: loc.start,
          lineEnd: loc.end,
          evidence: getEvidenceLines(file.lines, loc.start, loc.end, 2),
          explanation:
            "Implementing `isValidSignature` supports contract-based wallets and is a positive signal for future post-quantum account abstraction compatibility.",
          impact: "Allows callers to delegate validation logic beyond raw EOA ECDSA checks.",
          remediation:
            "Verify the function returns the EIP-1271 magic value `0x1626ba7e` only when validation succeeds and handles dynamic-length signature bytes safely.",
          references: [
            { label: "EIP-1271 Specification", url: "https://eips.ethereum.org/EIPS/eip-1271" },
          ],
        })
      );
    }

    // QS-CRYPTO-007: Hardcoded signature length == 65 (or pubkey == 64/33)
    if (
      node.type === "BinaryOperation" &&
      (node.operator === "==" || node.operator === "!=") &&
      typeof node.left === "object" &&
      node.left !== null &&
      typeof node.right === "object" &&
      node.right !== null
    ) {
      const left = node.left as AstNode;
      const right = node.right as AstNode;
      const isLengthCheck = (n: AstNode) =>
        n.type === "MemberAccess" &&
        n.memberName === "length" &&
        typeof n.expression === "object" &&
        n.expression !== null &&
        typeof (n.expression as AstNode).name === "string" &&
        /(sig|signature|pubkey|publickey|key)/i.test(String((n.expression as AstNode).name));

      const getNumberVal = (n: AstNode): string | null =>
        n.type === "NumberLiteral" && typeof n.number === "string" ? n.number : null;

      const lengthNode = isLengthCheck(left) ? left : isLengthCheck(right) ? right : null;
      const numVal = isLengthCheck(left) ? getNumberVal(right) : isLengthCheck(right) ? getNumberVal(left) : null;
      if (lengthNode && numVal && ["65", "64", "33"].includes(numVal)) {
        const loc = getLineRange(node);
        pushUnique(
          makeFinding({
            ruleId: "QS-CRYPTO-007",
            classification: "heuristic_warning",
            severity: "medium",
            confidence: "medium",
            category: "cryptographic_dependency",
            title: `Hardcoded classical cryptographic byte length (${numVal} bytes)`,
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: loc.end,
            evidence: getEvidenceLines(file.lines, loc.start, loc.end, 2),
            explanation:
              `This check requires a fixed ${numVal}-byte signature or public key length matching classical secp256k1/ECDSA. NIST post-quantum algorithms use much larger payloads (e.g., ML-DSA-44 signatures are ~2,420 bytes; public keys are 1,312 bytes).`,
            impact:
              "Hardcoded byte-length checks will reject valid post-quantum signatures and block algorithm agility during future migrations.",
            remediation:
              "Delegate length validation to the specific verification library or scheme verifier instead of hardcoding 65/64/33-byte checks in core contract logic.",
            references: [
              { label: "NIST FIPS 204 (ML-DSA)", url: "https://csrc.nist.gov/pubs/fips/204/final" },
              { label: "NIST FIPS 205 (SLH-DSA)", url: "https://csrc.nist.gov/pubs/fips/205/final" },
            ],
          })
        );
      }
    }
  });

  return findings;
}
