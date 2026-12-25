"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Download, GitCompareArrows, Loader2 } from "lucide-react";
import type { ScanRecord } from "@/lib/analyzer/types";
import type { ScanDiffResult } from "@/lib/compare";
import { SeverityBadge } from "@/components/ui/Badges";

export default function ComparePage() {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [baseId, setBaseId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [diff, setDiff] = useState<ScanDiffResult | null>(null);
  const [loadingScans, setLoadingScans] = useState(true);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/scans", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        const list = (data.scans ?? []) as ScanRecord[];
        setScans(list);
        if (list.length >= 2) {
          setBaseId(list[1].id);
          setTargetId(list[0].id);
        } else if (list.length === 1) {
          setBaseId(list[0].id);
        }
      })
      .catch(() => setError("Failed to load scan list."))
      .finally(() => setLoadingScans(false));
  }, []);

  const runCompare = async () => {
    if (!baseId || !targetId) return;
    setComparing(true);
    setError(null);
    setDiff(null);
    try {
      const res = await fetch(
        `/api/compare?base=${encodeURIComponent(baseId)}&target=${encodeURIComponent(targetId)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setDiff(data.diff as ScanDiffResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Comparison failed.");
    } finally {
      setComparing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2.5">
          <GitCompareArrows className="w-6 h-6 text-violet-400" />
          Scan Comparison
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--qs-text-secondary)" }}>
          Compare two reproducible scans by finding fingerprint to track new, resolved, and changed-severity findings.
        </p>
      </div>

      {loadingScans ? (
        <div className="qs-card p-10 flex items-center justify-center gap-2 text-sm" style={{ color: "var(--qs-text-muted)" }}>
          <Loader2 className="w-4 h-4 animate-spin" /> Loading scans...
        </div>
      ) : scans.length < 2 ? (
        <div className="qs-card p-10 text-center space-y-3">
          <p className="text-sm" style={{ color: "var(--qs-text-secondary)" }}>
            You need at least <strong>2 stored scans</strong> to run a comparison.
          </p>
          <Link href="/scanner" className="text-sm text-blue-400 hover:underline">
            Run another scan in Contract Scanner →
          </Link>
        </div>
      ) : (
        <div className="qs-card p-5 space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="baseScan" className="text-xs font-medium" style={{ color: "var(--qs-text-muted)" }}>
                Baseline Scan (A)
              </label>
              <select
                id="baseScan"
                value={baseId}
                onChange={(e) => setBaseId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm border"
                style={{ backgroundColor: "var(--qs-surface-elevated)", color: "var(--qs-text)" }}
              >
                {scans.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.targetLabel} — {new Date(s.createdAt).toLocaleString()}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="targetScan" className="text-xs font-medium" style={{ color: "var(--qs-text-muted)" }}>
                Target Scan (B)
              </label>
              <select
                id="targetScan"
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm border"
                style={{ backgroundColor: "var(--qs-surface-elevated)", color: "var(--qs-text)" }}
              >
                {scans.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.targetLabel} — {new Date(s.createdAt).toLocaleString()}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <div className="rounded-lg px-3.5 py-2 text-xs border border-red-500/35 bg-red-500/10 text-red-300">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={runCompare}
            disabled={comparing}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-90 disabled:opacity-60"
          >
            {comparing ? <Loader2 className="w-4 h-4 animate-spin" /> : <GitCompareArrows className="w-4 h-4" />}
            Compare Scans
          </button>
        </div>
      )}

      {diff && (
        <div className="space-y-4">
          {!diff.comparable && (
            <div className="qs-card p-4 border-amber-500/35 space-y-1 text-xs">
              <div className="font-semibold text-amber-400 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" /> Comparability Warning
              </div>
              <ul className="list-disc list-inside" style={{ color: "var(--qs-text-secondary)" }}>
                {diff.comparabilityWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                const blob = new Blob([JSON.stringify(diff, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `quantashield-compare-${diff.baseScan.id.slice(0, 6)}-vs-${diff.targetScan.id.slice(0, 6)}.json`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium border hover:opacity-85"
            >
              <Download className="w-3.5 h-3.5" /> Export Comparison JSON
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="qs-card p-4">
              <div className="text-xs" style={{ color: "var(--qs-text-muted)" }}>PQ Score Delta (B − A)</div>
              <div
                className={`text-2xl font-semibold tabular-nums ${
                  diff.scoreDelta === null
                    ? ""
                    : diff.scoreDelta > 0
                      ? "text-emerald-400"
                      : diff.scoreDelta < 0
                        ? "text-red-400"
                        : ""
                }`}
              >
                {diff.scoreDelta === null ? "N/A" : `${diff.scoreDelta > 0 ? "+" : ""}${diff.scoreDelta}`}
              </div>
            </div>
            <div className="qs-card p-4">
              <div className="text-xs" style={{ color: "var(--qs-text-muted)" }}>New in B</div>
              <div className="text-2xl font-semibold text-orange-400 tabular-nums">{diff.newFindings.length}</div>
            </div>
            <div className="qs-card p-4">
              <div className="text-xs" style={{ color: "var(--qs-text-muted)" }}>Resolved vs A</div>
              <div className="text-2xl font-semibold text-emerald-400 tabular-nums">{diff.resolvedFindings.length}</div>
            </div>
            <div className="qs-card p-4">
              <div className="text-xs" style={{ color: "var(--qs-text-muted)" }}>Unchanged</div>
              <div className="text-2xl font-semibold tabular-nums">{diff.unchangedCount}</div>
            </div>
          </div>

          <div className="qs-card p-5 space-y-2.5 text-xs">
            <h2 className="text-sm font-semibold">Category Score Deltas</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {diff.categoryDeltas.map((c) => (
                <div key={c.category} className="qs-card-elevated p-3 space-y-1">
                  <div className="font-medium leading-tight">{c.label}</div>
                  <div style={{ color: "var(--qs-text-muted)" }}>
                    {c.baseScore ?? "N/A"} → {c.targetScore ?? "N/A"}{" "}
                    {c.delta !== null && (
                      <strong className={c.delta > 0 ? "text-emerald-400" : c.delta < 0 ? "text-red-400" : ""}>
                        ({c.delta > 0 ? "+" : ""}{c.delta})
                      </strong>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <div className="qs-card p-5 space-y-3">
              <h2 className="text-sm font-semibold text-orange-400">New Findings ({diff.newFindings.length})</h2>
              {diff.newFindings.length === 0 ? (
                <p className="text-xs" style={{ color: "var(--qs-text-muted)" }}>None.</p>
              ) : (
                <div className="divide-y text-xs">
                  {diff.newFindings.map((f) => (
                    <div key={f.id} className="py-2 flex items-center gap-2">
                      <SeverityBadge severity={f.severity} />
                      <span className="font-mono" style={{ color: "var(--qs-text-muted)" }}>{f.ruleId}</span>
                      <span className="truncate">{f.title}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="qs-card p-5 space-y-3">
              <h2 className="text-sm font-semibold text-emerald-400">Resolved Findings ({diff.resolvedFindings.length})</h2>
              {diff.resolvedFindings.length === 0 ? (
                <p className="text-xs" style={{ color: "var(--qs-text-muted)" }}>None.</p>
              ) : (
                <div className="divide-y text-xs">
                  {diff.resolvedFindings.map((f) => (
                    <div key={f.id} className="py-2 flex items-center gap-2">
                      <SeverityBadge severity={f.severity} />
                      <span className="font-mono" style={{ color: "var(--qs-text-muted)" }}>{f.ruleId}</span>
                      <span className="truncate">{f.title}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
