"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, ScanSearch, Search, Trash2 } from "lucide-react";
import type { ScanRecord } from "@/lib/analyzer/types";
import { ScorePill } from "@/components/ui/Badges";

export default function HistoryPage() {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<"all" | "paste" | "upload" | "address">("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/scans", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setScans(data.scans ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load scan history.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDelete = async (id: string, label: string) => {
    if (!window.confirm(`Permanently delete scan "${label}" and all its stored findings/files?`)) return;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/scans/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setScans((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete scan.");
    } finally {
      setDeletingId(null);
    }
  };

  const filtered = scans.filter((s) => {
    if (sourceFilter !== "all" && s.sourceType !== sourceFilter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      s.targetLabel.toLowerCase().includes(q) ||
      (s.contractAddress ?? "").toLowerCase().includes(q) ||
      s.sourceType.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Scan History</h1>
          <p className="text-sm mt-1" style={{ color: "var(--qs-text-secondary)" }}>
            Reproducible scan records stored locally in SQLite with SHA-256 source fingerprints.
          </p>
        </div>
        <Link
          href="/scanner"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-90 transition shrink-0"
        >
          <ScanSearch className="w-4 h-4" />
          New Scan
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-2.5" style={{ color: "var(--qs-text-muted)" }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search label, address, or type..."
            className="w-full pl-9 pr-3 py-2 rounded-lg text-sm border bg-transparent focus:outline-none focus:border-violet-500"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["all", "paste", "upload", "address"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setSourceFilter(mode)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border capitalize transition ${
                sourceFilter === mode ? "border-violet-500 bg-violet-500/15" : "hover:bg-slate-500/10"
              }`}
              style={{ color: sourceFilter === mode ? "var(--qs-active-text)" : "var(--qs-text-secondary)" }}
            >
              {mode === "address" ? "QMS Address" : mode}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg px-3.5 py-2 text-xs border border-red-500/35 bg-red-500/10 text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="qs-card p-10 flex items-center justify-center gap-2 text-sm" style={{ color: "var(--qs-text-muted)" }}>
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading scan history...
        </div>
      ) : filtered.length === 0 ? (
        <div className="qs-card p-10 text-center text-sm" style={{ color: "var(--qs-text-muted)" }}>
          {scans.length === 0 ? "No scans recorded yet." : "No scans match your search filter."}
        </div>
      ) : (
        <div className="qs-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b" style={{ color: "var(--qs-text-muted)" }}>
                <th className="py-3 px-4 font-medium">Target</th>
                <th className="py-3 px-3 font-medium">Mode</th>
                <th className="py-3 px-3 font-medium">Network</th>
                <th className="py-3 px-3 font-medium">Findings (C/H/M/L/I)</th>
                <th className="py-3 px-3 font-medium">PQ Score</th>
                <th className="py-3 px-3 font-medium">Created</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map((scan) => (
                <tr key={scan.id} className="hover:bg-white/[0.02]">
                  <td className="py-3 px-4">
                    <Link href={`/scans/${scan.id}`} className="font-semibold text-blue-300 hover:underline">
                      {scan.targetLabel}
                    </Link>
                    {scan.contractAddress && (
                      <div className="font-mono text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
                        {scan.contractAddress}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 uppercase text-[10px]" style={{ color: "var(--qs-text-muted)" }}>
                    {scan.sourceType}
                  </td>
                  <td className="py-3 px-3" style={{ color: "var(--qs-text-secondary)" }}>
                    {scan.network === "qms-testnet" ? "QMS Testnet (19480)" : "Local"}
                  </td>
                  <td className="py-3 px-3 tabular-nums" style={{ color: "var(--qs-text-secondary)" }}>
                    <span className="text-red-400">{scan.counts.critical}</span>/
                    <span className="text-orange-400">{scan.counts.high}</span>/
                    <span className="text-amber-400">{scan.counts.medium}</span>/
                    <span className="text-sky-400">{scan.counts.low}</span>/
                    <span className="text-slate-400">{scan.counts.info}</span>
                  </td>
                  <td className="py-3 px-3">
                    <ScorePill score={scan.overallScore} />
                  </td>
                  <td className="py-3 px-3 tabular-nums" style={{ color: "var(--qs-text-muted)" }}>
                    {new Date(scan.createdAt).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      disabled={deletingId === scan.id}
                      onClick={() => handleDelete(scan.id, scan.targetLabel)}
                      className="inline-flex items-center gap-1 text-red-400 hover:opacity-80 disabled:opacity-40"
                      title="Delete scan"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
