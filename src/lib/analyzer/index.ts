import { APP_INFO, SCAN_LIMITS } from "@/lib/config";
import { computeSourceHash } from "@/lib/analyzer/fingerprint";
import { parseSolidityFile } from "@/lib/analyzer/parser";
import { runCryptoRules } from "@/lib/analyzer/rules/crypto";
import { runKeyManagementRules } from "@/lib/analyzer/rules/keymgmt";
import { runPqRules } from "@/lib/analyzer/rules/pq";
import { runQmsRules } from "@/lib/analyzer/rules/qms";
import { runSecurityRules } from "@/lib/analyzer/rules/security";
import { runSignatureRules } from "@/lib/analyzer/rules/signatures";
import { runUpgradeabilityRules } from "@/lib/analyzer/rules/upgradeability";
import { computeReadinessScore } from "@/lib/analyzer/scorer";
import type { AnalysisResult, RawFinding, SourceFileInput } from "@/lib/analyzer/types";

const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3, info: 4 } as const;

export function analyzeSolidityProject(
  files: SourceFileInput[],
  options?: { compilerVersion?: string | null; timeoutMs?: number }
): AnalysisResult {
  const start = Date.now();
  const timeoutMs = options?.timeoutMs ?? SCAN_LIMITS.analysisTimeoutMs;
  const limitationNotes: string[] = [];

  if (files.length === 0) {
    return {
      sourceHash: computeSourceHash([]),
      scannerVersion: APP_INFO.scannerVersion,
      rulesVersion: APP_INFO.rulesVersion,
      compilerVersion: options?.compilerVersion ?? null,
      files: [],
      findings: [],
      readiness: computeReadinessScore([], 0, false),
      durationMs: Date.now() - start,
      limitationNotes: ["No Solidity source files were supplied for analysis."],
    };
  }

  const parsedFiles = files.map((f) => parseSolidityFile(f.path, f.content));
  const okFiles = parsedFiles.filter((f) => f.ast !== null);
  const failedFiles = parsedFiles.filter((f) => f.ast === null);

  for (const ff of failedFiles) {
    limitationNotes.push(
      `Could not parse "${ff.path}" into a Solidity AST: ${ff.parseError ?? "Unknown syntax error"}. Rules requiring AST analysis were skipped for this file.`
    );
  }

  const findings: RawFinding[] = [];
  let timedOut = false;

  for (const pf of okFiles) {
    if (Date.now() - start > timeoutMs) {
      timedOut = true;
      limitationNotes.push(
        `Analysis time budget (${timeoutMs} ms) exceeded; remaining files were skipped safely.`
      );
      break;
    }

    const cryptoFindings = runCryptoRules(pf);
    const sigFindings = runSignatureRules(pf);
    const keyFindings = runKeyManagementRules(pf);
    const pqFindings = runPqRules(pf);
    const qmsFindings = runQmsRules(pf);
    const securityFindings = runSecurityRules(pf);

    const hasClassicalCrypto = cryptoFindings.some((f) =>
      ["QS-CRYPTO-001", "QS-CRYPTO-002", "QS-CRYPTO-003", "QS-CRYPTO-004", "QS-CRYPTO-006"].includes(f.ruleId)
    );
    const upgradeFindings = runUpgradeabilityRules(pf, hasClassicalCrypto);

    findings.push(
      ...cryptoFindings,
      ...sigFindings,
      ...keyFindings,
      ...upgradeFindings,
      ...pqFindings,
      ...qmsFindings,
      ...securityFindings
    );
  }

  if (timedOut) {
    limitationNotes.push("Results may be incomplete because processing hit the safety timeout.");
  }

  // Sort consistently: highest severity first, then ruleId, file, line
  findings.sort((a, b) => {
    const s = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (s !== 0) return s;
    const r = a.ruleId.localeCompare(b.ruleId);
    if (r !== 0) return r;
    const fp = a.filePath.localeCompare(b.filePath);
    if (fp !== 0) return fp;
    return a.lineStart - b.lineStart;
  });

  if (okFiles.length > 0 && failedFiles.length === 0) {
    limitationNotes.push(
      "Static AST analysis reads source syntax deterministically without executing Solidity code or calling external compilers (solc/Slither). Cross-file inherited protections may require manual confirmation."
    );
  }

  return {
    sourceHash: computeSourceHash(files),
    scannerVersion: APP_INFO.scannerVersion,
    rulesVersion: APP_INFO.rulesVersion,
    compilerVersion: options?.compilerVersion ?? okFiles.find((f) => f.pragmaVersion)?.pragmaVersion ?? null,
    files: parsedFiles.map((f) => ({
      path: f.path,
      lineCount: f.lineCount,
      fileHash: f.fileHash,
      parsedOk: f.ast !== null,
      parseError: f.parseError,
      pragmaVersion: f.pragmaVersion,
      imports: f.imports,
      contracts: f.contracts,
    })),
    findings,
    readiness: computeReadinessScore(findings, okFiles.length, okFiles.length > 0),
    durationMs: Date.now() - start,
    limitationNotes,
  };
}
