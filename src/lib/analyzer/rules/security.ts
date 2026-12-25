import { computeFindingFingerprint } from "@/lib/analyzer/fingerprint";
import {
  getEvidenceLines,
  getLineRange,
  walkAst,
  type AstNode,
  type ParsedSolidityFile,
} from "@/lib/analyzer/parser";
import type { RawFinding } from "@/lib/analyzer/types";

function makeFinding(partial: Omit<RawFinding, "fingerprint">): RawFinding {
  return {
    ...partial,
    fingerprint: computeFindingFingerprint(partial.ruleId, partial.filePath, partial.evidence),
  };
}

function getFunctionBodyText(lines: string[], fnNode: AstNode): string {
  const loc = getLineRange(fnNode);
  return lines.slice(Math.max(0, loc.start - 1), Math.min(lines.length, loc.end)).join("\n");
}

function hasAccessModifier(fnNode: AstNode): boolean {
  if (!Array.isArray(fnNode.modifiers)) return false;
  return fnNode.modifiers.some((m) => {
    const name = String((m as AstNode).name ?? "").toLowerCase();
    return /only|auth|role|admin|owner|guard|gov/.test(name);
  });
}

function isPublicOrExternal(fnNode: AstNode): boolean {
  const vis = String(fnNode.visibility ?? "public");
  return vis === "public" || vis === "external";
}

/**
 * General Solidity Security AST Rules (v1.1.0).
 * Clearly separates confirmed static patterns, potential risks, and heuristic warnings.
 * Static analysis never guarantees exploitability or contract safety; runtime testing is still required.
 */
