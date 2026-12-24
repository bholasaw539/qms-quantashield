import { computeFindingFingerprint } from "@/lib/analyzer/fingerprint";
import {
  containsMemberAccess,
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

const FOREIGN_CHAIN_IDS = new Set(["1", "5", "11155111", "137", "56", "42161", "10", "8453"]);

export function runQmsRules(file: ParsedSolidityFile): RawFinding[] {
  if (!file.ast) return [];
  const findings: RawFinding[] = [];
  const seen = new Set<string>();

  walkAst(file.ast, (node) => {
    // QS-QMS-001: block.prevrandao or block.difficulty returns 0 on QMS Testnet
    if (
      node.type === "MemberAccess" &&
      (node.memberName === "prevrandao" || node.memberName === "difficulty") &&
      typeof node.expression === "object" &&
      node.expression !== null &&
      (node.expression as AstNode).type === "Identifier" &&
      (node.expression as AstNode).name === "block"
    ) {
      const loc = getLineRange(node);
      const key = `QS-QMS-001:${loc.start}`;
      if (!seen.has(key)) {
        seen.add(key);
        findings.push(
          makeFinding({
            ruleId: "QS-QMS-001",
            classification: "confirmed_pattern",
            severity: "high",
            confidence: "high",
            category: "pq_qms_integration",
            title: `block.${node.memberName} returns 0 on QMS Testnet`,
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: loc.end,
            evidence: getEvidenceLines(file.lines, loc.start, loc.end, 2),
            explanation:
              "Per official QMS EVM Compatibility documentation (verified 2026-12-24), `PREVRANDAO` (`block.prevrandao` and legacy `block.difficulty`) returns **0** on QMS Testnet v1.",
            impact:
              "If used for randomness, lotteries, NFT traits, or game outcomes, the output is completely deterministic and predictable to everyone.",
            remediation:
              "Do NOT use `block.prevrandao` or `block.difficulty` as randomness on QMS. Use a commit-reveal scheme or a verified external randomness oracle.",
            references: [
              { label: "QMS EVM Compatibility (PREVRANDAO)", url: "https://docs.qms.finance/for-developers/evm-compatibility/" },
            ],
          })
        );
      }
    }

    // QS-QMS-002: EIP-4844 blob opcodes (blobbasefee / blobhash)
    const isBlobBaseFee =
      node.type === "MemberAccess" &&
      node.memberName === "blobbasefee" &&
      typeof node.expression === "object" &&
      node.expression !== null &&
      (node.expression as AstNode).type === "Identifier" &&
      (node.expression as AstNode).name === "block";

    const isBlobHashCall =
      node.type === "FunctionCall" &&
      typeof node.expression === "object" &&
      node.expression !== null &&
      (node.expression as AstNode).type === "Identifier" &&
      (node.expression as AstNode).name === "blobhash";

    if (isBlobBaseFee || isBlobHashCall) {
      const loc = getLineRange(node);
      const key = `QS-QMS-002:${loc.start}`;
      if (!seen.has(key)) {
        seen.add(key);
        findings.push(
          makeFinding({
            ruleId: "QS-QMS-002",
            classification: "confirmed_pattern",
            severity: "medium",
            confidence: "high",
            category: "pq_qms_integration",
            title: "EIP-4844 blob opcode assumption unsupported on QMS Testnet",
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: loc.end,
            evidence: getEvidenceLines(file.lines, loc.start, loc.end, 2),
            explanation:
              "Per official QMS EVM Compatibility docs (verified 2026-12-24), QMS Testnet rejects type-3 (blob) transactions (`-32003 transaction type not supported`). `BLOBBASEFEE` always returns `1 wei` and `BLOBHASH` returns `0`.",
            impact:
              "Contracts relying on EIP-4844 blob hashes or dynamic blob fee markets will behave unexpectedly on QMS.",
            remediation:
              "Remove blob dependencies for QMS deployments or guard them behind explicit network configuration.",
            references: [
              { label: "QMS EVM Compatibility (Transaction Types)", url: "https://docs.qms.finance/for-developers/evm-compatibility/" },
            ],
          })
        );
      }
    }

    // QS-QMS-003: Hardcoded foreign chainId comparison
    if (
      node.type === "BinaryOperation" &&
      (node.operator === "==" || node.operator === "!=") &&
      containsMemberAccess(node, "block", "chainid")
    ) {
      const left = node.left as AstNode | undefined;
      const right = node.right as AstNode | undefined;
      const litVal =
        left?.type === "NumberLiteral" && typeof left.number === "string"
          ? left.number
          : right?.type === "NumberLiteral" && typeof right.number === "string"
            ? right.number
            : null;
      if (litVal && FOREIGN_CHAIN_IDS.has(litVal)) {
        const loc = getLineRange(node);
        const key = `QS-QMS-003:${loc.start}`;
        if (!seen.has(key)) {
          seen.add(key);
          findings.push(
            makeFinding({
              ruleId: "QS-QMS-003",
              classification: "heuristic_warning",
              severity: "low",
              confidence: "medium",
              category: "pq_qms_integration",
              title: `Hardcoded non-QMS Chain ID assumption (${litVal})`,
              filePath: file.path,
              lineStart: loc.start,
              lineEnd: loc.end,
              evidence: getEvidenceLines(file.lines, loc.start, loc.end, 2),
              explanation:
                `This contract checks \`block.chainid\` against hardcoded chain ID \`${litVal}\`. QMS Testnet uses Chain ID **19480** (\`0x4c18\`).`,
              impact:
                "Branches gated solely to another network's Chain ID will not trigger as intended on QMS Testnet (or could misroute domain logic).",
              remediation:
                "Confirm whether this branch is intentionally restricted to another chain or configure chain IDs via constructor/deployment settings.",
              references: [
                { label: "QMS Testnet Network & RPC", url: "https://docs.qms.finance/for-developers/network-and-rpc/" },
              ],
            })
          );
        }
      }
    }
  });

  return findings;
}
