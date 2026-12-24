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

export function runKeyManagementRules(file: ParsedSolidityFile): RawFinding[] {
  if (!file.ast) return [];
  const findings: RawFinding[] = [];

  const hasAccessControl = file.imports.some((p) => /AccessControl|Ownable2Step/i.test(p));
  const hasSingleOwnable = file.imports.some((p) => /Ownable\.sol$/i.test(p) && !/Ownable2Step/i.test(p));

  if (hasSingleOwnable && !hasAccessControl) {
    const idx = file.lines.findIndex((l) => /Ownable\.sol/.test(l));
    const line = idx >= 0 ? idx + 1 : 1;
    findings.push(
      makeFinding({
        ruleId: "QS-KEY-002",
        classification: "heuristic_warning",
        severity: "low",
        confidence: "low",
        category: "key_management",
        title: "Single-key Ownable pattern without 2-step transfer or RBAC",
        filePath: file.path,
        lineStart: line,
        lineEnd: line,
        evidence: getEvidenceLines(file.lines, line, line, 1),
        explanation:
          "Single-step `Ownable` grants full administrative authority to a single address. During key-rotation or future post-quantum account migrations, accidental typos or single-key compromise carry elevated risk.",
        impact:
          "Loss or compromise of one signing key can jeopardize contract upgrades, verifier swaps, or emergency controls.",
        remediation:
          "Consider `Ownable2Step` (two-step ownership transfer) or `AccessControl` with a multisig/timelock owner so future cryptographic migrations are safer.",
        references: [
          { label: "OpenZeppelin Access Control Docs", url: "https://docs.openzeppelin.com/contracts/5.x/access-control" },
        ],
      })
    );
  }

  walkAst(file.ast, (node) => {
    // QS-KEY-001: constant or immutable signer/owner address
    if (node.type === "StateVariableDeclaration" && Array.isArray(node.variables)) {
      for (const v of node.variables) {
        const variable = v as AstNode;
        const name = String(variable.name ?? "");
        const typeName = variable.typeName as AstNode | undefined;
        const isAddr = typeName?.type === "ElementaryTypeName" && typeName.name === "address";
        const isFixed = Boolean(variable.isDeclaredConst || variable.isImmutable);
        if (isAddr && isFixed && /(signer|owner|admin|verifier|authority|oracle)/i.test(name)) {
          const loc = getLineRange(node);
          findings.push(
            makeFinding({
              ruleId: "QS-KEY-001",
              classification: "potential_risk",
              severity: "medium",
              confidence: "medium",
              category: "key_management",
              title: `Immutable/constant privileged address (${name})`,
              filePath: file.path,
              lineStart: loc.start,
              lineEnd: loc.end,
              evidence: getEvidenceLines(file.lines, loc.start, loc.end, 2),
              explanation:
                `\`${name}\` is declared \`constant\` or \`immutable\`, preventing key rotation after deployment.`,
              impact:
                "If this key is compromised or needs to migrate to a post-quantum smart account in the future, the contract cannot rotate it without redeployment.",
              remediation:
                "Make privileged signer/verifier addresses rotatable via a protected two-step update function (guarded by multisig/timelock governance) unless immutability is strictly required by design.",
              references: [
                { label: "OpenZeppelin Ownable2Step", url: "https://docs.openzeppelin.com/contracts/5.x/api/access#Ownable2Step" },
              ],
            })
          );
        }
      }
    }

    // QS-KEY-003: Custom public key / verifier handling
    if (node.type === "FunctionDefinition" && typeof node.name === "string") {
      if (/(verify(ed25519|mldsa|dilithium|slhdsa|sphincs|sig|signature)|recoverpubkey)/i.test(node.name)) {
        const loc = getLineRange(node);
        findings.push(
          makeFinding({
            ruleId: "QS-KEY-003",
            classification: "confirmed_pattern",
            severity: "low",
            confidence: "medium",
            category: "key_management",
            title: `Custom cryptographic verification function (${node.name})`,
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: loc.end,
            evidence: getEvidenceLines(file.lines, loc.start, loc.end, 2),
            explanation:
              "Custom cryptographic verification or public-key handling requires extra care and specialist review compared to audited standard libraries.",
            impact:
              "Subtle bugs in parsing, length checks, encoding, or edge-case inputs can undermine authentication guarantees.",
            remediation:
              "Document the exact specification, add negative/fuzz test vectors, and obtain an independent cryptography review before production use.",
            references: [
              { label: "NIST Post-Quantum Cryptography", url: "https://csrc.nist.gov/projects/post-quantum-cryptography" },
            ],
          })
        );
      }

      // QS-KEY-004: Missing zero-address check in privileged setter
      if (
        node.body &&
        /^(set|update|change)(signer|owner|admin|verifier)/i.test(node.name) &&
        Array.isArray(node.parameters) &&
        node.parameters.length >= 1
      ) {
        const addrParam = node.parameters.find((p) => {
          const tn = (p as AstNode).typeName as AstNode | undefined;
          return tn?.type === "ElementaryTypeName" && tn.name === "address";
        }) as AstNode | undefined;
        if (addrParam) {
          const loc = getLineRange(node);
          const bodySource = file.lines
            .slice(Math.max(0, loc.start - 1), Math.min(file.lines.length, loc.end))
            .join("\n");
          if (!/!=\s*address\s*\(\s*0\s*\)|==\s*address\s*\(\s*0\s*\)/.test(bodySource)) {
            findings.push(
              makeFinding({
                ruleId: "QS-KEY-004",
                classification: "heuristic_warning",
                severity: "low",
                confidence: "medium",
                category: "key_management",
                title: `Missing zero-address check in ${node.name}()`,
                filePath: file.path,
                lineStart: loc.start,
                lineEnd: loc.end,
                evidence: getEvidenceLines(file.lines, loc.start, Math.min(loc.end, loc.start + 3), 3),
                explanation:
                  `This setter updates a privileged address without an apparent \`!= address(0)\` guard in the function body.`,
                impact:
                  "Accidently setting a signer or verifier to `address(0)` can permanently brick functionality or interact dangerously with unchecked `ecrecover` calls.",
                remediation:
                  "Validate `require(newAddr != address(0), \"Zero address\")` (or revert with a custom error) before updating state.",
                references: [
                  { label: "OpenZeppelin Access Control Docs", url: "https://docs.openzeppelin.com/contracts/5.x/access-control" },
                ],
              })
            );
          }
        }
      }
    }
  });

  return findings;
}