export function runSecurityRules(file: ParsedSolidityFile): RawFinding[] {
  if (!file.ast) return [];
  const findings: RawFinding[] = [];
  const seen = new Set<string>();

  const pushUnique = (f: RawFinding) => {
    const k = `${f.ruleId}:${f.lineStart}`;
    if (!seen.has(k)) {
      seen.add(k);
      findings.push(f);
    }
  };

  walkAst(file.ast, (node) => {
    // QS-SEC-003: Low-level delegatecall risk (outside obvious proxy fallback comments)
    if (
      node.type === "MemberAccess" &&
      node.memberName === "delegatecall"
    ) {
      const loc = getLineRange(node);
      pushUnique(
        makeFinding({
          ruleId: "QS-SEC-003",
          classification: "potential_risk",
          severity: "high",
          confidence: "medium",
          category: "upgradeability_migration",
          title: "Low-level delegatecall() execution risk",
          filePath: file.path,
          lineStart: loc.start,
          lineEnd: loc.end,
          evidence: getEvidenceLines(file.lines, loc.start, loc.end, 2),
          explanation:
            "`delegatecall` runs external contract code inside this contract's own storage and permission context. If the target address is user-controlled or compromised, an attacker can overwrite critical storage (including owner/verifier slots).",
          impact: "Total storage takeover, unauthorized fund drain, or silent cryptographic verifier replacement.",
          remediation:
            "Restrict `delegatecall` targets to strictly validated, trusted implementations governed by multisig + timelock (e.g., audited OpenZeppelin ERC-1967/UUPS proxies). Runtime fuzzing is recommended.",
          references: [
            { label: "Solidity Security Considerations (delegatecall)", url: "https://docs.soliditylang.org/en/latest/security-considerations.html#delegatecall-callcode-and-libraries" },
          ],
        })
      );
    }

    // QS-SEC-005b: selfdestruct / suicide deprecation & takeover hazard
    if (
      node.type === "FunctionCall" &&
      typeof node.expression === "object" &&
      node.expression !== null &&
      (node.expression as AstNode).type === "Identifier" &&
      ((node.expression as AstNode).name === "selfdestruct" || (node.expression as AstNode).name === "suicide")
    ) {
      const loc = getLineRange(node);
      pushUnique(
        makeFinding({
          ruleId: "QS-SEC-005",
          classification: "confirmed_pattern",
          severity: "high",
          confidence: "high",
          category: "key_management",
          title: "Deprecated selfdestruct() call detected",
          filePath: file.path,
          lineStart: loc.start,
          lineEnd: loc.end,
          evidence: getEvidenceLines(file.lines, loc.start, loc.end, 2),
          explanation:
            "`selfdestruct` is deprecated since EIP-6049/Cancun (active under QMS Osaka hard fork) and creates severe risk if insufficiently access-controlled.",
          impact: "Forced ETH/QMS transfer or irreversible destruction/bricking of contract state on older deployments.",
          remediation:
            "Remove `selfdestruct` in favor of explicit pause/withdrawal/deprecation state flags protected by `AccessControl` or `Ownable2Step`.",
          references: [
            { label: "Solidity selfdestruct Deprecation", url: "https://docs.soliditylang.org/en/latest/security-considerations.html" },
          ],
        })
      );
    }

    // QS-SEC-004: Explicit unchecked { ... } arithmetic block
    if (node.type === "UncheckedStatement") {
      const loc = getLineRange(node);
      pushUnique(
        makeFinding({
          ruleId: "QS-SEC-004",
          classification: "heuristic_warning",
          severity: "low",
          confidence: "medium",
          category: "signature_compatibility",
          title: "Unchecked arithmetic block disables overflow/underflow guards",
          filePath: file.path,
          lineStart: loc.start,
          lineEnd: loc.end,
          evidence: getEvidenceLines(file.lines, loc.start, Math.min(loc.end, loc.start + 3), 3),
          explanation:
            "Inside `unchecked { ... }`, Solidity 0.8+ skips automatic overflow and underflow reverts. This is often used safely for gas savings on loop counters, but requires runtime invariant verification.",
          impact: "If user-controlled amounts or nonces wrap around inside `unchecked`, balance or replay checks could be bypassed.",
          remediation:
            "Keep `unchecked` strictly around mathematically bounded operations (such as `++i` inside a `for` loop) and document the invariant.",
          references: [
            { label: "Solidity Arithmetic Checked/Unchecked", url: "https://docs.soliditylang.org/en/latest/control-structures.html#checked-or-unchecked-arithmetic" },
          ],
        })
      );
    }

    // Per-function security heuristics
    if (node.type === "FunctionDefinition" && node.body && !node.isConstructor) {
      const fnName = String(node.name ?? "");
      const loc = getLineRange(node);
      const bodyText = getFunctionBodyText(file.lines, node);

      // QS-SEC-001: Potential reentrancy (external .call{value:...} before state assignment)
      const callValueIdx = bodyText.search(/\.call\s*\{[^}]*value\s*:/);
      if (callValueIdx >= 0 && isPublicOrExternal(node) && !hasAccessModifier(node)) {
        const afterCall = bodyText.slice(callValueIdx);
        const assignsAfter = /\b[a-zA-Z_]\w*(\[[^\]]+\])?\s*(\+|-|\*|\/)?=\s*[^=]/.test(afterCall.slice(12));
        if (assignsAfter) {
          pushUnique(
            makeFinding({
              ruleId: "QS-SEC-001",
              classification: "potential_risk",
              severity: "critical",
              confidence: "medium",
              category: "signature_compatibility",
              title: `Potential reentrancy in ${fnName || "function"}() (Checks-Effects-Interactions)`,
              filePath: file.path,
              lineStart: loc.start,
              lineEnd: Math.min(loc.end, loc.start + 6),
              evidence: getEvidenceLines(file.lines, loc.start, Math.min(loc.end, loc.start + 4), 4),
              explanation:
                "A state assignment appears *after* an external `.call{value: ...}` inside a non-guarded public/external function. A malicious recipient's fallback could re-enter before state updates finish.",
              impact: "Attackers may drain contract balances or bypass per-user accounting limits. Runtime testing is required to confirm exploitability.",
              remediation:
                "Apply Checks-Effects-Interactions (zero/update balances BEFORE external calls) and add OpenZeppelin `ReentrancyGuard` (`nonReentrant`).",
              references: [
                { label: "Solidity Reentrancy Guidance", url: "https://docs.soliditylang.org/en/latest/security-considerations.html#re-entrancy" },
              ],
            })
          );
        }
      }

      // QS-SEC-002: Unchecked low-level .call / .send return value (true AST check: catches single-line & multi-line!)
      walkAst(node.body as AstNode, (stmt) => {
        if (
          stmt.type === "ExpressionStatement" &&
          typeof stmt.expression === "object" &&
          stmt.expression !== null &&
          (stmt.expression as AstNode).type === "FunctionCall"
        ) {
          let callExpr = (stmt.expression as AstNode).expression as AstNode | undefined;
          // Handle .call{value: x}(...) where expression is NameValueExpression
          if (callExpr?.type === "NameValueExpression" && callExpr.expression) {
            callExpr = callExpr.expression as AstNode;
          }
          if (
            callExpr?.type === "MemberAccess" &&
            (callExpr.memberName === "call" || callExpr.memberName === "send")
          ) {
            const sLoc = getLineRange(stmt);
            pushUnique(
              makeFinding({
                ruleId: "QS-SEC-002",
                classification: "potential_risk",
                severity: "medium",
                confidence: "high",
                category: "signature_compatibility",
                title: `Unchecked low-level ${callExpr.memberName}() return value in ${fnName || "function"}()`,
                filePath: file.path,
                lineStart: sLoc.start,
                lineEnd: sLoc.end,
                evidence: getEvidenceLines(file.lines, sLoc.start, sLoc.end, 2),
                explanation:
                  `Low-level \`.${callExpr.memberName}()\` returns a boolean instead of reverting on failure. Ignoring the return value causes execution to continue silently even if the transfer or call failed.`,
                impact: "Silent accounting desync, stuck funds, or skipped security callbacks.",
                remediation:
                  "Capture and check `(bool ok, ) = target.call(...); require(ok, \"Call failed\");` or use OpenZeppelin `Address.sendValue` / `SafeERC20`.",
                references: [
                  { label: "Solidity Error Handling", url: "https://docs.soliditylang.org/en/latest/security-considerations.html#errors" },
                ],
              })
            );
          }
        }
      });

      // QS-SEC-005: Potentially unprotected privileged setter
      if (
        isPublicOrExternal(node) &&
        /^(set|update|change)(owner|admin|signer|verifier|treasury|implementation)/i.test(fnName) &&
        !hasAccessModifier(node) &&
        !/require\s*\([^)]*(msg\.sender|owner|admin|role)/i.test(bodyText) &&
        !/if\s*\([^)]*(msg\.sender|owner|admin|role)/i.test(bodyText)
      ) {
        pushUnique(
          makeFinding({
            ruleId: "QS-SEC-005",
            classification: "heuristic_warning",
            severity: "high",
            confidence: "medium",
            category: "key_management",
            title: `Possibly missing access control on ${fnName}()`,
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: Math.min(loc.end, loc.start + 4),
            evidence: getEvidenceLines(file.lines, loc.start, Math.min(loc.end, loc.start + 3), 3),
            explanation:
              `\`${fnName}\` appears to modify privileged configuration but lacks an obvious access-control modifier (e.g., \`onlyOwner\`, \`onlyRole\`) or \`msg.sender\` check in this function body.`,
            impact: "Any account could potentially hijack ownership, signers, or cryptographic verifier addresses if no parent guard exists.",
            remediation:
              "Protect sensitive configuration setters with `onlyOwner` (`Ownable2Step`) or `onlyRole(...)` (`AccessControl`) guarded by multisig governance.",
            references: [
              { label: "OpenZeppelin Access Control", url: "https://docs.openzeppelin.com/contracts/5.x/access-control" },
            ],
          })
        );
      }

      // QS-SEC-006: DoS pattern — loop containing external transfer/call
      if (
        /\b(for|while)\s*\(/.test(bodyText) &&
        /\.(transfer|send|call)\s*(\{|\()/.test(bodyText)
      ) {
        pushUnique(
          makeFinding({
            ruleId: "QS-SEC-006",
            classification: "heuristic_warning",
            severity: "medium",
            confidence: "low",
            category: "upgradeability_migration",
            title: `Potential DoS: external call/transfer inside loop in ${fnName || "function"}()`,
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: Math.min(loc.end, loc.start + 5),
            evidence: getEvidenceLines(file.lines, loc.start, Math.min(loc.end, loc.start + 3), 3),
            explanation:
              "Looping over recipients to push transfers or calls can fail permanently if one recipient reverts or if the array grows past block gas limits.",
            impact: "Funds or batch operations can become stuck/unexecutable (requires runtime gas testing to confirm bounds).",
            remediation:
              "Prefer a **pull-over-push** withdrawal pattern where each recipient claims their own funds individually.",
            references: [
              { label: "Solidity Withdrawal Pattern", url: "https://docs.soliditylang.org/en/latest/common-patterns.html#withdrawal-from-contracts" },
            ],
          })
        );
      }

      // QS-SEC-007: Spot-price / reserve oracle manipulation heuristic
      if (
        /\.getReserves\s*\(/.test(bodyText) &&
        /(price|rate|oracle|value|collateral|borrow|mint)/i.test(`${fnName} ${bodyText}`)
      ) {
        pushUnique(
          makeFinding({
            ruleId: "QS-SEC-007",
            classification: "heuristic_warning",
            severity: "high",
            confidence: "low",
            category: "signature_compatibility",
            title: `Possible spot-price oracle dependency in ${fnName || "function"}()`,
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: Math.min(loc.end, loc.start + 5),
            evidence: getEvidenceLines(file.lines, loc.start, Math.min(loc.end, loc.start + 3), 3),
            explanation:
              "Reading AMM pool reserves (`getReserves()`) directly inside pricing/collateral logic can be manipulated within a single transaction via flash loans or large swaps.",
            impact: "Potential under-collateralized borrowing, mispriced liquidations, or arbitrage drain. Manual & runtime review required.",
            remediation:
              "Use manipulation-resistant TWAP or decentralized oracle feeds with staleness/deviation checks instead of spot AMM reserves.",
            references: [
              { label: "Solidity Security Considerations", url: "https://docs.soliditylang.org/en/latest/security-considerations.html" },
            ],
          })
        );
      }
    }
  });

  return findings;
}
