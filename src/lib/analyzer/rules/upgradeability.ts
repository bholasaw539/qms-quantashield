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

function isLegacyPragma(pragma: string | undefined): boolean {
  if (!pragma) return false;
  const match = pragma.match(/0\.(\d+)\./);
  if (!match) return false;
  const minor = Number(match[1]);
  // Flag 0.4.x .. 0.7.x (pre-built-in overflow checks)
  return Number.isFinite(minor) && minor < 8 && !pragma.includes(">=0.8") && !pragma.includes("^0.8");
}

export function runUpgradeabilityRules(file: ParsedSolidityFile, hasClassicalCrypto: boolean): RawFinding[] {
  if (!file.ast) return [];
  const findings: RawFinding[] = [];

  const hasProxyImport = file.imports.some((p) =>
    /(UUPSUpgradeable|TransparentUpgradeableProxy|ERC1967Proxy|UpgradeableBeacon|Proxy\.sol)/i.test(p)
  );
  let hasDelegateCall = false;
  let hasPluggableVerifier = false;

  walkAst(file.ast, (node) => {
    // QS-UPG-004: Legacy Solidity pragma < 0.8.0
    if (node.type === "PragmaDirective" && node.name === "solidity" && typeof node.value === "string") {
      if (isLegacyPragma(node.value)) {
        const loc = getLineRange(node);
        findings.push(
          makeFinding({
            ruleId: "QS-UPG-004",
            classification: "potential_risk",
            severity: "medium",
            confidence: "high",
            category: "upgradeability_migration",
            title: `Legacy Solidity compiler pragma (${node.value})`,
            filePath: file.path,
            lineStart: loc.start,
            lineEnd: loc.end,
            evidence: getEvidenceLines(file.lines, loc.start, loc.end, 1),
            explanation:
              "This contract targets a Solidity version earlier than `0.8.0`, which predates built-in arithmetic overflow/underflow checks, custom errors, and modern EVM/tooling compatibility.",
            impact:
              "Higher maintenance cost and potential incompatibility with newer audited cryptographic libraries and QMS Osaka/Prague compilation targets.",
            remediation:
              "When feasible, plan an upgrade to Solidity `0.8.20+` (compiled for `prague`/`osaka`/`cancun` on QMS Testnet) with full regression tests.",
            references: [
              { label: "Solidity 0.8.0 Breaking Changes", url: "https://docs.soliditylang.org/en/latest/080-breaking-changes.html" },
              { label: "QMS EVM Compatibility", url: "https://docs.qms.finance/for-developers/evm-compatibility/" },
            ],
          })
        );
      }
    }

    // Detect delegatecall proxy behavior
    if (node.type === "MemberAccess" && node.memberName === "delegatecall") {
      hasDelegateCall = true;
    }

    // Detect pluggable verifier interface / mutable verifier state variable
    if (node.type === "StateVariableDeclaration" && Array.isArray(node.variables)) {
      for (const v of node.variables) {
        const variable = v as AstNode;
        const name = String(variable.name ?? "");
        const isMutable = !variable.isDeclaredConst && !variable.isImmutable;
        if (isMutable && /verifier/i.test(name)) {
          hasPluggableVerifier = true;
          const loc = getLineRange(node);
          findings.push(
            makeFinding({
              ruleId: "QS-UPG-003",
              classification: "informational",
              severity: "info",
              confidence: "medium",
              category: "upgradeability_migration",
              title: `Pluggable verifier state detected (${name})`,
              filePath: file.path,
              lineStart: loc.start,
              lineEnd: loc.end,
              evidence: getEvidenceLines(file.lines, loc.start, loc.end, 1),
              explanation:
                "Holding a mutable verifier contract reference is a POSITIVE algorithm-agility signal: signature verification can potentially transition to newer schemes (such as NIST ML-DSA once supported) without rewriting core application state.",
              impact:
                "Improves future migration flexibility, provided governance controls over updating the verifier address are strictly protected.",
              remediation:
                "Protect verifier rotation with a timelock/multisig and zero-address validation, and keep input signature payloads as dynamic `bytes`.",
              references: [
                { label: "NIST Post-Quantum Cryptography", url: "https://csrc.nist.gov/projects/post-quantum-cryptography" },
              ],
            })
          );
        }
      }
    }
  });

  if (hasProxyImport || hasDelegateCall) {
    const lineIdx = file.lines.findIndex((l) =>
      /(UUPSUpgradeable|TransparentUpgradeableProxy|ERC1967|delegatecall|Proxy\.sol)/i.test(l)
    );
    const line = lineIdx >= 0 ? lineIdx + 1 : 1;
    findings.push(
      makeFinding({
        ruleId: "QS-UPG-002",
        classification: "informational",
        severity: "info",
        confidence: hasProxyImport ? "high" : "medium",
        category: "upgradeability_migration",
        title: "Proxy / upgradeable architecture detected",
        filePath: file.path,
        lineStart: line,
        lineEnd: line,
        evidence: getEvidenceLines(file.lines, line, line, 2),
        explanation:
          "This contract uses proxy/upgradeability patterns (`delegatecall` or OpenZeppelin upgradeable contracts). Upgradeability helps future post-quantum migrations, *but* adds governance and storage-collision risks that must be audited.",
        impact:
          "Dual-edged: easier future cryptographic upgrades, higher trust requirement in whoever holds upgrade authority.",
        remediation:
          "Use OpenZeppelin storage-layout checks (`ERC-7201` namespaced storage or upgrade plugin), protect upgrade functions with a multisig + timelock, and document your upgrade runbook.",
        references: [
          { label: "OpenZeppelin Upgrades Docs", url: "https://docs.openzeppelin.com/contracts/5.x/api/proxy" },
        ],
      })
    );
  } else if (hasClassicalCrypto && !hasPluggableVerifier) {
    findings.push(
      makeFinding({
        ruleId: "QS-UPG-001",
        classification: "informational",
        severity: "low",
        confidence: "medium",
        category: "upgradeability_migration",
        title: "Non-upgradeable contract with hardwired classical cryptography",
        filePath: file.path,
        lineStart: 1,
        lineEnd: 1,
        evidence: `Contracts: ${file.contracts.join(", ") || file.path} (no proxy or pluggable verifier detected)`,
        explanation:
          "Classical signature verification was detected without an obvious proxy or pluggable verifier pattern. Migrating this contract later will likely require deploying a replacement contract and migrating user state/approvals.",
        impact:
          "Increases operational effort when QMS or Ethereum-compatible ecosystems introduce post-quantum account/signature standards.",
        remediation:
          "Immutability can be a valid security choice! Simply document a state-migration plan (pause/snapshot/claim) or consider a modular verifier interface for future versions.",
        references: [
          { label: "QMS EVM Compatibility (Accounts Roadmap)", url: "https://docs.qms.finance/for-developers/evm-compatibility/" },
        ],
      })
    );
  }

  return findings;
}
