import { createHash, randomBytes } from "node:crypto";
import { APP_INFO } from "@/lib/config";
import type { ScanDetail } from "@/lib/db";

export interface PassportPayload {
  schemaVersion: "1.0";
  passportId: string;
  disclaimer: string;
  generatedAt: string;
  scan: {
    id: string;
    targetLabel: string;
    sourceType: string;
    contractAddress: string | null;
    network: string;
    chainId: number | null;
    sourceHash: string;
    scannerVersion: string;
    rulesVersion: string;
    compilerVersion: string | null;
    sourceVerified: boolean | null;
    createdAt: string;
  };
  readiness: {
    overallScore: number | null;
    ratingLabel: string;
    cryptoExposure: string;
    categories: {
      category: string;
      label: string;
      weight: number;
      score: number | null;
      dataStatus: string;
    }[];
  };
  counts: ScanDetail["scan"]["counts"];
  findings: {
    ruleId: string;
    fingerprint: string;
    severity: string;
    classification: string;
    confidence: string;
    title: string;
    filePath: string;
    lineStart: number;
    lineEnd: number;
    evidence: string;
    remediation: string;
    reviewStatus: string;
  }[];
  methodology: string;
  limitations: string[];
}

export function canonicalJson(value: unknown): string {
  const sortValue = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sortValue);
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v as Record<string, unknown>).sort()) {
        out[k] = sortValue((v as Record<string, unknown>)[k]);
      }
      return out;
    }
    return v;
  };
  return JSON.stringify(sortValue(value));
}

export function computeIntegrityHash(payload: PassportPayload): string {
  return createHash("sha256").update(canonicalJson(payload), "utf8").digest("hex");
}

export function hashAccessToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function generateShareSlug(): string {
  return `qs-${randomBytes(6).toString("hex")}`;
}

export function generatePrivateToken(): string {
  return randomBytes(18).toString("base64url");
}

export function buildPassportPayload(passportId: string, detail: ScanDetail, generatedAt?: string): PassportPayload {
  return {
    schemaVersion: "1.0",
    passportId,
    disclaimer: APP_INFO.reportDisclaimer,
    generatedAt: generatedAt ?? new Date().toISOString(),
    scan: {
      id: detail.scan.id,
      targetLabel: detail.scan.targetLabel,
      sourceType: detail.scan.sourceType,
      contractAddress: detail.scan.contractAddress,
      network: detail.scan.network,
      chainId: detail.scan.chainId,
      sourceHash: detail.scan.sourceHash,
      scannerVersion: detail.scan.scannerVersion,
      rulesVersion: detail.scan.rulesVersion,
      compilerVersion: detail.scan.compilerVersion,
      sourceVerified: detail.scan.sourceVerified,
      createdAt: detail.scan.createdAt,
    },
    readiness: {
      overallScore: detail.scan.overallScore,
      ratingLabel: detail.scan.ratingLabel,
      cryptoExposure: detail.scan.cryptoExposure,
      categories: detail.categories.map((c) => ({
        category: c.category,
        label: c.label,
        weight: c.weight,
        score: c.score,
        dataStatus: c.dataStatus,
      })),
    },
    counts: detail.scan.counts,
    findings: detail.findings.map((f) => ({
      ruleId: f.ruleId,
      fingerprint: f.fingerprint,
      severity: f.severity,
      classification: f.classification,
      confidence: f.confidence,
      title: f.title,
      filePath: f.filePath,
      lineStart: f.lineStart,
      lineEnd: f.lineEnd,
      evidence: f.evidence,
      remediation: f.remediation,
      reviewStatus: f.latestReview?.status ?? "unreviewed",
    })),
    methodology: detail.methodologyNote,
    limitations: [detail.limitationsNote, ...detail.scan.limitationNotes],
  };
}

/**
 * Generates SARIF v2.1.0 output compatible with GitHub Code Scanning & CI tools.
 */
export function buildSarifReport(
  findings: {
    ruleId: string;
    severity: string;
    title: string;
    explanation: string;
    remediation: string;
    filePath: string;
    lineStart: number;
    lineEnd: number;
    fingerprint: string;
  }[],
  scannerVersion: string = APP_INFO.scannerVersion,
  rulesVersion: string = APP_INFO.rulesVersion
) {
  const levelMap: Record<string, "error" | "warning" | "note"> = {
    critical: "error",
    high: "error",
    medium: "warning",
    low: "note",
    info: "note",
  };

  const uniqueRules = new Map<
    string,
    { id: string; shortDescription: { text: string }; help: { text: string } }
  >();
  for (const f of findings) {
    if (!uniqueRules.has(f.ruleId)) {
      uniqueRules.set(f.ruleId, {
        id: f.ruleId,
        shortDescription: { text: f.title },
        help: { text: `${f.explanation}\n\nRecommended action: ${f.remediation}` },
      });
    }
  }

  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: APP_INFO.name,
            version: scannerVersion,
            semanticVersion: scannerVersion,
            informationUri: "https://docs.qms.finance/",
            properties: { rulesVersion, disclaimer: APP_INFO.reportDisclaimer },
            rules: Array.from(uniqueRules.values()),
          },
        },
        results: findings.map((f) => ({
          ruleId: f.ruleId,
          level: levelMap[f.severity] ?? "note",
          message: { text: `${f.title}. ${f.explanation}` },
          partialFingerprints: { primaryLocationLineHash: f.fingerprint },
          locations: [
            {
              physicalLocation: {
                artifactLocation: { uri: f.filePath },
                region: {
                  startLine: Math.max(1, f.lineStart),
                  endLine: Math.max(f.lineStart, f.lineEnd),
                },
              },
            },
          ],
        })),
      },
    ],
  };
}
