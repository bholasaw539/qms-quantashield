import type {
  AnalysisResult,
  CategoryScore,
  ReviewStatus,
  ScanRecord,
  ScanSourceType,
  StoredFinding,
} from "@/lib/analyzer/types";

export interface SaveScanParams {
  sourceType: ScanSourceType;
  targetLabel: string;
  contractAddress: string | null;
  network: "local" | "qms-testnet";
  chainId: number | null;
  sourceVerified: boolean | null;
  proxyInfo: ScanRecord["proxyInfo"];
  retainSource: boolean;
  filesContent: Map<string, string>;
  analysis: AnalysisResult;
  extraNotes?: string[];
  status?: ScanRecord["status"];
}

export interface ScanDetail {
  scan: ScanRecord;
  methodologyNote: string;
  limitationsNote: string;
  durationMs: number;
  files: {
    id: string;
    path: string;
    fileHash: string;
    lineCount: number;
    parsedOk: boolean;
    parseError: string | null;
    pragmaVersion: string | null;
    imports: string[];
    contracts: string[];
    content: string | null;
  }[];
  categories: CategoryScore[];
  findings: StoredFinding[];
}

export interface DashboardSummary {
  totalScans: number;
  statusCounts: { completed: number; partial: number; failed: number };
  severityTotals: { critical: number; high: number; medium: number; low: number; info: number };
  averageReadinessScore: number | null;
  assessedScansCount: number;
  readinessTrend: { label: string; score: number; createdAt: string }[];
  topRecommendations: {
    ruleId: string;
    title: string;
    severity: StoredFinding["severity"];
    occurrences: number;
  }[];
  recentScans: ScanRecord[];
  recentFindings: {
    id: string;
    scanId: string;
    targetLabel: string;
    ruleId: string;
    severity: StoredFinding["severity"];
    title: string;
    filePath: string;
    lineStart: number;
    createdAt: string;
  }[];
}

export interface StoredDependencyScan {
  id: string;
  fileName: string;
  manifestType: string;
  totalPackagesParsed: number;
  cryptoPackagesCount: number;
  confirmedVulnerabilitiesCount: number;
  compatibilityConcernsCount: number;
  osvLookupPerformed: boolean;
  osvLookupNote: string;
  items: unknown[];
  limitations: string[];
  createdAt: string;
}

export interface StoredReport {
  id: string;
  scanId: string;
  shareSlug: string;
  visibility: "public" | "private";
  hasAccessToken: boolean;
  integrityHash: string;
  payloadJson: string;
  createdAt: string;
}

export interface StoredMonitor {
  id: string;
  label: string;
  contractAddress: string;
  intervalMinutes: number;
  lastCheckedAt: string | null;
  lastBytecodeHash: string | null;
  lastImplementations: string[];
  lastVerified: boolean | null;
  lastStatus: string;
  createdAt: string;
}

export interface StoredMonitorRun {
  id: string;
  monitorId: string;
  status: string;
  changes: string[];
  bytecodeHash: string | null;
  implementations: string[];
  sourceVerified: boolean | null;
  error: string | null;
  checkedAt: string;
}

export type ReviewResult = {
  id: string;
  findingId: string;
  status: ReviewStatus;
  note: string;
  createdAt: string;
};
