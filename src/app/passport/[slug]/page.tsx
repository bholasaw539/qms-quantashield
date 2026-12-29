"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, BadgeCheck, Copy, Download, Loader2, Lock, Printer, ShieldCheck } from "lucide-react";
import type { PassportPayload } from "@/lib/reports";
import { InlineFormattedText } from "@/components/ui/InlineFormattedText";
import { ScorePill, SeverityBadge } from "@/components/ui/Badges";
import type { Severity } from "@/lib/analyzer/types";

interface LoadedReport {
  shareSlug: string;
  visibility: "public" | "private";
  integrityHash: string;
  createdAt: string;
  payload: PassportPayload;
}

export default function PassportDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") ?? "";

  const [token, setToken] = useState(initialToken);
  const [report, setReport] = useState<LoadedReport | null>(null);
  const [requiresToken, setRequiresToken] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);
  const [copiedBadge, setCopiedBadge] = useState(false);

  const load = useCallback(async (tok: string) => {
    setLoading(true);
    setError(null);
    setRequiresToken(false);
    try {
      const qs = tok ? `?token=${encodeURIComponent(tok)}` : "";
      const res = await fetch(`/api/reports/${slug}${qs}`, { cache: "no-store" });
      const data = await res.json();
      if (res.status === 403 && data?.requiresToken) {
        setRequiresToken(true);
        return;
      }
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setReport(data.report as LoadedReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Security Passport.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load(initialToken);
  }, [initialToken, load]);

  const downloadJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${report.shareSlug}.passport.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="qs-card p-12 flex items-center justify-center gap-2 text-sm" style={{ color: "var(--qs-text-muted)" }}>
        <Loader2 className="w-4 h-4 animate-spin" /> Loading Security Passport...
      </div>
    );
  }

  if (requiresToken) {
    return (
      <div className="max-w-md mx-auto qs-card p-6 space-y-4">
        <div className="flex items-center gap-2 text-amber-400 font-semibold">
          <Lock className="w-5 h-5" /> Private Security Passport
        </div>
        <p className="text-xs" style={{ color: "var(--qs-text-secondary)" }}>
          Enter the private access token to view <code>{slug}</code>.
        </p>
        <input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Access token"
          className="w-full px-3 py-2 rounded-lg text-sm font-mono border bg-transparent"
        />
        <button
          type="button"
          onClick={() => load(token)}
          className="w-full py-2 rounded-lg text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500"
        >
          Unlock Passport
        </button>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="max-w-md mx-auto qs-card p-8 text-center space-y-3">
        <p className="text-sm text-red-400">{error ?? "Not found."}</p>
        <Link href="/passport" className="text-sm text-blue-400 hover:underline">Back to Passports</Link>
      </div>
    );
  }

  const p = report.payload;
  const sarifHref = `/api/reports/${report.shareSlug}?format=sarif${token ? `&token=${encodeURIComponent(token)}` : ""}`;
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://qms-quantashield.vercel.app";
  const badgeMarkdown = `[![QuantaShield PQ](${origin}/api/badge/${report.shareSlug})](${origin}/passport/${report.shareSlug})`;

  return (
    <div className="space-y-6 print:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/passport" className="inline-flex items-center gap-1.5 text-xs text-blue-400 hover:underline">
          <ArrowLeft className="w-3.5 h-3.5" /> All Passports
        </Link>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border hover:opacity-85"
          >
            <Printer className="w-3.5 h-3.5" /> Print / Save PDF
          </button>
          <button
            type="button"
            onClick={downloadJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border hover:opacity-85"
          >
            <Download className="w-3.5 h-3.5" /> JSON
          </button>
          <a
            href={sarifHref}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border hover:opacity-85"
          >
            <Download className="w-3.5 h-3.5" /> SARIF v2.1.0
          </a>
        </div>
      </div>

      {/* Passport Sheet */}
      <div className="qs-card p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
          <div className="space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-violet-400">
              QMS QuantaShield · Automated Security Passport
            </div>
            <h1 className="text-2xl font-semibold">{p.scan.targetLabel}</h1>
            <div className="text-xs font-mono" style={{ color: "var(--qs-text-muted)" }}>
              Passport ID: {report.shareSlug} · Generated: {new Date(p.generatedAt).toLocaleString()}
            </div>
          </div>
          <ScorePill score={p.readiness.overallScore} />
        </div>

        <div className="rounded-lg p-3.5 border border-amber-500/35 bg-amber-500/10 flex items-start gap-2.5 text-xs">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span><strong>Important Disclaimer:</strong> {p.disclaimer}</span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="qs-card-elevated p-3">
            <div style={{ color: "var(--qs-text-muted)" }}>Network</div>
            <div className="font-semibold">{p.scan.network}{p.scan.chainId ? ` (${p.scan.chainId})` : ""}</div>
          </div>
          <div className="qs-card-elevated p-3">
            <div style={{ color: "var(--qs-text-muted)" }}>Versions</div>
            <div className="font-mono">v{p.scan.scannerVersion} / rules {p.scan.rulesVersion}</div>
          </div>
          <div className="qs-card-elevated p-3">
            <div style={{ color: "var(--qs-text-muted)" }}>Findings (C/H/M/L/I)</div>
            <div className="font-mono">
              {p.counts.critical}/{p.counts.high}/{p.counts.medium}/{p.counts.low}/{p.counts.info}
            </div>
          </div>
          <div className="qs-card-elevated p-3">
            <div style={{ color: "var(--qs-text-muted)" }}>Rating</div>
            <div className="font-semibold">{p.readiness.ratingLabel}</div>
          </div>
        </div>

        <div className="qs-card-elevated p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <strong>SHA-256 Integrity Hash:</strong>
            <code className="font-mono break-all text-[11px]">{report.integrityHash}</code>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(report.integrityHash);
              setCopiedHash(true);
              setTimeout(() => setCopiedHash(false), 1800);
            }}
            className="px-2.5 py-1 rounded border text-[11px] hover:opacity-80 print:hidden shrink-0"
          >
            {copiedHash ? "Copied!" : "Copy Hash"}
          </button>
        </div>

        {report.visibility === "public" && (
          <div className="qs-card-elevated p-3.5 text-xs space-y-2.5 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <BadgeCheck className="w-4 h-4 text-blue-400" />
                Embeddable README Status Badge
              </div>
              <img
                src={`/api/badge/${report.shareSlug}`}
                alt={`QuantaShield PQ badge for ${p.scan.targetLabel}`}
                height={22}
                className="h-[22px] w-auto"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <code
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded border font-mono text-[11px] truncate"
                style={{ backgroundColor: "var(--qs-code-bg)" }}
              >
                {badgeMarkdown}
              </code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(badgeMarkdown);
                  setCopiedBadge(true);
                  setTimeout(() => setCopiedBadge(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-[11px] font-medium hover:opacity-85 shrink-0"
              >
                <Copy className="w-3 h-3" />
                {copiedBadge ? "Copied!" : "Copy Markdown"}
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <h2 className="text-sm font-semibold">Category Scores</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
            {p.readiness.categories.map((c) => (
              <div key={c.category} className="qs-card-elevated p-3">
                <div className="font-medium leading-tight">{c.label}</div>
                <div className="text-lg font-semibold mt-1">{c.score ?? "N/A"}</div>
                <div className="text-[10px]" style={{ color: "var(--qs-text-muted)" }}>Weight {c.weight}%</div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold">Findings ({p.findings.length})</h2>
          {p.findings.length === 0 ? (
            <p className="text-xs" style={{ color: "var(--qs-text-muted)" }}>No findings recorded.</p>
          ) : (
            <div className="divide-y text-xs">
              {p.findings.map((f, i) => (
                <div key={`${f.fingerprint}-${i}`} className="py-2.5 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={f.severity as Severity} />
                    <span className="font-mono" style={{ color: "var(--qs-text-muted)" }}>{f.ruleId}</span>
                    <span className="font-semibold">{f.title}</span>
                    <span className="font-mono text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
                      ({f.filePath}:{f.lineStart})
                    </span>
                  </div>
                  <p style={{ color: "var(--qs-text-secondary)" }}>
                    <InlineFormattedText text={f.remediation} />
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="qs-card-elevated p-4 space-y-1.5 text-xs">
          <h2 className="text-sm font-semibold">Final Automated Assessment</h2>
          <p style={{ color: "var(--qs-text-secondary)" }}>
            Rating: <strong>{p.readiness.ratingLabel}</strong> ({p.readiness.overallScore === null ? "Insufficient Source Data" : `${p.readiness.overallScore}/100`}) · Cryptographic exposure:{" "}
            <code>{p.readiness.cryptoExposure}</code>.{" "}
            {p.counts.critical > 0 || p.counts.high > 0
              ? `Detected ${p.counts.critical} Critical and ${p.counts.high} High finding(s) — prioritize remediation and manual runtime testing before any deployment.`
              : "No Critical or High findings matched automated rules. Continue with manual review, runtime tests, and formal auditing for production deployments."}
          </p>
        </div>

        <div className="space-y-1.5 text-xs border-t pt-4" style={{ color: "var(--qs-text-muted)" }}>
          <div><strong>Methodology:</strong> {p.methodology}</div>
          <ul className="list-disc list-inside space-y-0.5">
            {p.limitations.map((l, i) => <li key={i}>{l}</li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}
