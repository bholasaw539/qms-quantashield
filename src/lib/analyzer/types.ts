export type Severity = "critical" | "high" | "medium" | "low" | "info";
export type Confidence = "high" | "medium" | "low";
export type Classification =
  | "confirmed_pattern"
  | "potential_risk"
  | "heuristic_warning"
  | "informational";

export type PqCategory =
  | "cryptographic_dependency"
  | "signature_compatibility"
  | "key_management"
  | "upgradeability_migration"
  | "pq_qms_integration";

export type ReviewStatus = "unreviewed" | "confirmed" | "dismissed" | "reviewed" | "reopened";

export type ScanSourceType = "paste" | "upload" | "address";
export type DataStatus = "assessed" | "partial" | "missing_info";

export const PQ_CATEGORY_META: Record<
  PqCategory,
  { label: string; shortLabel: string; weight: number; description: string }
> = {
  cryptographic_dependency: {
    label: "Cryptographic Dependency Risk",
    shortLabel: "Crypto Deps",
    weight: 25,
    description: "Reliance on classical primitives (ECDSA, ecrecover, secp256k1) and rigid signature/key assumptions.",
  },
  signature_compatibility: {
    label: "Signature Compatibility",
    shortLabel: "Signatures",
    weight: 25,
    description: "Current signature safety (zero-address, malleability, replay protection, tx.origin, domain separation).",
  },
  key_management: {
    label: "Key Management",
    shortLabel: "Key Mgmt",
    weight: 15,
    description: "Signer rotation, ownership patterns, custom public-key handling, and zero-address setter guards.",
  },
  upgradeability_migration: {
    label: "Upgradeability and Migration",
    shortLabel: "Migration",
    weight: 20,
    description: "Pluggable verifier interfaces, proxy/upgradeability patterns, and Solidity compiler era.",
  },
  pq_qms_integration: {
    label: "Post-Quantum & QMS Integration",
    shortLabel: "PQ / QMS",
    weight: 15,
    description: "QMS Testnet EVM differences (PREVRANDAO, blobs, chain ID) and awareness of NIST PQC standards.",
  },
};

export interface SourceFileInput {
  path: string;
  content: string;
}

export interface FindingReference {
  label: string;
  url: string;
}

export interface RawFinding {
  ruleId: string;
  fingerprint: string;
  classification: Classification;
  severity: Severity;
  confidence: Confidence;
  category: PqCategory;
  title: string;
  filePath: string;
  lineStart: number;
  lineEnd: number;
  evidence: string;
  explanation: string;
  impact: string;
  remediation: string;
  references: FindingReference[];
}

export interface CategoryScore {
  category: PqCategory;
  label: string;
  weight: number;
  score: number | null; // null when insufficient data / N/A
  maxScore: number;
  dataStatus: DataStatus;
  deductions: { ruleId: string; points: number; reason: string }[];
  rationale: string;
}

export interface ReadinessSummary {
  overallScore: number | null;
  assessedWeight: number;
  ratingLabel: string;
  cryptoExposure: "none_detected" | "classical_only" | "pq_aware" | "unknown";
  categories: CategoryScore[];
  methodologyNote: string;
  limitationsNote: string;
}

export interface FileParseSummary {
  path: string;
  lineCount: number;
  fileHash: string;
  parsedOk: boolean;
  parseError?: string;
  pragmaVersion?: string;
  imports: string[];
  contracts: string[];
}

export interface AnalysisResult {
  sourceHash: string;
  scannerVersion: string;
  rulesVersion: string;
  compilerVersion: string | null;
  files: FileParseSummary[];
  findings: RawFinding[];
  readiness: ReadinessSummary;
  durationMs: number;
  limitationNotes: string[];
}

export interface StoredFinding extends RawFinding {
  id: string;
  scanId: string;
  latestReview: {
    status: ReviewStatus;
    note: string;
    createdAt: string;
  } | null;
}

export interface ScanRecord {
  id: string;
  sourceType: ScanSourceType;
  targetLabel: string;
  contractAddress: string | null;
  network: "local" | "qms-testnet";
  chainId: number | null;
  sourceHash: string;
  scannerVersion: string;
  rulesVersion: string;
  compilerVersion: string | null;
  status: "completed" | "partial" | "failed";
  sourceVerified: boolean | null;
  proxyInfo: {
    isProxy: boolean;
    proxyType: string | null;
    implementations: string[];
  } | null;
  overallScore: number | null;
  ratingLabel: string;
  cryptoExposure: string;
  counts: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    info: number;
    total: number;
  };
  retainSource: boolean;
  limitationNotes: string[];
  createdAt: string;
}
