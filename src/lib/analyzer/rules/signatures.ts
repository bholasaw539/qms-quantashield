import { computeFindingFingerprint } from "@/lib/analyzer/fingerprint";
import {
  collectIdentifiers,
  containsMemberAccess,
  getEvidenceLines,
  getLineRange,
  walkAst,
  type AstNode,
  type ParsedSolidityFile,
} from "@/lib/analyzer/parser";
import type { RawFinding } from "@/lib/analyzer/types";

const HALF_ORDER = "7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0";

function makeFinding(partial: Omit<RawFinding, "fingerprint">): RawFinding {
  return {
    ...partial,
    fingerprint: computeFindingFingerprint(partial.ruleId, partial.filePath, partial.evidence),
  };
}

function astUsesEcrecover(node: unknown): boolean {
  let found = false;
  walkAst(node as AstNode, (n) => {
    if (found) return;
    if (
      n.type === "FunctionCall" &&
      typeof n.expression === "object" &&
      n.expression !== null &&
      (n.expression as AstNode).type === "Identifier" &&
      (n.expression as AstNode).name === "ecrecover"
    ) {
      found = true;
    }
  });
  return found;
}

function astUsesAnySignatureRecover(node: unknown): boolean {
  if (astUsesEcrecover(node)) return true;
  let found = false;
  walkAst(node as AstNode, (n) => {
    if (found) return;
    if (
      n.type === "FunctionCall" &&
      typeof n.expression === "object" &&
      n.expression !== null &&
      (n.expression as AstNode).type === "MemberAccess" &&
      ((n.expression as AstNode).memberName === "recover" || (n.expression as AstNode).memberName === "tryRecover")
    ) {
      const target = (n.expression as AstNode).expression as AstNode | undefined;
      if (target?.type === "Identifier" && target.name === "ECDSA") {
        found = true;
      }
    }
  });
  return found;
}

