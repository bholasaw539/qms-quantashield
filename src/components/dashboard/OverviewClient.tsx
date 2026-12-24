"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  History,
  Loader2,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardSummary } from "@/lib/db";
import type { QmsNetworkStatus } from "@/lib/qms/client";
import { ScorePill, SeverityBadge } from "@/components/ui/Badges";

export function OverviewClient({ initialSummary }: { initialSummary: DashboardSummary }) {
  const [summary, setSummary] = useState<DashboardSummary>(initialSummary);
  const [netStatus, setNetStatus] = useState<QmsNetworkStatus | null>(null);
  const [netLoading, setNetLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadNetworkStatus = useCallback(async () => {
    setNetLoading(true);
    try {
      const res = await fetch("/api/qms/status", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as QmsNetworkStatus;
      setNetStatus(data);
    } catch {
      setNetStatus(null);
    } finally {
      setNetLoading(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const [sumRes] = await Promise.all([
        fetch("/api/scans?summary=1", { cache: "no-store" }),
        loadNetworkStatus(),
      ]);
      if (sumRes.ok) {
        setSummary((await sumRes.json()) as DashboardSummary);
      }
    } finally {
      setRefreshing(false);
    }
  }, [loadNetworkStatus]);

  useEffect(() => {
    loadNetworkStatus();
  }, [loadNetworkStatus]);

  const chartData = [
    { name: "Critical", value: summary.severityTotals.critical, color: "#EF4444" },
    { name: "High", value: summary.severityTotals.high, color: "#F97316" },
    { name: "Medium", value: summary.severityTotals.medium, color: "#EAB308" },
    { name: "Low", value: summary.severityTotals.low, color: "#38BDF8" },
    { name: "Info", value: summary.severityTotals.info, color: "#94A3B8" },
  ];
  const hasAnyFindings = chartData.some((d) => d.value > 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Security Overview</h1>
          <p className="text-sm mt-1" style={{ color: "var(--qs-text-secondary)" }}>
            Real metrics computed exclusively from your stored scans and live QMS Testnet probes.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={refreshAll}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border hover:opacity-85 transition disabled:opacity-50"
            style={{ color: "var(--qs-text-secondary)" }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <Link
            href="/scanner"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-90 transition"
          >
            <ScanSearch className="w-4 h-4" />
            New Scan
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <StatCard label="Total Scans" value={String(summary.totalScans)} sub="Stored locally" />
        <StatCard
          label="Critical"
          value={String(summary.severityTotals.critical)}
          accent="text-red-400"
          sub="Confirmed / potential"
        />
        <StatCard
          label="High"
          value={String(summary.severityTotals.high)}
          accent="text-orange-400"
          sub="Review promptly"
        />
        <StatCard
          label="Medium / Low"
          value={`${summary.severityTotals.medium} / ${summary.severityTotals.low}`}
          accent="text-amber-400"
          sub="Migration & hygiene"
        />
        <StatCard
          label="Avg PQ Readiness"
          value={summary.averageReadinessScore === null ? "N/A" : `${summary.averageReadinessScore}/100`}
          accent="text-blue-400"
          sub={
            summary.assessedScansCount > 0
              ? `${summary.assessedScansCount} assessed scan(s)`
              : "No assessed scans yet"
          }
          className="col-span-2 lg:col-span-1"
        />
      </div>

      {/* QMS Testnet Live Connectivity */}
      <div className="qs-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-400" />
            <h2 className="text-sm font-semibold">QMS Testnet Live Connectivity</h2>
            <span className="text-[11px] font-mono" style={{ color: "var(--qs-text-muted)" }}>
              Chain ID 19480
            </span>
          </div>
          {netLoading ? (
            <span className="inline-flex items-center gap-1.5 text-xs" style={{ color: "var(--qs-text-muted)" }}>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Probing live endpoints...
            </span>
          ) : netStatus?.rpc.ok && netStatus?.explorer.ok ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <CheckCircle2 className="w-3.5 h-3.5" />
              RPC & Explorer Online
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/15 text-amber-400 border border-amber-500/30">
              <AlertTriangle className="w-3.5 h-3.5" />
              {netStatus ? "Degraded / Partial" : "Unavailable"}
            </span>
          )}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="qs-card-elevated p-3 space-y-1">
            <div style={{ color: "var(--qs-text-muted)" }}>RPC Status</div>
            <div className="font-semibold flex items-center gap-1.5">
              {netStatus?.rpc.ok ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>
                    Block #{netStatus.rpc.blockNumber?.toLocaleString() ?? "—"}
                  </span>
                </>
              ) : (
                <>
                  <XCircle className="w-3.5 h-3.5 text-red-400" />
                  <span>{netLoading ? "Checking..." : "Unreachable"}</span>
                </>
              )}
            </div>
            <div className="truncate font-mono text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
              {netStatus?.rpc.ok
                ? `chainId ${netStatus.rpc.chainId} · ${netStatus.rpc.latencyMs}ms`
                : netStatus?.rpc.error ?? "rpc.testnet.qms.finance"}
            </div>
          </div>

          <div className="qs-card-elevated p-3 space-y-1">
            <div style={{ color: "var(--qs-text-muted)" }}>Finalized Block</div>
            <div className="font-semibold tabular-nums">
              {netStatus?.explorer.ok && netStatus.explorer.finalizedBlockNumber !== null
                ? `#${netStatus.explorer.finalizedBlockNumber.toLocaleString()}`
                : netLoading
                  ? "Checking..."
                  : "Unavailable"}
            </div>
            <div className="text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
              Hybrid ML-DSA-44 + Ed25519 finality
            </div>
          </div>

          <div className="qs-card-elevated p-3 space-y-1">
            <div style={{ color: "var(--qs-text-muted)" }}>Avg Block Time</div>
            <div className="font-semibold tabular-nums">
              {netStatus?.explorer.ok && netStatus.explorer.averageBlockTimeMs !== null
                ? `${(netStatus.explorer.averageBlockTimeMs / 1000).toFixed(2)} s`
                : netLoading
                  ? "Checking..."
                  : "—"}
            </div>
            <div className="text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
              Target: 10.0 s (PoUW Casimir)
            </div>
          </div>

          <div className="qs-card-elevated p-3 space-y-1">
            <div style={{ color: "var(--qs-text-muted)" }}>EVM User Signatures</div>
            <div className="font-semibold text-amber-300">ECDSA (secp256k1)</div>
            <div className="text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
              PQ smart accounts are roadmap only
            </div>
          </div>
        </div>
      </div>

      {/* Empty State OR Real Charts & Lists */}
      {summary.totalScans === 0 ? (
        <div className="qs-card p-8 sm:p-10 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl flex items-center justify-center bg-violet-500/15 border border-violet-500/30 text-violet-300">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-lg font-semibold">No smart contract scans yet</h2>
            <p className="text-sm" style={{ color: "var(--qs-text-secondary)" }}>
              Scan pasted Solidity code, upload <code>.sol</code> files, or inspect a verified QMS Testnet contract address to populate your security dashboard.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              href="/scanner"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-90 transition"
            >
              <ScanSearch className="w-4 h-4" />
              Run Your First Scan
            </Link>
            <Link
              href="/readiness"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border hover:opacity-85 transition"
              style={{ color: "var(--qs-text-secondary)" }}
            >
              Read Scoring Methodology
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid lg:grid-cols-5 gap-5">
          {/* Findings Severity Chart */}
          <div className="qs-card p-5 lg:col-span-2 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Findings by Severity</h2>
              <span className="text-xs" style={{ color: "var(--qs-text-muted)" }}>
                All stored scans
              </span>
            </div>
            {hasAnyFindings ? (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: "#94a3b8", fontSize: 12 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      cursor={{ fill: "rgba(148, 163, 184, 0.08)" }}
                      contentStyle={{
                        backgroundColor: "#11151e",
                        border: "1px solid #232a3b",
                        borderRadius: "8px",
                        fontSize: "12px",
                        color: "#f1f5f9",
                      }}
                    />
                    <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                      {chartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-56 flex items-center justify-center text-sm" style={{ color: "var(--qs-text-muted)" }}>
                Zero findings recorded across your scans.
              </div>
            )}
          </div>

          {/* Recent Scans */}
          <div className="qs-card p-5 lg:col-span-3 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <History className="w-4 h-4 text-violet-400" />
                Recent Scans
              </h2>
              <Link href="/history" className="text-xs text-blue-400 hover:underline inline-flex items-center gap-1">
                View all <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b" style={{ color: "var(--qs-text-muted)" }}>
                    <th className="py-2 pr-3 font-medium">Target</th>
                    <th className="py-2 pr-3 font-medium">Source</th>
                    <th className="py-2 pr-3 font-medium">Findings</th>
                    <th className="py-2 pr-3 font-medium">PQ Score</th>
                    <th className="py-2 font-medium text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {summary.recentScans.map((scan) => (
                    <tr key={scan.id} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 pr-3">
                        <Link href={`/scans/${scan.id}`} className="font-medium text-blue-300 hover:underline">
                          {scan.targetLabel}
                        </Link>
                      </td>
                      <td className="py-2.5 pr-3 uppercase text-[10px]" style={{ color: "var(--qs-text-muted)" }}>
                        {scan.sourceType}
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums" style={{ color: "var(--qs-text-secondary)" }}>
                        {scan.counts.total}
                      </td>
                      <td className="py-2.5 pr-3">
                        <ScorePill score={scan.overallScore} />
                      </td>
                      <td className="py-2.5 text-right tabular-nums" style={{ color: "var(--qs-text-muted)" }}>
                        {new Date(scan.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent Findings */}
          <div className="qs-card p-5 lg:col-span-5 space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-orange-400" />
              Recent Security & Readiness Findings
            </h2>
            {summary.recentFindings.length === 0 ? (
              <p className="text-sm py-3" style={{ color: "var(--qs-text-muted)" }}>
                No findings detected yet in recent scans.
              </p>
            ) : (
              <div className="divide-y">
                {summary.recentFindings.map((f) => (
                  <Link
                    key={f.id}
                    href={`/scans/${f.scanId}`}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-white/[0.02] px-1 rounded transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SeverityBadge severity={f.severity} />
                      <span className="font-mono text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
                        {f.ruleId}
                      </span>
                      <span className="text-sm truncate">{f.title}</span>
                    </div>
                    <span className="text-xs truncate" style={{ color: "var(--qs-text-muted)" }}>
                      {f.targetLabel} · {f.filePath}:{f.lineStart}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Tools */}
      <div className="grid sm:grid-cols-3 gap-3.5">
        <QuickToolCard
          href="/scanner"
          title="Smart Contract Scanner"
          desc="Paste Solidity, upload .sol files, or fetch verified QMS Testnet contracts."
        />
        <QuickToolCard
          href="/readiness"
          title="PQ Readiness Analyzer"
          desc="Understand how the 5 categories are weighted and why ECDSA ≠ instant bug."
        />
        <QuickToolCard
          href="/history"
          title="Scan History & Reviews"
          desc="Inspect past reports, manage false positives, or delete stored scan data."
        />
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  accent,
  className = "",
}: {
  label: string;
  value: string;
  sub: string;
  accent?: string;
  className?: string;
}) {
  return (
    <div className={`qs-card p-4 space-y-1 ${className}`}>
      <div className="text-xs font-medium" style={{ color: "var(--qs-text-muted)" }}>
        {label}
      </div>
      <div className={`text-2xl font-semibold tracking-tight tabular-nums ${accent ?? ""}`}>
        {value}
      </div>
      <div className="text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
        {sub}
      </div>
    </div>
  );
}

function QuickToolCard({ href, title, desc }: { href: string; title: string; desc: string }) {
  return (
    <Link
      href={href}
      className="qs-card p-4 hover:border-violet-500/45 transition group flex flex-col justify-between gap-2"
    >
      <div className="space-y-1">
        <div className="text-sm font-semibold group-hover:text-blue-300 transition flex items-center justify-between">
          <span>{title}</span>
          <ArrowRight className="w-4 h-4 opacity-50 group-hover:translate-x-0.5 transition" />
        </div>
        <p className="text-xs leading-relaxed" style={{ color: "var(--qs-text-secondary)" }}>
          {desc}
        </p>
      </div>
    </Link>
  );
}
