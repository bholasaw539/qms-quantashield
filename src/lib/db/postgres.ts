import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";
import type {
  CategoryScore,
  ReviewStatus,
  ScanRecord,
  ScanSourceType,
  StoredFinding,
} from "@/lib/analyzer/types";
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

let cachedUrl: string | null = null;
let cachedSql: NeonQueryFunction<false, false> | null = null;
let schemaReadyPromise: Promise<void> | null = null;

function getPgUrl(): string {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
  if (!url) throw new Error("DATABASE_URL / POSTGRES_URL is not configured.");
  return url;
}

function getSql(): NeonQueryFunction<false, false> {
  const url = getPgUrl();
  if (!cachedSql || cachedUrl !== url) {
    cachedSql = neon(url);
    cachedUrl = url;
    schemaReadyPromise = null;
  }
  return cachedSql;
}

async function ensureSchema(): Promise<NeonQueryFunction<false, false>> {
  const sql = getSql();
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await sql.transaction([
        sql.query(`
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
            overall_score DOUBLE PRECISION,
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
          )
        `),
        sql.query(`
          CREATE TABLE IF NOT EXISTS scan_files (
            id TEXT PRIMARY KEY,
            scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
            file_path TEXT NOT NULL,
            file_hash TEXT NOT NULL,
            line_count INTEGER NOT NULL,
            parsed_ok INTEGER NOT NULL,
            parse_error TEXT,
            pragma_version TEXT,
            imports_json TEXT NOT NULL,
            contracts_json TEXT NOT NULL,
            content TEXT
          )
        `),
        sql.query(`
          CREATE TABLE IF NOT EXISTS findings (
            id TEXT PRIMARY KEY,
            scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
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
            references_json TEXT NOT NULL
          )
        `),
        sql.query(`
          CREATE TABLE IF NOT EXISTS finding_reviews (
            id TEXT PRIMARY KEY,
            finding_id TEXT NOT NULL REFERENCES findings(id) ON DELETE CASCADE,
            status TEXT NOT NULL,
            note TEXT NOT NULL,
            created_at TEXT NOT NULL
          )
        `),
        sql.query(`
          CREATE TABLE IF NOT EXISTS category_scores (
            id TEXT PRIMARY KEY,
            scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
            category TEXT NOT NULL,
            label TEXT NOT NULL,
            weight DOUBLE PRECISION NOT NULL,
            score DOUBLE PRECISION,
            max_score DOUBLE PRECISION NOT NULL,
            data_status TEXT NOT NULL,
            deductions_json TEXT NOT NULL,
            rationale TEXT NOT NULL
          )
        `),
        sql.query(`CREATE INDEX IF NOT EXISTS idx_scans_created_at ON scans(created_at DESC)`),
        sql.query(`CREATE INDEX IF NOT EXISTS idx_findings_scan_id ON findings(scan_id)`),
        sql.query(`CREATE INDEX IF NOT EXISTS idx_reviews_finding_id ON finding_reviews(finding_id, created_at DESC)`),
        sql.query(`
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
          )
        `),
        sql.query(`
          CREATE TABLE IF NOT EXISTS reports (
            id TEXT PRIMARY KEY,
            scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
            share_slug TEXT UNIQUE NOT NULL,
            visibility TEXT NOT NULL,
            access_token_hash TEXT,
            integrity_hash TEXT NOT NULL,
            payload_json TEXT NOT NULL,
            created_at TEXT NOT NULL
          )
        `),
        sql.query(`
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
          )
        `),
        sql.query(`
          CREATE TABLE IF NOT EXISTS monitor_runs (
            id TEXT PRIMARY KEY,
            monitor_id TEXT NOT NULL REFERENCES monitors(id) ON DELETE CASCADE,
            status TEXT NOT NULL,
            changes_json TEXT NOT NULL,
            bytecode_hash TEXT,
            implementations_json TEXT,
            source_verified INTEGER,
            error TEXT,
            checked_at TEXT NOT NULL
          )
        `),
      ]);
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  await schemaReadyPromise;
  return sql;
}

function toNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function mapScanRow(row: Record<string, unknown>): ScanRecord {
  return {
    id: String(row.id),
    sourceType: row.source_type as ScanSourceType,
    targetLabel: String(row.target_label),
    contractAddress: row.contract_address ? String(row.contract_address) : null,
    network: row.network as ScanRecord["network"],
    chainId: toNullableNumber(row.chain_id),
    sourceHash: String(row.source_hash),
    scannerVersion: String(row.scanner_version),
    rulesVersion: String(row.rules_version),
    compilerVersion: row.compiler_version ? String(row.compiler_version) : null,
    status: row.status as ScanRecord["status"],
    sourceVerified:
      row.source_verified === null || row.source_verified === undefined
        ? null
        : Number(row.source_verified) === 1,
    proxyInfo: row.proxy_info_json
      ? (JSON.parse(String(row.proxy_info_json)) as ScanRecord["proxyInfo"])
      : null,
    overallScore: toNullableNumber(row.overall_score),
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

export async function pgCheckHealth(): Promise<void> {
  const sql = await ensureSchema();
  await sql.query("SELECT 1 AS ok");
}

export async function pgSaveScan(params: SaveScanParams): Promise<ScanRecord> {
  const sql = await ensureSchema();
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

  const queries = [
    sql.query(
      `INSERT INTO scans (
        id, source_type, target_label, contract_address, network, chain_id,
        source_hash, scanner_version, rules_version, compiler_version, status,
        source_verified, proxy_info_json, overall_score, rating_label, crypto_exposure,
        critical_count, high_count, medium_count, low_count, info_count, total_count,
        retain_source, limitation_notes_json, methodology_note, limitations_note, duration_ms, created_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28
      )`,
      [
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
        createdAt,
      ]
    ),
    ...analysis.files.map((f) =>
      sql.query(
        `INSERT INTO scan_files (
          id, scan_id, file_path, file_hash, line_count, parsed_ok, parse_error,
          pragma_version, imports_json, contracts_json, content
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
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
          params.retainSource ? (params.filesContent.get(f.path) ?? null) : null,
        ]
      )
    ),
    ...analysis.findings.map((finding) =>
      sql.query(
        `INSERT INTO findings (
          id, scan_id, rule_id, fingerprint, classification, severity, confidence, category,
          title, file_path, line_start, line_end, evidence, explanation, impact, remediation, references_json
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
        [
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
          JSON.stringify(finding.references),
        ]
      )
    ),
    ...analysis.readiness.categories.map((cs) =>
      sql.query(
        `INSERT INTO category_scores (
          id, scan_id, category, label, weight, score, max_score, data_status, deductions_json, rationale
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          randomUUID(),
          scanId,
          cs.category,
          cs.label,
          cs.weight,
          cs.score,
          cs.maxScore,
          cs.dataStatus,
          JSON.stringify(cs.deductions),
          cs.rationale,
        ]
      )
    ),
  ];

  await sql.transaction(queries);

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

export async function pgListScans(limit = 50): Promise<ScanRecord[]> {
  const sql = await ensureSchema();
  const safeLimit = Math.max(1, Math.min(200, limit));
  const rows = (await sql.query("SELECT * FROM scans ORDER BY created_at DESC LIMIT $1", [
    safeLimit,
  ])) as Record<string, unknown>[];
  return rows.map(mapScanRow);
}

export async function pgGetScanById(scanId: string): Promise<ScanDetail | null> {
  const sql = await ensureSchema();
  const scanRows = (await sql.query("SELECT * FROM scans WHERE id = $1", [scanId])) as Record<
    string,
    unknown
  >[];
  const row = scanRows[0];
  if (!row) return null;

  const [fileRows, scoreRows, findingRows, reviewRows] = (await Promise.all([
    sql.query("SELECT * FROM scan_files WHERE scan_id = $1 ORDER BY file_path ASC", [scanId]),
    sql.query("SELECT * FROM category_scores WHERE scan_id = $1", [scanId]),
    sql.query("SELECT * FROM findings WHERE scan_id = $1", [scanId]),
    sql.query(
      `SELECT DISTINCT ON (fr.finding_id)
         fr.finding_id, fr.status, fr.note, fr.created_at
       FROM finding_reviews fr
       JOIN findings f ON f.id = fr.finding_id
       WHERE f.scan_id = $1
       ORDER BY fr.finding_id, fr.created_at DESC`,
      [scanId]
    ),
  ])) as Record<string, unknown>[][];

  const latestReviewMap = new Map<string, { status: ReviewStatus; note: string; createdAt: string }>();
  for (const rev of reviewRows) {
    latestReviewMap.set(String(rev.finding_id), {
      status: rev.status as ReviewStatus,
      note: String(rev.note),
      createdAt: String(rev.created_at),
    });
  }

  const findings: StoredFinding[] = findingRows.map((fr) => ({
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
    latestReview: latestReviewMap.get(String(fr.id)) ?? null,
  }));

  const severityOrder = { critical: 0, high: 1, medium: 2, low: 3, info: 4 } as const;
  findings.sort(
    (a, b) => severityOrder[a.severity] - severityOrder[b.severity] || a.ruleId.localeCompare(b.ruleId)
  );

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
      score: toNullableNumber(s.score),
      maxScore: Number(s.max_score),
      dataStatus: s.data_status as CategoryScore["dataStatus"],
      deductions: JSON.parse(String(s.deductions_json)) as CategoryScore["deductions"],
      rationale: String(s.rationale),
    })),
    findings,
  };
}

export async function pgDeleteScan(scanId: string): Promise<boolean> {
  const sql = await ensureSchema();
  const rows = (await sql.query("DELETE FROM scans WHERE id = $1 RETURNING id", [
    scanId,
  ])) as Record<string, unknown>[];
  return rows.length > 0;
}

export async function pgDeleteAllScans(): Promise<number> {
  const sql = await ensureSchema();
  const rows = (await sql.query("DELETE FROM scans RETURNING id")) as Record<string, unknown>[];
  return rows.length;
}

export async function pgAddFindingReview(
  findingId: string,
  status: Exclude<ReviewStatus, "unreviewed">,
  note: string
): Promise<ReviewResult | null> {
  const sql = await ensureSchema();
  const exists = (await sql.query("SELECT id FROM findings WHERE id = $1", [findingId])) as Record<
    string,
    unknown
  >[];
  if (exists.length === 0) return null;
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  await sql.query(
    "INSERT INTO finding_reviews (id, finding_id, status, note, created_at) VALUES ($1,$2,$3,$4,$5)",
    [id, findingId, status, note, createdAt]
  );
  return { id, findingId, status, note, createdAt };
}

export async function pgGetDashboardSummary(): Promise<DashboardSummary> {
  const sql = await ensureSchema();
  const [aggRows, trendRows, recRows, recentScans, recentFindingRows] = await Promise.all([
    sql.query(`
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
    `) as Promise<Record<string, unknown>[]>,
    sql.query(`
      SELECT target_label, overall_score, created_at
      FROM scans
      WHERE overall_score IS NOT NULL
      ORDER BY created_at ASC
      LIMIT 20
    `) as Promise<Record<string, unknown>[]>,
    sql.query(`
      SELECT rule_id, title, severity, COUNT(*) AS occ
      FROM findings
      WHERE severity IN ('critical', 'high', 'medium')
      GROUP BY rule_id, title, severity
      ORDER BY
        CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 ELSE 2 END,
        occ DESC
      LIMIT 5
    `) as Promise<Record<string, unknown>[]>,
    pgListScans(6),
    sql.query(`
      SELECT f.id, f.scan_id, s.target_label, f.rule_id, f.severity, f.title, f.file_path, f.line_start, s.created_at
      FROM findings f
      JOIN scans s ON s.id = f.scan_id
      ORDER BY s.created_at DESC,
        CASE f.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END
      LIMIT 8
    `) as Promise<Record<string, unknown>[]>,
  ]);

  const agg = aggRows[0] ?? {};
  const avgVal = toNullableNumber(agg.avg_score);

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
    averageReadinessScore: avgVal !== null ? Math.round(avgVal) : null,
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

export async function pgSaveDependencyScan(params: {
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
  const sql = await ensureSchema();
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  await sql.query(
    `INSERT INTO dependency_scans (
      id, file_name, manifest_type, total_packages, crypto_count,
      confirmed_vuln_count, compat_count, osv_performed, osv_note,
      items_json, limitations_json, created_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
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
      createdAt,
    ]
  );
  return { id, ...params, createdAt };
}

export async function pgListDependencyScans(limit = 20): Promise<StoredDependencyScan[]> {
  const sql = await ensureSchema();
  const safeLimit = Math.max(1, Math.min(100, limit));
  const rows = (await sql.query(
    "SELECT * FROM dependency_scans ORDER BY created_at DESC LIMIT $1",
    [safeLimit]
  )) as Record<string, unknown>[];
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

export async function pgDeleteDependencyScan(id: string): Promise<boolean> {
  const sql = await ensureSchema();
  const rows = (await sql.query("DELETE FROM dependency_scans WHERE id = $1 RETURNING id", [
    id,
  ])) as Record<string, unknown>[];
  return rows.length > 0;
}

export async function pgCreateReportRecord(params: {
  scanId: string;
  shareSlug: string;
  visibility: "public" | "private";
  accessTokenHash: string | null;
  integrityHash: string;
  payloadJson: string;
}): Promise<StoredReport> {
  const sql = await ensureSchema();
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  await sql.query(
    `INSERT INTO reports (
      id, scan_id, share_slug, visibility, access_token_hash, integrity_hash, payload_json, created_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      id,
      params.scanId,
      params.shareSlug,
      params.visibility,
      params.accessTokenHash,
      params.integrityHash,
      params.payloadJson,
      createdAt,
    ]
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

export async function pgListReports(limit = 50): Promise<(StoredReport & { targetLabel: string })[]> {
  const sql = await ensureSchema();
  const safeLimit = Math.max(1, Math.min(100, limit));
  const rows = (await sql.query(
    `SELECT r.*, s.target_label
     FROM reports r
     JOIN scans s ON s.id = r.scan_id
     ORDER BY r.created_at DESC
     LIMIT $1`,
    [safeLimit]
  )) as Record<string, unknown>[];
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

export async function pgGetReportBySlug(
  slug: string
): Promise<(StoredReport & { accessTokenHash: string | null }) | null> {
  const sql = await ensureSchema();
  const rows = (await sql.query("SELECT * FROM reports WHERE share_slug = $1", [slug])) as Record<
    string,
    unknown
  >[];
  const r = rows[0];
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

export async function pgDeleteReportBySlug(slug: string): Promise<boolean> {
  const sql = await ensureSchema();
  const rows = (await sql.query("DELETE FROM reports WHERE share_slug = $1 RETURNING id", [
    slug,
  ])) as Record<string, unknown>[];
  return rows.length > 0;
}

export async function pgCreateMonitor(params: {
  label: string;
  contractAddress: string;
  intervalMinutes: number;
}): Promise<StoredMonitor> {
  const sql = await ensureSchema();
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const addr = params.contractAddress.toLowerCase();
  await sql.query(
    `INSERT INTO monitors (id, label, contract_address, interval_minutes, last_status, created_at)
     VALUES ($1,$2,$3,$4,'pending',$5)`,
    [id, params.label, addr, params.intervalMinutes, createdAt]
  );
  return {
    id,
    label: params.label,
    contractAddress: addr,
    intervalMinutes: params.intervalMinutes,
    lastCheckedAt: null,
    lastBytecodeHash: null,
    lastImplementations: [],
    lastVerified: null,
    lastStatus: "pending",
    createdAt,
  };
}

export async function pgListMonitors(): Promise<(StoredMonitor & { recentRuns: StoredMonitorRun[] })[]> {
  const sql = await ensureSchema();
  const [rows, allRuns] = (await Promise.all([
    sql.query("SELECT * FROM monitors ORDER BY created_at DESC"),
    sql.query(
      `SELECT * FROM (
         SELECT *, ROW_NUMBER() OVER (PARTITION BY monitor_id ORDER BY checked_at DESC) AS rn
         FROM monitor_runs
       ) ranked
       WHERE rn <= 5
       ORDER BY checked_at DESC`
    ),
  ])) as Record<string, unknown>[][];

  const runsByMonitor = new Map<string, StoredMonitorRun[]>();
  for (const run of allRuns) {
    const mid = String(run.monitor_id);
    const list = runsByMonitor.get(mid) ?? [];
    list.push({
      id: String(run.id),
      monitorId: mid,
      status: String(run.status),
      changes: JSON.parse(String(run.changes_json)) as string[],
      bytecodeHash: run.bytecode_hash ? String(run.bytecode_hash) : null,
      implementations: run.implementations_json
        ? (JSON.parse(String(run.implementations_json)) as string[])
        : [],
      sourceVerified:
        run.source_verified === null || run.source_verified === undefined
          ? null
          : Number(run.source_verified) === 1,
      error: run.error ? String(run.error) : null,
      checkedAt: String(run.checked_at),
    });
    runsByMonitor.set(mid, list);
  }

  return rows.map((r) => ({
    id: String(r.id),
    label: String(r.label),
    contractAddress: String(r.contract_address),
    intervalMinutes: Number(r.interval_minutes),
    lastCheckedAt: r.last_checked_at ? String(r.last_checked_at) : null,
    lastBytecodeHash: r.last_bytecode_hash ? String(r.last_bytecode_hash) : null,
    lastImplementations: r.last_implementations_json
      ? (JSON.parse(String(r.last_implementations_json)) as string[])
      : [],
    lastVerified:
      r.last_verified === null || r.last_verified === undefined ? null : Number(r.last_verified) === 1,
    lastStatus: String(r.last_status),
    createdAt: String(r.created_at),
    recentRuns: runsByMonitor.get(String(r.id)) ?? [],
  }));
}

export async function pgGetMonitorById(id: string): Promise<StoredMonitor | null> {
  const sql = await ensureSchema();
  const rows = (await sql.query("SELECT * FROM monitors WHERE id = $1", [id])) as Record<
    string,
    unknown
  >[];
  const r = rows[0];
  if (!r) return null;
  return {
    id: String(r.id),
    label: String(r.label),
    contractAddress: String(r.contract_address),
    intervalMinutes: Number(r.interval_minutes),
    lastCheckedAt: r.last_checked_at ? String(r.last_checked_at) : null,
    lastBytecodeHash: r.last_bytecode_hash ? String(r.last_bytecode_hash) : null,
    lastImplementations: r.last_implementations_json
      ? (JSON.parse(String(r.last_implementations_json)) as string[])
      : [],
    lastVerified:
      r.last_verified === null || r.last_verified === undefined ? null : Number(r.last_verified) === 1,
    lastStatus: String(r.last_status),
    createdAt: String(r.created_at),
  };
}

export async function pgRecordMonitorRun(params: {
  monitorId: string;
  status: string;
  changes: string[];
  bytecodeHash: string | null;
  implementations: string[];
  sourceVerified: boolean | null;
  error: string | null;
}): Promise<StoredMonitorRun> {
  const sql = await ensureSchema();
  const id = randomUUID();
  const checkedAt = new Date().toISOString();

  const insertRun = sql.query(
    `INSERT INTO monitor_runs (
      id, monitor_id, status, changes_json, bytecode_hash, implementations_json, source_verified, error, checked_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      id,
      params.monitorId,
      params.status,
      JSON.stringify(params.changes),
      params.bytecodeHash,
      JSON.stringify(params.implementations),
      params.sourceVerified === null ? null : params.sourceVerified ? 1 : 0,
      params.error,
      checkedAt,
    ]
  );

  const updateMonitor =
    params.status !== "error"
      ? sql.query(
          `UPDATE monitors
           SET last_checked_at = $1, last_bytecode_hash = $2, last_implementations_json = $3,
               last_verified = $4, last_status = $5
           WHERE id = $6`,
          [
            checkedAt,
            params.bytecodeHash,
            JSON.stringify(params.implementations),
            params.sourceVerified === null ? null : params.sourceVerified ? 1 : 0,
            params.status,
            params.monitorId,
          ]
        )
      : sql.query("UPDATE monitors SET last_checked_at = $1, last_status = 'error' WHERE id = $2", [
          checkedAt,
          params.monitorId,
        ]);

  await sql.transaction([insertRun, updateMonitor]);
  return { id, ...params, checkedAt };
}

export async function pgDeleteMonitor(id: string): Promise<boolean> {
  const sql = await ensureSchema();
  const rows = (await sql.query("DELETE FROM monitors WHERE id = $1 RETURNING id", [
    id,
  ])) as Record<string, unknown>[];
  return rows.length > 0;
}
