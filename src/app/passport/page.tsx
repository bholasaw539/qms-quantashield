"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Copy,
  FileCheck2,
  Loader2,
  Lock,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import type { ScanRecord } from "@/lib/analyzer/types";

interface ReportListItem {
  id: string;
  scanId: string;
  targetLabel: string;
  shareSlug: string;
  visibility: "public" | "private";
  integrityHash: string;
  createdAt: string;
}

export default function PassportListPage() {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [reports, setReports] = useState<ReportListItem[]>([]);
  const [scanId, setScanId] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [creating, setCreating] = useState(false);
  const [createdBanner, setCreatedBanner] = useState<{ sharePath: string; privateToken: string | null } | null>(null);
  const [verifySlug, setVerifySlug] = useState("");
  const [verifyHash, setVerifyHash] = useState("");
  const [verifyResult, setVerifyResult] = useState<{ verified: boolean; message: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [sRes, rRes] = await Promise.all([
        fetch("/api/scans", { cache: "no-store" }),
        fetch("/api/reports", { cache: "no-store" }),
      ]);
      const sData = await sRes.json();
      const rData = await rRes.json();
      const scanList = (sData.scans ?? []) as ScanRecord[];
      setScans(scanList);
      if (scanList.length > 0 && !scanId) setScanId(scanList[0].id);
      setReports((rData.reports ?? []) as ReportListItem[]);
    } catch {
      setError("Failed to load passports.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanId) return;
    setCreating(true);
    setError(null);
    setCreatedBanner(null);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scanId, visibility }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setCreatedBanner({ sharePath: data.report.sharePath, privateToken: data.privateToken });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate passport.");
    } finally {
      setCreating(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyResult(null);
    const res = await fetch("/api/reports/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        shareSlug: verifySlug.trim(),
        expectedHash: verifyHash.trim() || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setVerifyResult({ verified: false, message: data?.reason || data?.error || "Verification failed." });
    } else {
      setVerifyResult({
        verified: Boolean(data.verified),
        message: data.verified
          ? `Integrity VERIFIED — SHA-256 matches (${String(data.computedHash).slice(0, 16)}…).`
          : `Hash mismatch! Stored: ${String(data.storedIntegrityHash).slice(0, 16)}…`,
      });
    }
  };

  const handleDelete = async (slug: string) => {
    const res = await fetch(`/api/reports/${slug}`, { method: "DELETE" });
    if (res.ok) setReports((prev) => prev.filter((r) => r.shareSlug !== slug));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2.5">
          <FileCheck2 className="w-6 h-6 text-violet-400" />
          Contract Security Passports
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--qs-text-secondary)" }}>
          Create tamper-evident, shareable automated analysis reports with PDF print, JSON, SARIF v2.1.0, and SHA-256 integrity verification.
        </p>
      </div>

      {/* Create Passport */}
      <form onSubmit={handleCreate} className="qs-card p-5 space-y-4">
        <h2 className="text-sm font-semibold">Generate New Security Passport</h2>
        {loading ? (
          <div className="text-xs flex items-center gap-2" style={{ color: "var(--qs-text-muted)" }}>
            <Loader2 className="w-4 h-4 animate-spin" /> Loading scans...
          </div>
        ) : scans.length === 0 ? (
          <p className="text-xs" style={{ color: "var(--qs-text-secondary)" }}>
            No scans yet. <Link href="/scanner" className="text-blue-400 hover:underline">Run a scan first →</Link>
          </p>
        ) : (
          <div className="grid md:grid-cols-3 gap-3 items-end">
            <div className="md:col-span-2 space-y-1">
              <label className="text-xs" style={{ color: "var(--qs-text-muted)" }}>Source Scan</label>
              <select
                value={scanId}
                onChange={(e) => setScanId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm border"
                style={{ backgroundColor: "var(--qs-surface-elevated)", color: "var(--qs-text)" }}
              >
                {scans.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.targetLabel} ({s.overallScore ?? "N/A"}/100 · {s.counts.total} findings)
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs" style={{ color: "var(--qs-text-muted)" }}>Visibility</label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as "public" | "private")}
                className="w-full px-3 py-2 rounded-lg text-sm border"
                style={{ backgroundColor: "var(--qs-surface-elevated)", color: "var(--qs-text)" }}
              >
                <option value="public">Public share link</option>
                <option value="private">Private (token-protected)</option>
              </select>
            </div>
          </div>
        )}

        {error && <p className="text-xs text-red-400">{error}</p>}

        {createdBanner && (
          <div className="rounded-lg p-3.5 text-xs border border-emerald-500/35 bg-emerald-500/10 space-y-2">
            <div className="font-semibold text-emerald-400">Passport generated!</div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={createdBanner.sharePath} className="text-blue-400 underline font-mono break-all">
                {createdBanner.sharePath}
              </Link>
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(`${window.location.origin}${createdBanner.sharePath}`)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px]"
              >
                <Copy className="w-3 h-3" /> Copy Link
              </button>
            </div>
            {createdBanner.privateToken && (
              <p className="text-amber-300">
                Save this private link now — the raw token is stored hashed (SHA-256) and will NOT be shown again.
              </p>
            )}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={creating || scans.length === 0}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-90 disabled:opacity-50"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileCheck2 className="w-4 h-4" />}
            Generate Passport
          </button>
        </div>
      </form>

      {/* Integrity Hash Verifier */}
      <form onSubmit={handleVerify} className="qs-card p-5 space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          Verify Passport Integrity Hash
        </h2>
        <div className="grid md:grid-cols-3 gap-3">
          <input
            type="text"
            value={verifySlug}
            onChange={(e) => setVerifySlug(e.target.value)}
            placeholder="Passport ID (e.g., qs-abc123...)"
            className="px-3 py-2 rounded-lg text-xs font-mono border bg-transparent"
            required
          />
          <input
            type="text"
            value={verifyHash}
            onChange={(e) => setVerifyHash(e.target.value)}
            placeholder="Expected SHA-256 hash (optional)"
            className="px-3 py-2 rounded-lg text-xs font-mono border bg-transparent md:col-span-2"
          />
        </div>
        <button type="submit" className="px-4 py-1.5 rounded-lg text-xs font-semibold border hover:opacity-85">
          Verify SHA-256
        </button>
        {verifyResult && (
          <div className={`text-xs flex items-center gap-2 ${verifyResult.verified ? "text-emerald-400" : "text-red-400"}`}>
            {verifyResult.verified ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
            {verifyResult.message}
          </div>
        )}
      </form>

      {/* List */}
      <div className="qs-card p-5 space-y-3">
        <h2 className="text-sm font-semibold">Generated Passports ({reports.length})</h2>
        {reports.length === 0 ? (
          <p className="text-xs" style={{ color: "var(--qs-text-muted)" }}>No Security Passports generated yet.</p>
        ) : (
          <div className="divide-y text-xs">
            {reports.map((r) => (
              <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Link href={`/passport/${r.shareSlug}`} className="font-semibold text-blue-400 hover:underline">
                      {r.targetLabel} ({r.shareSlug})
                    </Link>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] border">
                      {r.visibility === "private" && <Lock className="w-2.5 h-2.5" />}
                      {r.visibility}
                    </span>
                  </div>
                  <div className="font-mono text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
                    SHA-256: {r.integrityHash.slice(0, 20)}… · {new Date(r.createdAt).toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(r.shareSlug)}
                  className="text-red-400 hover:opacity-80 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
