"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FlaskConical,
  Loader2,
  MessageSquarePlus,
  Trash2,
} from "lucide-react";
import type { ScanDetail } from "@/lib/db";
import type { ReviewStatus, Severity, StoredFinding } from "@/lib/analyzer/types";
import {
  ClassificationBadge,
  ReviewStatusBadge,
  ScorePill,
  SeverityBadge,
} from "@/components/ui/Badges";
import { SolidityCode } from "@/components/ui/SolidityCode";
import { SourceCodeBrowser } from "@/components/findings/SourceCodeBrowser";
import { RULE_TO_SIMULATOR_LAB } from "@/lib/simulator/mapping";

function renderSafeInlineText(text: string): React.ReactNode {
  // Pure React rendering (no dangerouslySetInnerHTML) for **bold** and `code` tokens.
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold" style={{ color: "var(--qs-text)" }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded font-mono text-[11px] border"
          style={{ backgroundColor: "var(--qs-code-bg)", color: "var(--qs-text)" }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export default function ScanDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [detail, setDetail] = useState<ScanDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = useState<Severity | "all">("all");
  const [activeReviewId, setActiveReviewId] = useState<string | null>(null);
  const [reviewStatus, setReviewStatus] = useState<Exclude<ReviewStatus, "unreviewed">>("reviewed");
  const [reviewNote, setReviewNote] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [savingReview, setSavingReview] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<{ filePath: string; line: number; seq: number } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/scans/${id}`, { cache: "no-store" });
      if (res.status === 404) {
        setError("Scan not found or was deleted.");
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setDetail((await res.json()) as ScanDetail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load scan details.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveReview = async (findingId: string) => {
    setReviewError(null);
    setSavingReview(true);
    try {
      const res = await fetch(`/api/findings/${findingId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: reviewStatus, note: reviewNote }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setDetail((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          findings: prev.findings.map((f) =>
            f.id === findingId
              ? {
                  ...f,
                  latestReview: {
                    status: data.review.status,
                    note: data.review.note,
                    createdAt: data.review.createdAt,
                  },
                }
              : f
          ),
        };
      });
      setActiveReviewId(null);
      setReviewNote("");
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : "Failed to save review.");
    } finally {
      setSavingReview(false);
    }
  };

  const handleDownloadJson = () => {
    if (!detail) return;
    const exportPayload = {
      disclaimer:
        "Automated static analysis record — NOT an independent security audit, formal certification, or guarantee of safety.",
      scan: detail.scan,
      methodologyNote: detail.methodologyNote,
      limitationsNote: detail.limitationsNote,
      categories: detail.categories,
      findings: detail.findings,
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `quantashield-scan-${detail.scan.id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async () => {
    if (!detail) return;
    if (!window.confirm(`Permanently delete scan "${detail.scan.targetLabel}"?`)) return;
    const res = await fetch(`/api/scans/${detail.scan.id}`, { method: "DELETE" });
    if (res.ok) router.push("/history");
  };

  if (loading) {
    return (
      <div className="qs-card p-12 flex items-center justify-center gap-2 text-sm" style={{ color: "var(--qs-text-muted)" }}>
        <Loader2 className="w-4 h-4 animate-spin" />
        Loading scan report...
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="qs-card p-8 max-w-xl mx-auto space-y-4 text-center">
        <p className="text-sm text-red-300">{error ?? "Scan unavailable."}</p>
        <Link href="/history" className="text-sm text-blue-400 hover:underline">
          Back to Scan History
        </Link>
      </div>
    );
  }

  const { scan, categories, findings, files } = detail;
  const retainedPaths = new Set(
    files.filter((f) => typeof f.content === "string" && f.content.length > 0).map((f) => f.path)
  );
  const visibleFindings =
    severityFilter === "all" ? findings : findings.filter((f) => f.severity === severityFilter);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <Link href="/history" className="inline-flex items-center gap-1.5 text-xs text-blue-400 hover:underline">
            <ArrowLeft className="w-3.5 h-3.5" />
            Scan History
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight break-all">{scan.targetLabel}</h1>
            <ScorePill score={scan.overallScore} />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" style={{ color: "var(--qs-text-muted)" }}>
            <span>ID: <code className="font-mono">{scan.id.slice(0, 8)}</code></span>
            <span>Scanner v{scan.scannerVersion} · Rules v{scan.rulesVersion}</span>
            {scan.compilerVersion && (
              <span>Compiler: <code className="font-mono">{scan.compilerVersion}</code></span>
            )}
            <span>Source SHA-256: <code className="font-mono">{scan.sourceHash.slice(0, 12)}…</code></span>
            <span>{new Date(scan.createdAt).toLocaleString()}</span>
            {scan.contractAddress && (
              <a
                href={`https://testnet.qmsscan.io/address/${scan.contractAddress}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                QMSScan <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border hover:opacity-85 transition"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-red-500/35 text-red-400 hover:bg-red-500/10 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>
      </div>

      {/* Automated Disclaimer */}
      <div className="qs-card p-3.5 border-amber-500/30 flex items-start gap-2.5 text-xs" style={{ color: "var(--qs-text-secondary)" }}>
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <div>
          <strong>Automated Analysis Disclaimer:</strong> {detail.limitationsNote}
        </div>
      </div>

      {/* Limitation / Proxy Notes */}
      {(scan.limitationNotes.length > 0 || scan.proxyInfo?.isProxy) && (
        <div className="qs-card p-4 space-y-2 text-xs">
          <h2 className="font-semibold text-sm">Scan Metadata & Limitations</h2>
          <ul className="space-y-1 list-disc list-inside" style={{ color: "var(--qs-text-secondary)" }}>
            {scan.limitationNotes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
          {scan.proxyInfo?.isProxy && scan.proxyInfo.implementations.length > 0 && (
            <div className="pt-1 text-blue-300">
              Detected Implementation Address(es):{" "}
              {scan.proxyInfo.implementations.map((addr) => (
                <code key={addr} className="font-mono mr-2">
                  {addr}
                </code>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5-Category PQ Readiness */}
      <div className="qs-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">PQ Readiness Breakdown ({scan.ratingLabel})</h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--qs-text-muted)" }}>
              {detail.methodologyNote}
            </p>
          </div>
          <span className="text-xs" style={{ color: "var(--qs-text-muted)" }}>
            Duration: {detail.durationMs} ms · Source retained: {scan.retainSource ? "Yes" : "No"}
          </span>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-5 gap-3">
          {categories.map((cat) => (
            <div key={cat.category} className="qs-card-elevated p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs font-semibold leading-tight">{cat.label}</div>
                <span className="text-[10px] font-mono" style={{ color: "var(--qs-text-muted)" }}>
                  {cat.weight}%
                </span>
              </div>
              <div className="text-xl font-semibold tabular-nums">
                {cat.score === null ? (
                  <span style={{ color: "var(--qs-text-muted)" }}>N/A</span>
                ) : (
                  `${cat.score}`
                )}
              </div>
              <div className="h-1.5 rounded-full overflow-hidden bg-slate-700/40">
                <div
                  className={`h-full rounded-full ${
                    cat.score === null
                      ? "bg-slate-600/30"
                      : cat.score >= 85
                        ? "bg-emerald-500"
                        : cat.score >= 65
                          ? "bg-blue-500"
                          : cat.score >= 40
                            ? "bg-amber-500"
                            : "bg-red-500"
                  }`}
                  style={{ width: `${cat.score ?? 0}%` }}
                />
              </div>
              <div className="text-[11px] leading-snug" style={{ color: "var(--qs-text-muted)" }}>
                {cat.dataStatus === "missing_info"
                  ? "Insufficient / N/A"
                  : cat.deductions.length === 0
                    ? "No rule deductions"
                    : `${cat.deductions.length} signal(s) applied`}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Files Analyzed */}
      {files.length > 0 && (
        <div className="qs-card p-4 space-y-2.5">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <FileCode2 className="w-4 h-4 text-blue-400" />
            Files Analyzed ({files.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {files.map((f) => (
              <span
                key={f.id}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono border ${
                  f.parsedOk
                    ? "border-slate-600/40 bg-slate-500/10"
                    : "border-red-500/40 bg-red-500/10 text-red-300"
                }`}
              >
                {f.path}
                <span className="text-[10px]" style={{ color: "var(--qs-text-muted)" }}>
                  ({f.lineCount}L{f.parsedOk ? "" : " · parse error"})
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Multi-file Source Inspector */}
      {retainedPaths.size > 0 && (
        <SourceCodeBrowser files={files} findings={findings} focusTarget={focusTarget} />
      )}

      {/* Findings */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Findings ({visibleFindings.length})</h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {(["all", "critical", "high", "medium", "low", "info"] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium border capitalize transition ${
                  severityFilter === sev
                    ? "border-violet-500 bg-violet-500/20 text-violet-200"
                    : "border-transparent hover:bg-white/5"
                }`}
                style={severityFilter !== sev ? { color: "var(--qs-text-muted)" } : undefined}
              >
                {sev}
              </button>
            ))}
          </div>
        </div>

        {visibleFindings.length === 0 ? (
          <div className="qs-card p-8 text-center text-sm" style={{ color: "var(--qs-text-muted)" }}>
            {findings.length === 0
              ? scan.sourceVerified === false
                ? "No source-level findings could be run because verified Solidity source code was unavailable."
                : "No findings matched the deterministic AST rules in this scan."
              : "No findings match the selected severity filter."}
          </div>
        ) : (
          visibleFindings.map((f: StoredFinding) => (
            <div key={f.id} className="qs-card p-5 space-y-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={f.severity} />
                    <ClassificationBadge classification={f.classification} />
                    <span className="text-xs font-mono" style={{ color: "var(--qs-text-muted)" }}>
                      {f.ruleId}
                    </span>
                    <span className="text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
                      Confidence: {f.confidence}
                    </span>
                    {f.latestReview && <ReviewStatusBadge status={f.latestReview.status} />}
                  </div>
                  <h3 className="text-base font-semibold">{f.title}</h3>
                  <div className="text-xs font-mono" style={{ color: "var(--qs-text-muted)" }}>
                    {f.filePath}:{f.lineStart}
                    {f.lineEnd > f.lineStart ? `-${f.lineEnd}` : ""}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {retainedPaths.has(f.filePath) && (
                    <button
                      type="button"
                      onClick={() =>
                        setFocusTarget((prev) => ({
                          filePath: f.filePath,
                          line: f.lineStart,
                          seq: (prev?.seq ?? 0) + 1,
                        }))
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border hover:opacity-85 transition"
                      title="Jump to flagged line in Source Inspector"
                    >
                      <FileCode2 className="w-3.5 h-3.5" />
                      View in Source
                    </button>
                  )}
                  {RULE_TO_SIMULATOR_LAB[f.ruleId] && (
                    <Link
                      href={`/simulator?scenario=${encodeURIComponent(RULE_TO_SIMULATOR_LAB[f.ruleId].scenarioId)}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-blue-500/40 text-blue-400 hover:bg-blue-500/10 transition"
                      title={RULE_TO_SIMULATOR_LAB[f.ruleId].label}
                    >
                      <FlaskConical className="w-3.5 h-3.5" />
                      Simulate →
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const text = `[${f.severity.toUpperCase()}] ${f.ruleId} — ${f.title}\nLocation: ${f.filePath}:${f.lineStart}\nEvidence:\n${f.evidence}\nFix: ${f.remediation}`;
                      navigator.clipboard?.writeText(text);
                      setCopiedId(f.id);
                      setTimeout(() => setCopiedId((cur) => (cur === f.id ? null : cur)), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border hover:opacity-85 transition"
                    title="Copy finding & remediation"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedId === f.id ? "Copied!" : "Copy Fix"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeReviewId === f.id) {
                        setActiveReviewId(null);
                      } else {
                        setActiveReviewId(f.id);
                        setReviewStatus(
                          f.latestReview && f.latestReview.status !== "unreviewed"
                            ? f.latestReview.status
                            : "reviewed"
                        );
                        setReviewNote(f.latestReview?.note ?? "");
                        setReviewError(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border hover:opacity-85 transition shrink-0"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    {f.latestReview ? "Update Review" : "Review / Dismiss"}
                  </button>
                </div>
              </div>

              <SolidityCode code={f.evidence} />

              <div className="grid md:grid-cols-3 gap-3 text-xs leading-relaxed">
                <div className="space-y-1">
                  <div className="font-semibold" style={{ color: "var(--qs-text)" }}>Why it matters</div>
                  <p style={{ color: "var(--qs-text-secondary)" }}>{renderSafeInlineText(f.explanation)}</p>
                </div>
                <div className="space-y-1">
                  <div className="font-semibold" style={{ color: "var(--qs-text)" }}>Potential impact</div>
                  <p style={{ color: "var(--qs-text-secondary)" }}>{renderSafeInlineText(f.impact)}</p>
                </div>
                <div className="space-y-1">
                  <div className="font-semibold" style={{ color: "var(--qs-text)" }}>Recommended action</div>
                  <p style={{ color: "var(--qs-text-secondary)" }}>{renderSafeInlineText(f.remediation)}</p>
                </div>
              </div>

              {f.references.length > 0 && (
                <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
                  {f.references.map((ref) => (
                    <a
                      key={ref.url}
                      href={ref.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-400 hover:underline inline-flex items-center gap-1"
                    >
                      {ref.label} <ExternalLink className="w-3 h-3" />
                    </a>
                  ))}
                </div>
              )}

              {f.latestReview && activeReviewId !== f.id && (
                <div
                  className="text-xs rounded-lg p-2.5 border"
                  style={{ backgroundColor: "var(--qs-surface-elevated)", color: "var(--qs-text-secondary)" }}
                >
                  <strong>Latest Review ({f.latestReview.status}):</strong>{" "}
                  {f.latestReview.note || "No note added."} ·{" "}
                  <span style={{ color: "var(--qs-text-muted)" }}>
                    Original scanner finding remains untouched.
                  </span>
                </div>
              )}

              {activeReviewId === f.id && (
                <div className="qs-card-elevated p-3.5 space-y-3">
                  <div className="text-xs font-semibold">
                    Record Review Decision (original automated evidence is preserved)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(["reviewed", "confirmed", "dismissed", "reopened"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setReviewStatus(st)}
                        className={`px-3 py-1 rounded-lg text-xs font-medium border capitalize ${
                          reviewStatus === st
                            ? "border-violet-500 bg-violet-500/20 text-violet-200"
                            : "hover:bg-white/5"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder={
                      reviewStatus === "dismissed"
                        ? "Required: explain why this finding is a false positive or accepted risk..."
                        : "Optional review note..."
                    }
                    rows={2}
                    maxLength={1000}
                    className="w-full px-3 py-2 rounded-lg text-xs border bg-transparent focus:outline-none focus:border-violet-500"
                  />
                  {reviewError && <p className="text-xs text-red-400">{reviewError}</p>}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={savingReview}
                      onClick={() => handleSaveReview(f.id)}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-50"
                    >
                      {savingReview ? "Saving..." : "Save Decision"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveReviewId(null)}
                      className="px-3 py-1.5 rounded-lg text-xs border"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
