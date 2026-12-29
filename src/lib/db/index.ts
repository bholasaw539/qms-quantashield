import type { ReviewStatus, ScanRecord } from "@/lib/analyzer/types";
import type {
  DashboardSummary,
  ReviewResult,
  SaveScanParams,
  ScanDetail,
  StoredDependencyScan,
  StoredMonitor,
  StoredMonitorRun,
  StoredReport,
} from "./types";
import * as pg from "./postgres";

export type {
  DashboardSummary,
  ReviewResult,
  SaveScanParams,
  ScanDetail,
  StoredDependencyScan,
  StoredMonitor,
  StoredMonitorRun,
  StoredReport,
} from "./types";

function usePostgres(): boolean {
  return Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL);
}

async function getSqlite() {
  return import("./sqlite");
}

export function getDbBackendLabel(): string {
  if (usePostgres()) {
    return "postgresql (Neon Serverless)";
  }
  if (process.env.VERCEL && !process.env.QUANTASHIELD_DB_PATH) {
    return "sqlite (ephemeral /tmp on Vercel)";
  }
  return "sqlite (node:sqlite)";
}

export async function checkDbHealth(): Promise<void> {
  if (usePostgres()) {
    await pg.pgCheckHealth();
    return;
  }
  const sq = await getSqlite();
  sq.sqliteCheckHealth();
}

export async function saveScan(params: SaveScanParams): Promise<ScanRecord> {
  if (usePostgres()) return pg.pgSaveScan(params);
  return (await getSqlite()).saveScan(params);
}

export async function listScans(limit = 50): Promise<ScanRecord[]> {
  if (usePostgres()) return pg.pgListScans(limit);
  return (await getSqlite()).listScans(limit);
}

export async function getScanById(scanId: string): Promise<ScanDetail | null> {
  if (usePostgres()) return pg.pgGetScanById(scanId);
  return (await getSqlite()).getScanById(scanId);
}

export async function deleteScan(scanId: string): Promise<boolean> {
  if (usePostgres()) return pg.pgDeleteScan(scanId);
  return (await getSqlite()).deleteScan(scanId);
}

export async function deleteAllScans(): Promise<number> {
  if (usePostgres()) return pg.pgDeleteAllScans();
  return (await getSqlite()).deleteAllScans();
}

export async function addFindingReview(
  findingId: string,
  status: Exclude<ReviewStatus, "unreviewed">,
  note: string
): Promise<ReviewResult | null> {
  if (usePostgres()) return pg.pgAddFindingReview(findingId, status, note);
  return (await getSqlite()).addFindingReview(findingId, status, note);
}

export async function getDashboardSummary(): Promise<DashboardSummary> {
  if (usePostgres()) return pg.pgGetDashboardSummary();
  return (await getSqlite()).getDashboardSummary();
}

export async function saveDependencyScan(params: {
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
}): Promise<StoredDependencyScan> {
  if (usePostgres()) return pg.pgSaveDependencyScan(params);
  return (await getSqlite()).saveDependencyScan(params);
}

export async function listDependencyScans(limit = 20): Promise<StoredDependencyScan[]> {
  if (usePostgres()) return pg.pgListDependencyScans(limit);
  return (await getSqlite()).listDependencyScans(limit);
}

export async function deleteDependencyScan(id: string): Promise<boolean> {
  if (usePostgres()) return pg.pgDeleteDependencyScan(id);
  return (await getSqlite()).deleteDependencyScan(id);
}

export async function createReportRecord(params: {
  scanId: string;
  shareSlug: string;
  visibility: "public" | "private";
  accessTokenHash: string | null;
  integrityHash: string;
  payloadJson: string;
}): Promise<StoredReport> {
  if (usePostgres()) return pg.pgCreateReportRecord(params);
  return (await getSqlite()).createReportRecord(params);
}

export async function listReports(limit = 50): Promise<(StoredReport & { targetLabel: string })[]> {
  if (usePostgres()) return pg.pgListReports(limit);
  return (await getSqlite()).listReports(limit);
}

export async function getReportBySlug(
  slug: string
): Promise<(StoredReport & { accessTokenHash: string | null }) | null> {
  if (usePostgres()) return pg.pgGetReportBySlug(slug);
  return (await getSqlite()).getReportBySlug(slug);
}

export async function deleteReportBySlug(slug: string): Promise<boolean> {
  if (usePostgres()) return pg.pgDeleteReportBySlug(slug);
  return (await getSqlite()).deleteReportBySlug(slug);
}

export async function createMonitor(params: {
  label: string;
  contractAddress: string;
  intervalMinutes: number;
}): Promise<StoredMonitor> {
  if (usePostgres()) return pg.pgCreateMonitor(params);
  return (await getSqlite()).createMonitor(params);
}

export async function listMonitors(): Promise<(StoredMonitor & { recentRuns: StoredMonitorRun[] })[]> {
  if (usePostgres()) return pg.pgListMonitors();
  return (await getSqlite()).listMonitors();
}

export async function getMonitorById(id: string): Promise<StoredMonitor | null> {
  if (usePostgres()) return pg.pgGetMonitorById(id);
  return (await getSqlite()).getMonitorById(id);
}

export async function recordMonitorRun(params: {
  monitorId: string;
  status: string;
  changes: string[];
  bytecodeHash: string | null;
  implementations: string[];
  sourceVerified: boolean | null;
  error: string | null;
}): Promise<StoredMonitorRun> {
  if (usePostgres()) return pg.pgRecordMonitorRun(params);
  return (await getSqlite()).recordMonitorRun(params);
}

export async function deleteMonitor(id: string): Promise<boolean> {
  if (usePostgres()) return pg.pgDeleteMonitor(id);
  return (await getSqlite()).deleteMonitor(id);
}