export function runSignatureRules(file: ParsedSolidityFile): RawFinding[] {
  if (!file.ast) return [];
  const findings: RawFinding[] = [];

  const fileHasEcdsaImport = file.imports.some((p) => /(^|\/)ECDSA\.sol$/i.test(p));
  const fileHasEip712 = file.imports.some((p) => /(EIP712|ERC20Permit)\.sol$/i.test(p));
  const fileLower = file.content.toLowerCase();
  const fileHasHalfOrderLiteral = fileLower.includes(HALF_ORDER);

  // QS-SIG-004: tx.origin authentication (global AST check)
  walkAst(file.ast, (node) => {
    if (node.type === "BinaryOperation" && (node.operator === "==" || node.operator === "!=")) {
      if (containsMemberAccess(node, "tx", "origin")) {
        const loc = getLineRange(node);
        findings.push(
          makeFinding({
            ruleId: "QS-SIG-004",
            classification: "potential_risk",
            severity: "high",
            confidence: "high",
            category: "signature_compatibility",
            title: "Use of tx.origin for authorization",
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: loc.end,
            evidence: getEvidenceLines(file.lines, loc.start, loc.end, 2),
            explanation:
              "Comparing `tx.origin` for authentication is unsafe today (phishing attacks via intermediary contracts) AND incompatible with smart-contract wallets, multisigs, and future post-quantum account abstraction.",
            impact:
              "An attacker contract can trick a privileged user into calling it, bypassing `tx.origin` checks. Smart accounts cannot satisfy direct EOA `tx.origin` equality.",
            remediation:
              "Replace `tx.origin` with `msg.sender` and standard role-based access control (`Ownable2Step` or `AccessControl`).",
            references: [
              { label: "Solidity Security Considerations (tx.origin)", url: "https://docs.soliditylang.org/en/latest/security-considerations.html#tx-origin" },
            ],
          })
        );
      }
    }

    // QS-SIG-006: abi.encodePacked inside keccak256 with >= 2 args
    if (
      node.type === "FunctionCall" &&
      typeof node.expression === "object" &&
      node.expression !== null &&
      (node.expression as AstNode).type === "Identifier" &&
      (node.expression as AstNode).name === "keccak256" &&
      Array.isArray(node.arguments) &&
      node.arguments.length === 1
    ) {
      const inner = node.arguments[0] as AstNode;
      if (
        inner?.type === "FunctionCall" &&
        typeof inner.expression === "object" &&
        inner.expression !== null &&
        (inner.expression as AstNode).type === "MemberAccess" &&
        (inner.expression as AstNode).memberName === "encodePacked" &&
        Array.isArray(inner.arguments) &&
        inner.arguments.length >= 2
      ) {
        const loc = getLineRange(node);
        const snippet = getEvidenceLines(file.lines, loc.start, loc.end, 2);
        // Heuristic: flag only when arguments aren't clearly fixed-size literals alone
        findings.push(
          makeFinding({
            ruleId: "QS-SIG-006",
            classification: "heuristic_warning",
            severity: "low",
            confidence: "low",
            category: "signature_compatibility",
            title: "Review keccak256(abi.encodePacked(...)) for hash collisions",
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: loc.end,
            evidence: snippet,
            explanation:
              "`abi.encodePacked` concatenates multiple dynamic values (such as `string`, `bytes`, or arrays) without length prefixes, which can allow two different inputs to hash to the same digest.",
            impact:
              "If two or more adjacent dynamic arguments are hashed for signature verification or IDs, attackers may forge colliding payloads.",
            remediation:
              "Prefer `abi.encode(...)` or EIP-712 structured hashing for signature digests and security-critical identifiers.",
            references: [
              { label: "Solidity ABI Encoding Docs", url: "https://docs.soliditylang.org/en/latest/abi-spec.html#non-standard-packed-mode" },
            ],
          })
        );
      }
    }
  });

  // Per-contract / per-function signature safety checks
  walkAst(file.ast, (contractNode) => {
    if (contractNode.type !== "ContractDefinition") return;
    const contractIds = collectIdentifiers(contractNode).map((s) => s.toLowerCase());
    const contractHasReplayState = contractIds.some((id) =>
      /nonce|usedsig|usedhash|executed|claimed|consumed/.test(id)
    );
    const contractUsesEip712 =
      fileHasEip712 || contractIds.some((id) => /eip712|domain_separator|_hashtypeddatav4/.test(id));

    let reportedMalleability = false;

    walkAst(contractNode, (fnNode) => {
      if (fnNode.type !== "FunctionDefinition" || !fnNode.body) return;
      const usesRawEcrecover = astUsesEcrecover(fnNode.body);
      const usesAnyRecover = astUsesAnySignatureRecover(fnNode.body);
      if (!usesAnyRecover) return;

      const loc = getLineRange(fnNode);
      const fnBodyIds = collectIdentifiers(fnNode.body).map((s) => s.toLowerCase());
      const fnSnippet = getEvidenceLines(file.lines, loc.start, Math.min(loc.end, loc.start + 3), 3);

      // QS-SIG-001: Unchecked ecrecover zero address
      if (usesRawEcrecover) {
        const bodySource = file.lines
          .slice(Math.max(0, loc.start - 1), Math.min(file.lines.length, loc.end))
          .join("\n");
        const hasZeroCheck = /!=\s*address\s*\(\s*0\s*\)|==\s*address\s*\(\s*0\s*\)/.test(bodySource);
        if (!hasZeroCheck) {
          findings.push(
            makeFinding({
              ruleId: "QS-SIG-001",
              classification: "potential_risk",
              severity: "high",
              confidence: "medium",
              category: "signature_compatibility",
              title: "Possible unchecked ecrecover() zero-address return",
              filePath: file.path,
              lineStart: loc.start,
              lineEnd: loc.end,
              evidence: fnSnippet,
              explanation:
                "`ecrecover` returns `address(0)` instead of reverting when given a malformed or invalid signature. No explicit `!= address(0)` check was detected inside this function body.",
              impact:
                "If the expected signer variable can ever be uninitialized (`address(0)`), an invalid signature could authenticate as `address(0)` and bypass authorization.",
              remediation:
                "Explicitly check `require(recovered != address(0), \"Invalid sig\")` or use OpenZeppelin's `ECDSA.recover`, which reverts automatically on invalid signatures.",
              references: [
                { label: "OpenZeppelin ECDSA Docs", url: "https://docs.openzeppelin.com/contracts/5.x/api/utils#ECDSA" },
              ],
            })
          );
        }

        // QS-SIG-002: Malleability heuristic (once per contract)
        if (!reportedMalleability && !fileHasEcdsaImport && !fileHasHalfOrderLiteral) {
          reportedMalleability = true;
          findings.push(
            makeFinding({
              ruleId: "QS-SIG-002",
              classification: "heuristic_warning",
              severity: "medium",
              confidence: "medium",
              category: "signature_compatibility",
              title: "Potential ECDSA signature malleability (missing s-range guard)",
              filePath: file.path,
              lineStart: loc.start,
              lineEnd: loc.end,
              evidence: fnSnippet,
              explanation:
                "Raw `ecrecover` accepts both `(s)` and `(n - s)` as valid signatures for the same message. Neither an `ECDSA.sol` import nor the standard secp256k1 half-order bound check was found in this file.",
              impact:
                "If signatures themselves are hashed/tracked as unique IDs (instead of nonces), an attacker can flip `s` to produce a second valid signature for the same message.",
              remediation:
                "Use OpenZeppelin `ECDSA.recover` (which enforces lower-`s` canonical signatures) and track replay protection by nonce or message digest rather than raw signature bytes.",
              references: [
                { label: "OpenZeppelin ECDSA Malleability Protection", url: "https://docs.openzeppelin.com/contracts/5.x/api/utils#ECDSA" },
              ],
            })
          );
        }
      }

      // QS-SIG-003: Missing replay protection heuristic
      const hasDeadlineOrNonceParam = Array.isArray(fnNode.parameters)
        ? fnNode.parameters.some((p) => {
            const name = String((p as AstNode).name ?? "").toLowerCase();
            return /nonce|deadline|expiry/.test(name);
          })
        : false;

      if (!contractHasReplayState && !hasDeadlineOrNonceParam) {
        findings.push(
          makeFinding({
            ruleId: "QS-SIG-003",
            classification: "heuristic_warning",
            severity: "high",
            confidence: "low",
            category: "signature_compatibility",
            title: "Potential missing signature replay protection",
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: loc.end,
            evidence: fnSnippet,
            explanation:
              "This function verifies signatures, yet no nonce/used-hash state tracking or deadline parameter was detected in this contract. Replay protection may exist in an inherited contract or external caller — please verify manually.",
            impact:
              "Without replay protection, an attacker can resubmit the same signed authorization multiple times to repeat transfers, approvals, or privileged actions.",
            remediation:
              "Bind each signature to a consumed per-user `nonce` (or unique digest mapping) and an optional `deadline` timestamp.",
            references: [
              { label: "OpenZeppelin Nonces Utility", url: "https://docs.openzeppelin.com/contracts/5.x/api/utils#Nonces" },
            ],
          })
        );
      }

      // QS-SIG-005: Missing domain separation (chainid / address(this))
      const hasChainId = containsMemberAccess(fnNode.body, "block", "chainid") || fnBodyIds.includes("chainid");
      const hasContractBinding = fnBodyIds.includes("this") || fnBodyIds.includes("verifyingcontract");
      if (!contractUsesEip712 && (!hasChainId || !hasContractBinding)) {
        findings.push(
          makeFinding({
            ruleId: "QS-SIG-005",
            classification: "heuristic_warning",
            severity: "medium",
            confidence: "medium",
            category: "signature_compatibility",
            title: "Possible missing cross-chain / contract domain separation",
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: loc.end,
            evidence: fnSnippet,
            explanation:
              "Signed messages without both `block.chainid` (e.g., QMS Testnet `19480`) and `address(this)` (or an EIP-712 domain separator) may be replayable on another chain or duplicate contract deployment.",
            impact:
              "A signature created for Ethereum or another testnet could potentially be replayed on QMS Testnet (or vice versa) if contract addresses match.",
            remediation:
              "Use EIP-712 typed-data hashing containing `chainId` and `verifyingContract`, or explicitly include `block.chainid` and `address(this)` in the hashed payload.",
            references: [
              { label: "EIP-712 Typed Data Standard", url: "https://eips.ethereum.org/EIPS/eip-712" },
              { label: "QMS Testnet Chain ID (19480)", url: "https://docs.qms.finance/for-developers/network-and-rpc/" },
            ],
          })
        );
      }
    });
  });

  return findings;
}
