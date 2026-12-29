import { mkdirSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { DB_PATH } from "@/lib/config";
import type {
  AnalysisResult,
  CategoryScore,
  ReviewStatus,
  ScanRecord,
  ScanSourceType,
  StoredFinding,
} from "@/lib/analyzer/types";

let singletonDb: DatabaseSync | null = null;

function resolveDbFile(): string {
  if (DB_PATH === ":memory:") return ":memory:";
  // On Vercel serverless, /var/task is read-only; use writable /tmp (ephemeral across cold starts).
  if (process.env.VERCEL && !process.env.QUANTASHIELD_DB_PATH) {
    return "/tmp/quantashield.db";
  }
  const resolved = path.isAbsolute(DB_PATH)
    ? DB_PATH
    : path.resolve(/*turbopackIgnore: true*/ process.cwd(), DB_PATH);
  mkdirSync(path.dirname(resolved), { recursive: true });
  return resolved;
}

export function getDb(): DatabaseSync {
  if (singletonDb) return singletonDb;
  const dbFile = resolveDbFile();
  const db = new DatabaseSync(dbFile);
  db.exec("PRAGMA foreign_keys = ON;");
  if (dbFile !== ":memory:" && !dbFile.startsWith("/tmp/")) {
    db.exec("PRAGMA journal_mode = WAL;");
  }
  initSchema(db);
  singletonDb = db;
  return db;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS scans (
      id TEXT PRIMARY KEY,
      source_type TEXT NOT NULL,
      target_label TEXT NOT NULL,
      contract_address TEXT,
      network TEXT NOT NULL,
      chain_id INTEGER,
      source_hash TEXT NOT NULL,
      scanner_version TEXT NOT NULL,
      rules_version TEXT NOT NULL,
      compiler_version TEXT,
      status TEXT NOT NULL,
      source_verified INTEGER,
      proxy_info_json TEXT,
      overall_score REAL,
      rating_label TEXT NOT NULL,
      crypto_exposure TEXT NOT NULL,
      critical_count INTEGER NOT NULL DEFAULT 0,
      high_count INTEGER NOT NULL DEFAULT 0,
      medium_count INTEGER NOT NULL DEFAULT 0,
      low_count INTEGER NOT NULL DEFAULT 0,
      info_count INTEGER NOT NULL DEFAULT 0,
      total_count INTEGER NOT NULL DEFAULT 0,
      retain_source INTEGER NOT NULL DEFAULT 1,
      limitation_notes_json TEXT NOT NULL,
      methodology_note TEXT NOT NULL,
      limitations_note TEXT NOT NULL,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scan_files (
      id TEXT PRIMARY KEY,
      scan_id TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_hash TEXT NOT NULL,
      line_count INTEGER NOT NULL,
      parsed_ok INTEGER NOT NULL,
      parse_error TEXT,
      pragma_version TEXT,
      imports_json TEXT NOT NULL,
      contracts_json TEXT NOT NULL,
      content TEXT,
      FOREIGN KEY (scan_id) REFERENCES scans(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS findings (
      id TEXT PRIMARY KEY,
      scan_id TEXT NOT NULL,
      rule_id TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      classification TEXT NOT NULL,
      severity TEXT NOT NULL,
      confidence TEXT NOT NULL,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      file_path TEXT NOT NULL,
      line_start INTEGER NOT NULL,
      line_end INTEGER NOT NULL,
      evidence TEXT NOT NULL,
      explanation TEXT NOT NULL,
      impact TEXT NOT NULL,
      remediation TEXT NOT NULL,
      references_json TEXT NOT NULL,
      FOREIGN KEY (scan_id) REFERENCES scans(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS finding_reviews (
      id TEXT PRIMARY KEY,
      finding_id TEXT NOT NULL,
      status TEXT NOT NULL,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (finding_id) REFERENCES findings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS category_scores (
      id TEXT PRIMARY KEY,
      scan_id TEXT NOT NULL,
      category TEXT NOT NULL,
      label TEXT NOT NULL,
      weight REAL NOT NULL,
      score REAL,
      max_score REAL NOT NULL,
      data_status TEXT NOT NULL,
      deductions_json TEXT NOT NULL,
      rationale TEXT NOT NULL,
      FOREIGN KEY (scan_id) REFERENCES scans(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_scans_created_at ON scans(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_findings_scan_id ON findings(scan_id);
    CREATE INDEX IF NOT EXISTS idx_reviews_finding_id ON finding_reviews(finding_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS dependency_scans (
      id TEXT PRIMARY KEY,
      file_name TEXT NOT NULL,
      manifest_type TEXT NOT NULL,
      total_packages INTEGER NOT NULL,
      crypto_count INTEGER NOT NULL,
      confirmed_vuln_count INTEGER NOT NULL,
      compat_count INTEGER NOT NULL,
      osv_performed INTEGER NOT NULL,
      osv_note TEXT NOT NULL,
      items_json TEXT NOT NULL,
      limitations_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      scan_id TEXT NOT NULL,
      share_slug TEXT UNIQUE NOT NULL,
      visibility TEXT NOT NULL,
      access_token_hash TEXT,
      integrity_hash TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (scan_id) REFERENCES scans(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS monitors (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      contract_address TEXT NOT NULL,
      interval_minutes INTEGER NOT NULL,
      last_checked_at TEXT,
      last_bytecode_hash TEXT,
      last_implementations_json TEXT,
      last_verified INTEGER,
      last_status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS monitor_runs (
      id TEXT PRIMARY KEY,
      monitor_id TEXT NOT NULL,
      status TEXT NOT NULL,
      changes_json TEXT NOT NULL,
      bytecode_hash TEXT,
      implementations_json TEXT,
      source_verified INTEGER,
      error TEXT,
      checked_at TEXT NOT NULL,
      FOREIGN KEY (monitor_id) REFERENCES monitors(id) ON DELETE CASCADE
    );
  `);
}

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

export function saveScan(params: SaveScanParams): ScanRecord {
  const db = getDb();
  const scanId = randomUUID();
  const createdAt = new Date().toISOString();
  const { analysis } = params;

  const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0, total: analysis.findings.length };
  for (const f of analysis.findings) {
    counts[f.severity] += 1;
  }

  const allNotes = [...(params.extraNotes ?? []), ...analysis.limitationNotes];
  const status: ScanRecord["status"] =
    params.status ??
    (analysis.files.length === 0 || analysis.files.some((f) => !f.parsedOk) ? "partial" : "completed");

  db.exec("BEGIN;");
  try {
    db.prepare(`
      INSERT INTO scans (
        id, source_type, target_label, contract_address, network, chain_id,
        source_hash, scanner_version, rules_version, compiler_version, status,
        source_verified, proxy_info_json, overall_score, rating_label, crypto_exposure,
        critical_count, high_count, medium_count, low_count, info_count, total_count,
        retain_source, limitation_notes_json, methodology_note, limitations_note, duration_ms, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      scanId,
      params.sourceType,
      params.targetLabel,
      params.contractAddress,
      params.network,
      params.chainId,
      analysis.sourceHash,
      analysis.scannerVersion,
      analysis.rulesVersion,
      analysis.compilerVersion,
      status,
      params.sourceVerified === null ? null : params.sourceVerified ? 1 : 0,
      params.proxyInfo ? JSON.stringify(params.proxyInfo) : null,
      analysis.readiness.overallScore,
      analysis.readiness.ratingLabel,
      analysis.readiness.cryptoExposure,
      counts.critical,
      counts.high,
      counts.medium,
      counts.low,
      counts.info,
      counts.total,
      params.retainSource ? 1 : 0,
      JSON.stringify(allNotes),
      analysis.readiness.methodologyNote,
      analysis.readiness.limitationsNote,
      analysis.durationMs,
      createdAt
    );

    const insertFile = db.prepare(`
      INSERT INTO scan_files (
        id, scan_id, file_path, file_hash, line_count, parsed_ok, parse_error,
        pragma_version, imports_json, contracts_json, content
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const f of analysis.files) {
      insertFile.run(
        randomUUID(),
        scanId,
        f.path,
        f.fileHash,
        f.lineCount,
        f.parsedOk ? 1 : 0,
        f.parseError ?? null,
        f.pragmaVersion ?? null,
        JSON.stringify(f.imports),
        JSON.stringify(f.contracts),
        params.retainSource ? (params.filesContent.get(f.path) ?? null) : null
      );
    }

    const insertFinding = db.prepare(`
      INSERT INTO findings (
        id, scan_id, rule_id, fingerprint, classification, severity, confidence, category,
        title, file_path, line_start, line_end, evidence, explanation, impact, remediation, references_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const finding of analysis.findings) {
      insertFinding.run(
        randomUUID(),
        scanId,
        finding.ruleId,
        finding.fingerprint,
        finding.classification,
        finding.severity,
        finding.confidence,
        finding.category,
        finding.title,
        finding.filePath,
        finding.lineStart,
        finding.lineEnd,
        finding.evidence,
        finding.explanation,
        finding.impact,
        finding.remediation,
        JSON.stringify(finding.references)
      );
    }

    const insertScore = db.prepare(`
      INSERT INTO category_scores (
        id, scan_id, category, label, weight, score, max_score, data_status, deductions_json, rationale
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const cs of analysis.readiness.categories) {
      insertScore.run(
        randomUUID(),
        scanId,
        cs.category,
        cs.label,
        cs.weight,
        cs.score,
        cs.maxScore,
        cs.dataStatus,
        JSON.stringify(cs.deductions),
        cs.rationale
      );
    }

    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }

  return {
    id: scanId,
    sourceType: params.sourceType,
    targetLabel: params.targetLabel,
    contractAddress: params.contractAddress,
    network: params.network,
    chainId: params.chainId,
    sourceHash: analysis.sourceHash,
    scannerVersion: analysis.scannerVersion,
    rulesVersion: analysis.rulesVersion,
    compilerVersion: analysis.compilerVersion,
    status,
    sourceVerified: params.sourceVerified,
    proxyInfo: params.proxyInfo,
    overallScore: analysis.readiness.overallScore,
    ratingLabel: analysis.readiness.ratingLabel,
    cryptoExposure: analysis.readiness.cryptoExposure,
    counts,
    retainSource: params.retainSource,
    limitationNotes: allNotes,
    createdAt,
  };
}

function mapScanRow(row: Record<string, unknown>): ScanRecord {
  return {
    id: String(row.id),
    sourceType: row.source_type as ScanSourceType,
    targetLabel: String(row.target_label),
    contractAddress: row.contract_address ? String(row.contract_address) : null,
    network: row.network as ScanRecord["network"],
    chainId: typeof row.chain_id === "number" ? row.chain_id : null,
    sourceHash: String(row.source_hash),
    scannerVersion: String(row.scanner_version),
    rulesVersion: String(row.rules_version),
    compilerVersion: row.compiler_version ? String(row.compiler_version) : null,
    status: row.status as ScanRecord["status"],
    sourceVerified:
      row.source_verified === null || row.source_verified === undefined
        ? null
        : Number(row.source_verified) === 1,
    proxyInfo: row.proxy_info_json ? (JSON.parse(String(row.proxy_info_json)) as ScanRecord["proxyInfo"]) : null,
    overallScore: typeof row.overall_score === "number" ? row.overall_score : null,
    ratingLabel: String(row.rating_label),
    cryptoExposure: String(row.crypto_exposure),
    counts: {
      critical: Number(row.critical_count),
      high: Number(row.high_count),
      medium: Number(row.medium_count),
      low: Number(row.low_count),
      info: Number(row.info_count),
      total: Number(row.total_count),
    },
    retainSource: Number(row.retain_source) === 1,
    limitationNotes: JSON.parse(String(row.limitation_notes_json)) as string[],
    createdAt: String(row.created_at),
  };
}

export function listScans(limit = 50): ScanRecord[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM scans ORDER BY created_at DESC LIMIT ?")
    .all(Math.max(1, Math.min(200, limit))) as Record<string, unknown>[];
  return rows.map(mapScanRow);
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

export function getScanById(scanId: string): ScanDetail | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM scans WHERE id = ?").get(scanId) as Record<string, unknown> | undefined;
  if (!row) return null;

  const fileRows = db
    .prepare("SELECT * FROM scan_files WHERE scan_id = ? ORDER BY file_path ASC")
    .all(scanId) as Record<string, unknown>[];
  const scoreRows = db
    .prepare("SELECT * FROM category_scores WHERE scan_id = ?")
    .all(scanId) as Record<string, unknown>[];
  const findingRows = db
    .prepare("SELECT * FROM findings WHERE scan_id = ?")
    .all(scanId) as Record<string, unknown>[];

  const getLatestReview = db.prepare(
    "SELECT status, note, created_at FROM finding_reviews WHERE finding_id = ? ORDER BY created_at DESC LIMIT 1"
  );

  const findings: StoredFinding[] = findingRows.map((fr) => {
    const rev = getLatestReview.get(String(fr.id)) as Record<string, unknown> | undefined;
    return {
      id: String(fr.id),
      scanId: String(fr.scan_id),
      ruleId: String(fr.rule_id),
      fingerprint: String(fr.fingerprint),
      classification: fr.classification as StoredFinding["classification"],
      severity: fr.severity as StoredFinding["severity"],
      confidence: fr.confidence as StoredFinding["confidence"],
      category: fr.category as StoredFinding["category"],
      title: String(fr.title),
      filePath: String(fr.file_path),
      lineStart: Number(fr.line_start),
      lineEnd: Number(fr.line_end),
      evidence: String(fr.evidence),
      explanation: String(fr.explanation),
      impact: String(fr.impact),
      remediation: String(fr.remediation),
      references: JSON.parse(String(fr.references_json)),
      latestReview: rev
        ? {
            status: rev.status as ReviewStatus,
            note: String(rev.note),
            createdAt: String(rev.created_at),
          }
        : null,
    };
  });

  const severityOrder = { critical: 0, high: 1, medium: 2, low: 3, info: 4 } as const;
  findings.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity] || a.ruleId.localeCompare(b.ruleId));

  return {
    scan: mapScanRow(row),
    methodologyNote: String(row.methodology_note),
    limitationsNote: String(row.limitations_note),
    durationMs: Number(row.duration_ms),
    files: fileRows.map((f) => ({
      id: String(f.id),
      path: String(f.file_path),
      fileHash: String(f.file_hash),
      lineCount: Number(f.line_count),
      parsedOk: Number(f.parsed_ok) === 1,
      parseError: f.parse_error ? String(f.parse_error) : null,
      pragmaVersion: f.pragma_version ? String(f.pragma_version) : null,
      imports: JSON.parse(String(f.imports_json)) as string[],
      contracts: JSON.parse(String(f.contracts_json)) as string[],
      content: f.content ? String(f.content) : null,
    })),
    categories: scoreRows.map((s) => ({
      category: s.category as CategoryScore["category"],
      label: String(s.label),
      weight: Number(s.weight),
      score: typeof s.score === "number" ? s.score : null,
      maxScore: Number(s.max_score),
      dataStatus: s.data_status as CategoryScore["dataStatus"],
      deductions: JSON.parse(String(s.deductions_json)) as CategoryScore["deductions"],
      rationale: String(s.rationale),
    })),
    findings,
  };
}

export function deleteScan(scanId: string): boolean {
  const db = getDb();
  const res = db.prepare("DELETE FROM scans WHERE id = ?").run(scanId);
  return Number(res.changes) > 0;
}

export function deleteAllScans(): number {
  const db = getDb();
  const res = db.prepare("DELETE FROM scans").run();
  return Number(res.changes);
}

export function addFindingReview(
  findingId: string,
  status: Exclude<ReviewStatus, "unreviewed">,
  note: string
): { id: string; findingId: string; status: ReviewStatus; note: string; createdAt: string } | null {
  const db = getDb();
  const exists = db.prepare("SELECT id FROM findings WHERE id = ?").get(findingId);
  if (!exists) return null;
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare(
    "INSERT INTO finding_reviews (id, finding_id, status, note, created_at) VALUES (?, ?, ?, ?, ?)"
  ).run(id, findingId, status, note, createdAt);
  return { id, findingId, status, note, createdAt };
}

export interface DashboardSummary {
  totalScans: number;
  statusCounts: { completed: number; partial: number; failed: number };
  severityTotals: { critical: number; high: number; medium: number; low: number; info: number };
  averageReadinessScore: number | null;
  assessedScansCount: number;
  readinessTrend: { label: string; score: number; createdAt: string }[];
  topRecommendations: { ruleId: string; title: string; severity: StoredFinding["severity"]; occurrences: number }[];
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

export function getDashboardSummary(): DashboardSummary {
  const db = getDb();
  const agg = db.prepare(`
    SELECT
      COUNT(*) AS total_scans,
      COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_count,
      COALESCE(SUM(CASE WHEN status = 'partial' THEN 1 ELSE 0 END), 0) AS partial_count,
      COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failed_count,
      COALESCE(SUM(critical_count), 0) AS critical,
      COALESCE(SUM(high_count), 0) AS high,
      COALESCE(SUM(medium_count), 0) AS medium,
      COALESCE(SUM(low_count), 0) AS low,
      COALESCE(SUM(info_count), 0) AS info,
      AVG(overall_score) AS avg_score,
      COUNT(overall_score) AS assessed_count
    FROM scans
  `).get() as Record<string, unknown>;

  const trendRows = db.prepare(`
    SELECT target_label, overall_score, created_at
    FROM scans
    WHERE overall_score IS NOT NULL
    ORDER BY created_at ASC
    LIMIT 20
  `).all() as Record<string, unknown>[];

  const recRows = db.prepare(`
    SELECT rule_id, title, severity, COUNT(*) AS occ
    FROM findings
    WHERE severity IN ('critical', 'high', 'medium')
    GROUP BY rule_id, title, severity
    ORDER BY
      CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 ELSE 2 END,
      occ DESC
    LIMIT 5
  `).all() as Record<string, unknown>[];

  const recentScans = listScans(6);
  const recentFindingRows = db.prepare(`
    SELECT f.id, f.scan_id, s.target_label, f.rule_id, f.severity, f.title, f.file_path, f.line_start, s.created_at
    FROM findings f
    JOIN scans s ON s.id = f.scan_id
    ORDER BY s.created_at DESC,
      CASE f.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END
    LIMIT 8
  `).all() as Record<string, unknown>[];

  return {
    totalScans: Number(agg.total_scans ?? 0),
    statusCounts: {
      completed: Number(agg.completed_count ?? 0),
      partial: Number(agg.partial_count ?? 0),
      failed: Number(agg.failed_count ?? 0),
    },
    severityTotals: {
      critical: Number(agg.critical ?? 0),
      high: Number(agg.high ?? 0),
      medium: Number(agg.medium ?? 0),
      low: Number(agg.low ?? 0),
      info: Number(agg.info ?? 0),
    },
    averageReadinessScore:
      typeof agg.avg_score === "number" ? Math.round(agg.avg_score) : null,
    assessedScansCount: Number(agg.assessed_count ?? 0),
    readinessTrend: trendRows.map((r) => ({
      label: String(r.target_label).slice(0, 14),
      score: Number(r.overall_score),
      createdAt: String(r.created_at),
    })),
    topRecommendations: recRows.map((r) => ({
      ruleId: String(r.rule_id),
      title: String(r.title),
      severity: r.severity as StoredFinding["severity"],
      occurrences: Number(r.occ),
    })),
    recentScans,
    recentFindings: recentFindingRows.map((r) => ({
      id: String(r.id),
      scanId: String(r.scan_id),
      targetLabel: String(r.target_label),
      ruleId: String(r.rule_id),
      severity: r.severity as StoredFinding["severity"],
      title: String(r.title),
      filePath: String(r.file_path),
      lineStart: Number(r.line_start),
      createdAt: String(r.created_at),
    })),
  };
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

export function saveDependencyScan(params: {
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
}): StoredDependencyScan {
  const db = getDb();
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO dependency_scans (
      id, file_name, manifest_type, total_packages, crypto_count,
      confirmed_vuln_count, compat_count, osv_performed, osv_note,
      items_json, limitations_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.fileName,
    params.manifestType,
    params.totalPackagesParsed,
    params.cryptoPackagesCount,
    params.confirmedVulnerabilitiesCount,
    params.compatibilityConcernsCount,
    params.osvLookupPerformed ? 1 : 0,
    params.osvLookupNote,
    JSON.stringify(params.items),
    JSON.stringify(params.limitations),
    createdAt
  );
  return { id, ...params, createdAt };
}

export function listDependencyScans(limit = 20): StoredDependencyScan[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM dependency_scans ORDER BY created_at DESC LIMIT ?")
    .all(Math.max(1, Math.min(100, limit))) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    fileName: String(r.file_name),
    manifestType: String(r.manifest_type),
    totalPackagesParsed: Number(r.total_packages),
    cryptoPackagesCount: Number(r.crypto_count),
    confirmedVulnerabilitiesCount: Number(r.confirmed_vuln_count),
    compatibilityConcernsCount: Number(r.compat_count),
    osvLookupPerformed: Number(r.osv_performed) === 1,
    osvLookupNote: String(r.osv_note),
    items: JSON.parse(String(r.items_json)) as unknown[],
    limitations: JSON.parse(String(r.limitations_json)) as string[],
    createdAt: String(r.created_at),
  }));
}

export function deleteDependencyScan(id: string): boolean {
  const db = getDb();
  const res = db.prepare("DELETE FROM dependency_scans WHERE id = ?").run(id);
  return Number(res.changes) > 0;
}

/* ==================== Phase 3: Security Passports ==================== */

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

export function createReportRecord(params: {
  scanId: string;
  shareSlug: string;
  visibility: "public" | "private";
  accessTokenHash: string | null;
  integrityHash: string;
  payloadJson: string;
}): StoredReport {
  const db = getDb();
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO reports (
      id, scan_id, share_slug, visibility, access_token_hash, integrity_hash, payload_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.scanId,
    params.shareSlug,
    params.visibility,
    params.accessTokenHash,
    params.integrityHash,
    params.payloadJson,
    createdAt
  );
  return {
    id,
    scanId: params.scanId,
    shareSlug: params.shareSlug,
    visibility: params.visibility,
    hasAccessToken: Boolean(params.accessTokenHash),
    integrityHash: params.integrityHash,
    payloadJson: params.payloadJson,
    createdAt,
  };
}

export function listReports(limit = 50): (StoredReport & { targetLabel: string })[] {
  const db = getDb();
  const rows = db.prepare(`
    SELECT r.*, s.target_label
    FROM reports r
    JOIN scans s ON s.id = r.scan_id
    ORDER BY r.created_at DESC
    LIMIT ?
  `).all(Math.max(1, Math.min(100, limit))) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    scanId: String(r.scan_id),
    shareSlug: String(r.share_slug),
    visibility: r.visibility as "public" | "private",
    hasAccessToken: Boolean(r.access_token_hash),
    integrityHash: String(r.integrity_hash),
    payloadJson: String(r.payload_json),
    createdAt: String(r.created_at),
    targetLabel: String(r.target_label),
  }));
}

export function getReportBySlug(slug: string): (StoredReport & { accessTokenHash: string | null }) | null {
  const db = getDb();
  const r = db.prepare("SELECT * FROM reports WHERE share_slug = ?").get(slug) as Record<string, unknown> | undefined;
  if (!r) return null;
  return {
    id: String(r.id),
    scanId: String(r.scan_id),
    shareSlug: String(r.share_slug),
    visibility: r.visibility as "public" | "private",
    hasAccessToken: Boolean(r.access_token_hash),
    accessTokenHash: r.access_token_hash ? String(r.access_token_hash) : null,
    integrityHash: String(r.integrity_hash),
    payloadJson: String(r.payload_json),
    createdAt: String(r.created_at),
  };
}

export function deleteReportBySlug(slug: string): boolean {
  const db = getDb();
  const res = db.prepare("DELETE FROM reports WHERE share_slug = ?").run(slug);
  return Number(res.changes) > 0;
}

/* ==================== Phase 6: Continuous Monitoring ==================== */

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

export function createMonitor(params: {
  label: string;
  contractAddress: string;
  intervalMinutes: number;
}): StoredMonitor {
  const db = getDb();
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO monitors (id, label, contract_address, interval_minutes, last_status, created_at)
    VALUES (?, ?, ?, ?, 'pending', ?)
  `).run(id, params.label, params.contractAddress.toLowerCase(), params.intervalMinutes, createdAt);
  return {
    id,
    label: params.label,
    contractAddress: params.contractAddress.toLowerCase(),
    intervalMinutes: params.intervalMinutes,
    lastCheckedAt: null,
    lastBytecodeHash: null,
    lastImplementations: [],
    lastVerified: null,
    lastStatus: "pending",
    createdAt,
  };
}

export function listMonitors(): (StoredMonitor & { recentRuns: StoredMonitorRun[] })[] {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM monitors ORDER BY created_at DESC").all() as Record<string, unknown>[];
  const getRuns = db.prepare(
    "SELECT * FROM monitor_runs WHERE monitor_id = ? ORDER BY checked_at DESC LIMIT 5"
  );
  return rows.map((r) => {
    const runs = getRuns.all(String(r.id)) as Record<string, unknown>[];
    return {
      id: String(r.id),
      label: String(r.label),
      contractAddress: String(r.contract_address),
      intervalMinutes: Number(r.interval_minutes),
      lastCheckedAt: r.last_checked_at ? String(r.last_checked_at) : null,
      lastBytecodeHash: r.last_bytecode_hash ? String(r.last_bytecode_hash) : null,
      lastImplementations: r.last_implementations_json ? (JSON.parse(String(r.last_implementations_json)) as string[]) : [],
      lastVerified: r.last_verified === null || r.last_verified === undefined ? null : Number(r.last_verified) === 1,
      lastStatus: String(r.last_status),
      createdAt: String(r.created_at),
      recentRuns: runs.map((run) => ({
        id: String(run.id),
        monitorId: String(run.monitor_id),
        status: String(run.status),
        changes: JSON.parse(String(run.changes_json)) as string[],
        bytecodeHash: run.bytecode_hash ? String(run.bytecode_hash) : null,
        implementations: run.implementations_json ? (JSON.parse(String(run.implementations_json)) as string[]) : [],
        sourceVerified:
          run.source_verified === null || run.source_verified === undefined ? null : Number(run.source_verified) === 1,
        error: run.error ? String(run.error) : null,
        checkedAt: String(run.checked_at),
      })),
    };
  });
}

export function getMonitorById(id: string): StoredMonitor | null {
  const db = getDb();
  const r = db.prepare("SELECT * FROM monitors WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  if (!r) return null;
  return {
    id: String(r.id),
    label: String(r.label),
    contractAddress: String(r.contract_address),
    intervalMinutes: Number(r.interval_minutes),
    lastCheckedAt: r.last_checked_at ? String(r.last_checked_at) : null,
    lastBytecodeHash: r.last_bytecode_hash ? String(r.last_bytecode_hash) : null,
    lastImplementations: r.last_implementations_json ? (JSON.parse(String(r.last_implementations_json)) as string[]) : [],
    lastVerified: r.last_verified === null || r.last_verified === undefined ? null : Number(r.last_verified) === 1,
    lastStatus: String(r.last_status),
    createdAt: String(r.created_at),
  };
}

export function recordMonitorRun(params: {
  monitorId: string;
  status: string;
  changes: string[];
  bytecodeHash: string | null;
  implementations: string[];
  sourceVerified: boolean | null;
  error: string | null;
}): StoredMonitorRun {
  const db = getDb();
  const id = randomUUID();
  const checkedAt = new Date().toISOString();
  db.exec("BEGIN;");
  try {
    db.prepare(`
      INSERT INTO monitor_runs (
        id, monitor_id, status, changes_json, bytecode_hash, implementations_json, source_verified, error, checked_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      params.monitorId,
      params.status,
      JSON.stringify(params.changes),
      params.bytecodeHash,
      JSON.stringify(params.implementations),
      params.sourceVerified === null ? null : params.sourceVerified ? 1 : 0,
      params.error,
      checkedAt
    );

    if (params.status !== "error") {
      db.prepare(`
        UPDATE monitors
        SET last_checked_at = ?, last_bytecode_hash = ?, last_implementations_json = ?,
            last_verified = ?, last_status = ?
        WHERE id = ?
      `).run(
        checkedAt,
        params.bytecodeHash,
        JSON.stringify(params.implementations),
        params.sourceVerified === null ? null : params.sourceVerified ? 1 : 0,
        params.status,
        params.monitorId
      );
    } else {
      db.prepare("UPDATE monitors SET last_checked_at = ?, last_status = 'error' WHERE id = ?").run(
        checkedAt,
        params.monitorId
      );
    }
    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
  return { id, ...params, checkedAt };
}

export function deleteMonitor(id: string): boolean {
  const db = getDb();
  const res = db.prepare("DELETE FROM monitors WHERE id = ?").run(id);
  return Number(res.changes) > 0;
}

export function sqliteCheckHealth(): void {
  const db = getDb();
  db.prepare("SELECT 1 AS ok").get();
}
