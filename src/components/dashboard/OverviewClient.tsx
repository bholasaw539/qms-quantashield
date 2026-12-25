"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  FlaskConical,
  History,
  Layers,
  Loader2,
  PackageSearch,
  RefreshCw,
  Route,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardSummary } from "@/lib/db";
import type { QmsNetworkStatus } from "@/lib/qms/client";
import { ScorePill, SeverityBadge } from "@/components/ui/Badges";

const FEATURE_CARDS = [
  {
    href: "/scanner",
    title: "Smart Contract Scanner",
    desc: "Paste Solidity, upload .sol files, or fetch verified QMS Testnet contracts.",
    icon: ScanSearch,
    tint: "var(--qs-tint-blue)",
    iconCls: "text-blue-500 bg-blue-500/15 border-blue-500/25",
  },
  {
    href: "/readiness",
    title: "PQ Readiness Analyzer",
    desc: "Understand how the 5 categories are weighted and why ECDSA ≠ instant bug.",
    icon: ShieldCheck,
    tint: "var(--qs-tint-purple)",
    iconCls: "text-violet-500 bg-violet-500/15 border-violet-500/25",
  },
  {
    href: "/migration",
    title: "PQ Migration Assistant",
    desc: "Turn scan findings into NIST FIPS 203/204/205 migration checklists.",
    icon: Route,
    tint: "var(--qs-tint-emerald)",
    iconCls: "text-emerald-500 bg-emerald-500/15 border-emerald-500/25",
  },
  {
    href: "/libraries",
    title: "Crypto Library Analyzer",
    desc: "Parse package.json, lockfiles, Foundry configs, and optional OSV advisories.",
    icon: PackageSearch,
    tint: "var(--qs-tint-amber)",
    iconCls: "text-amber-500 bg-amber-500/15 border-amber-500/25",
  },
  {
    href: "/passport",
    title: "Security Passport",
    desc: "Shareable reports with SHA-256 integrity hash, PDF print, JSON & SARIF.",
    icon: FileCheck2,
    tint: "var(--qs-tint-cyan)",
    iconCls: "text-sky-500 bg-sky-500/15 border-sky-500/25",
  },
  {
    href: "/simulator",
    title: "Attack Simulator",
    desc: "Explore 5 isolated educational labs comparing vulnerable vs safe patterns.",
    icon: FlaskConical,
    tint: "var(--qs-tint-rose)",
    iconCls: "text-rose-500 bg-rose-500/15 border-rose-500/25",
  },
];

const FAQ_ITEMS = [
  {
    q: "Are ordinary EVM transactions on QMS already quantum-safe?",
    a: "No. QMS v1 secures block finality using hybrid ML-DSA-44 (NIST FIPS 204) + Ed25519 signatures, while user EVM transactions still use standard Ethereum ECDSA (secp256k1). Post-quantum smart accounts remain on the roadmap.",
  },
  {
    q: "Does QuantaShield execute uploaded Solidity code or require a wallet?",
    a: "Never. Uploaded Solidity code is parsed statically as untrusted text into an AST — zero code execution, no wallet connection, no private keys, and no seed phrases ever requested.",
  },
  {
    q: "Does a high PQ Readiness Score mean a contract is audited or quantum-safe?",
    a: "No. A high score reflects fewer detected migration blockers based on automated static checks. Unverified bytecode-only addresses are marked N/A rather than guessed, and automated scans never replace formal audits.",
  },
  {
    q: "Is QMS QuantaShield officially developed or endorsed by QMS Network?",
    a: "No. QMS QuantaShield is an independent builder project using verified public QMS documentation, RPC endpoints, and Blockscout Explorer APIs.",
  },
];

export function OverviewClient({ initialSummary }: { initialSummary: DashboardSummary }) {
  const [summary, setSummary] = useState<DashboardSummary>(initialSummary);
  const [netStatus, setNetStatus] = useState<QmsNetworkStatus | null>(null);
  const [netLoading, setNetLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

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
    <div className="space-y-8">
      {/* 1. Hero Section (inspired by crisp atmospheric SaaS hero banner) */}
      <section className="qs-hero-panel px-6 py-9 sm:px-10 sm:py-11 text-center space-y-5 relative overflow-hidden">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold border border-blue-500/30 bg-blue-500/10" style={{ color: "var(--qs-accent-text)" }}>
          <ShieldCheck className="w-3.5 h-3.5" />
          QMS Testnet · Chain ID 19480
        </div>

        <div className="max-w-2xl mx-auto space-y-3">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight">
            Security Overview
          </h1>
          <p className="text-sm sm:text-base leading-relaxed" style={{ color: "var(--qs-text-secondary)" }}>
            Real metrics computed exclusively from your stored scans and live QMS Testnet probes.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Link
            href="/scanner"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 shadow-lg shadow-blue-600/20 hover:opacity-95 transition"
          >
            <ScanSearch className="w-4 h-4" />
            New Scan
          </Link>
          <button
            type="button"
            onClick={refreshAll}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium border hover:opacity-85 transition disabled:opacity-50"
            style={{ backgroundColor: "var(--qs-surface)", color: "var(--qs-text)" }}
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </section>

      {/* 2. KPI Strip (airy rounded cards) */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard label="Total Scans" value={String(summary.totalScans)} sub="Stored locally" />
        <StatCard
          label="Critical"
          value={String(summary.severityTotals.critical)}
          accent="text-red-500"
          sub="Confirmed / potential"
        />
        <StatCard
          label="High"
          value={String(summary.severityTotals.high)}
          accent="text-orange-500"
          sub="Review promptly"
        />
        <StatCard
          label="Medium / Low"
          value={`${summary.severityTotals.medium} / ${summary.severityTotals.low}`}
          accent="text-amber-500"
          sub="Migration & hygiene"
        />
        <StatCard
          label="Avg PQ Readiness"
          value={summary.averageReadinessScore === null ? "N/A" : `${summary.averageReadinessScore}/100`}
          accent="text-blue-500"
          sub={
            summary.assessedScansCount > 0
              ? `${summary.assessedScansCount} assessed scan(s)`
              : "No assessed scans yet"
          }
          className="col-span-2 lg:col-span-1"
        />
      </section>

      {/* 3. Focal Elevated Dark Panel: QMS Testnet Live Connectivity */}
      <section className="qs-focal-panel p-6 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center">
              <Activity className="w-4 h-4 text-blue-300" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">QMS Testnet Live Connectivity</h2>
              <p className="text-xs text-slate-300/80 font-mono">
                Chain ID 19480 · rpc.testnet.qms.finance · testnet.qmsscan.io
              </p>
            </div>
          </div>

          {netLoading ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Probing live endpoints...
            </span>
          ) : netStatus?.rpc.ok && netStatus?.explorer.ok ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/35">
              <CheckCircle2 className="w-3.5 h-3.5" />
              RPC & Explorer Online
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-400/35">
              <AlertTriangle className="w-3.5 h-3.5" />
              {netStatus ? "Degraded / Partial" : "Unavailable"}
            </span>
          )}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
          <div className="rounded-xl p-4 bg-white/[0.06] border border-white/10 space-y-1">
            <div className="text-slate-300/75">RPC Status</div>
            <div className="text-sm font-semibold text-white flex items-center gap-1.5">
              {netStatus?.rpc.ok ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Block #{netStatus.rpc.blockNumber?.toLocaleString() ?? "—"}</span>
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4 text-red-400" />
                  <span>{netLoading ? "Checking..." : "Unreachable"}</span>
                </>
              )}
            </div>
            <div className="truncate font-mono text-[11px] text-slate-300/70">
              {netStatus?.rpc.ok
                ? `chainId ${netStatus.rpc.chainId} · ${netStatus.rpc.latencyMs}ms`
                : netStatus?.rpc.error ?? "rpc.testnet.qms.finance"}
            </div>
          </div>

          <div className="rounded-xl p-4 bg-white/[0.06] border border-white/10 space-y-1">
            <div className="text-slate-300/75">Finalized Block</div>
            <div className="text-sm font-semibold text-white tabular-nums">
              {netStatus?.explorer.ok && netStatus.explorer.finalizedBlockNumber !== null
                ? `#${netStatus.explorer.finalizedBlockNumber.toLocaleString()}`
                : netLoading
                  ? "Checking..."
                  : "Unavailable"}
            </div>
            <div className="text-[11px] text-slate-300/70">Hybrid ML-DSA-44 + Ed25519 finality</div>
          </div>

          <div className="rounded-xl p-4 bg-white/[0.06] border border-white/10 space-y-1">
            <div className="text-slate-300/75">Avg Block Time</div>
            <div className="text-sm font-semibold text-white tabular-nums">
              {netStatus?.explorer.ok && netStatus.explorer.averageBlockTimeMs !== null
                ? `${(netStatus.explorer.averageBlockTimeMs / 1000).toFixed(2)} s`
                : netLoading
                  ? "Checking..."
                  : "—"}
            </div>
            <div className="text-[11px] text-slate-300/70">Target: 10.0 s (PoUW Casimir)</div>
          </div>

          <div className="rounded-xl p-4 bg-white/[0.06] border border-white/10 space-y-1">
            <div className="text-slate-300/75">EVM User Signatures</div>
            <div className="text-sm font-semibold text-amber-300">ECDSA (secp256k1)</div>
            <div className="text-[11px] text-slate-300/70">PQ smart accounts are roadmap only</div>
          </div>
        </div>
      </section>

      {/* 4. Framed Analytics Window (Empty State OR Real Chart + Recent Scans/Findings) */}
      {summary.totalScans === 0 ? (
        <section className="qs-window-frame p-10 text-center space-y-4">
          <div className="mx-auto w-14 h-14 rounded-2xl flex items-center justify-center bg-violet-500/15 border border-violet-500/30 text-violet-400">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-xl font-semibold">No smart contract scans yet</h2>
            <p className="text-sm leading-relaxed" style={{ color: "var(--qs-text-secondary)" }}>
              Scan pasted Solidity code, upload <code>.sol</code> files, or inspect a verified QMS Testnet contract address to populate your security dashboard.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              href="/scanner"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-95 transition"
            >
              <ScanSearch className="w-4 h-4" />
              Run Your First Scan
            </Link>
            <Link
              href="/readiness"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium border hover:opacity-85 transition"
              style={{ color: "var(--qs-text-secondary)" }}
            >
              Read Scoring Methodology
            </Link>
          </div>
        </section>
      ) : (
        <section className="space-y-5">
          <div className="grid lg:grid-cols-5 gap-5">
            {/* Severity Chart framed card */}
            <div className="qs-window-frame lg:col-span-2 flex flex-col">
              <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ backgroundColor: "var(--qs-surface-elevated)" }}>
                <h2 className="text-sm font-semibold">Findings by Severity</h2>
                <span className="text-xs" style={{ color: "var(--qs-text-muted)" }}>
                  All stored scans
                </span>
              </div>
              <div className="p-5 flex-1">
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
                            borderRadius: "10px",
                            fontSize: "12px",
                            color: "#f1f5f9",
                          }}
                        />
                        <Bar dataKey="value" radius={[8, 8, 0, 0]}>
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
            </div>

            {/* Recent Scans framed card */}
            <div className="qs-window-frame lg:col-span-3 flex flex-col">
              <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ backgroundColor: "var(--qs-surface-elevated)" }}>
                <h2 className="text-sm font-semibold flex items-center gap-2">
                  <History className="w-4 h-4 text-violet-500" />
                  Recent Scans
                </h2>
                <Link href="/history" className="text-xs font-medium hover:underline inline-flex items-center gap-1" style={{ color: "var(--qs-accent-text)" }}>
                  View all <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
              <div className="p-5 overflow-x-auto">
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
                      <tr key={scan.id} className="hover:bg-slate-500/5">
                        <td className="py-3 pr-3">
                          <Link href={`/scans/${scan.id}`} className="font-semibold hover:underline" style={{ color: "var(--qs-accent-text)" }}>
                            {scan.targetLabel}
                          </Link>
                        </td>
                        <td className="py-3 pr-3 uppercase text-[10px]" style={{ color: "var(--qs-text-muted)" }}>
                          {scan.sourceType}
                        </td>
                        <td className="py-3 pr-3 tabular-nums" style={{ color: "var(--qs-text-secondary)" }}>
                          {scan.counts.total}
                        </td>
                        <td className="py-3 pr-3">
                          <ScorePill score={scan.overallScore} />
                        </td>
                        <td className="py-3 text-right tabular-nums" style={{ color: "var(--qs-text-muted)" }}>
                          {new Date(scan.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* PQ Readiness Trend & Priority Recommendations (Real Stored Data) */}
          <div className="grid lg:grid-cols-5 gap-5">
            <div className="qs-card p-6 lg:col-span-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">PQ Readiness Score Trend</h2>
                <span className="text-xs" style={{ color: "var(--qs-text-muted)" }}>
                  Completed: {summary.statusCounts.completed} · Partial: {summary.statusCounts.partial} · Failed: {summary.statusCounts.failed}
                </span>
              </div>
              {summary.readinessTrend.length >= 2 ? (
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={summary.readinessTrend} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                      <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#11151e",
                          border: "1px solid #232a3b",
                          borderRadius: "10px",
                          fontSize: "12px",
                          color: "#f1f5f9",
                        }}
                      />
                      <Line type="monotone" dataKey="score" stroke="#60a5fa" strokeWidth={2.5} dot={{ r: 4, fill: "#7c3aed" }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-48 flex items-center justify-center text-xs" style={{ color: "var(--qs-text-muted)" }}>
                  Run at least 2 assessed scans to display your real PQ readiness trend line.
                </div>
              )}
            </div>

            <div className="qs-card p-6 lg:col-span-2 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Top Priority Recommendations</h2>
                <Link href="/migration" className="text-xs hover:underline" style={{ color: "var(--qs-accent-text)" }}>
                  Assistant →
                </Link>
              </div>
              {summary.topRecommendations.length === 0 ? (
                <p className="text-xs py-4" style={{ color: "var(--qs-text-muted)" }}>
                  No Critical/High/Medium recommendations recorded yet.
                </p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {summary.topRecommendations.map((rec) => (
                    <div key={rec.ruleId} className="qs-card-elevated p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <SeverityBadge severity={rec.severity} />
                        <span className="font-mono text-[10px]" style={{ color: "var(--qs-text-muted)" }}>
                          {rec.ruleId} · {rec.occurrences}x
                        </span>
                      </div>
                      <div className="font-medium leading-snug">{rec.title}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recent Findings */}
          <div className="qs-card p-6 space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-orange-500" />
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
                    className="py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-500/5 px-2 rounded-lg transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SeverityBadge severity={f.severity} />
                      <span className="font-mono text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
                        {f.ruleId}
                      </span>
                      <span className="text-sm font-medium truncate">{f.title}</span>
                    </div>
                    <span className="text-xs truncate" style={{ color: "var(--qs-text-muted)" }}>
                      {f.targetLabel} · {f.filePath}:{f.lineStart}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 5. Pastel/Frosted Feature Cards Grid (inspired by 03_feature_cards) */}
      <section className="space-y-4 pt-1">
        <div className="text-center max-w-xl mx-auto space-y-1.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-violet-500">
            Security Toolkit
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Quick Access to QuantaShield Modules</h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                className="rounded-[20px] border p-6 transition hover:-translate-y-0.5 flex flex-col justify-between gap-4"
                style={{
                  background: card.tint,
                  boxShadow: "var(--qs-shadow-sm)",
                }}
              >
                <div className="space-y-3">
                  <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${card.iconCls}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold tracking-tight">{card.title}</h3>
                    <p className="text-xs leading-relaxed" style={{ color: "var(--qs-text-secondary)" }}>
                      {card.desc}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: "var(--qs-accent-text)" }}>
                  Open tool <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 6. Split Layered Stack Visual (inspired by 02_how_it_works) */}
      <section className="qs-card p-6 sm:p-9 grid md:grid-cols-2 gap-8 items-center">
        <div className="flex flex-col items-center justify-center py-6 select-none" aria-hidden="true">
          <div className="relative h-48 w-56 flex items-center justify-center">
            <div
              className="qs-stack-layer absolute w-36 h-36 border border-orange-300/40"
              style={{ bottom: "6px", background: "linear-gradient(135deg, #fb923c, #f43f5e)" }}
            />
            <div
              className="qs-stack-layer absolute w-36 h-36 border border-pink-300/40"
              style={{ bottom: "26px", background: "linear-gradient(135deg, #a78bfa, #ec4899)" }}
            />
            <div
              className="qs-stack-layer absolute w-36 h-36 border border-indigo-300/45"
              style={{ bottom: "46px", background: "linear-gradient(135deg, #6366f1, #7c3aed)" }}
            />
            <div
              className="qs-stack-layer absolute w-36 h-36 border border-sky-200/60 flex items-center justify-center"
              style={{ bottom: "66px", background: "linear-gradient(135deg, #38bdf8, #3b82f6)" }}
            />
          </div>
        </div>

        <div className="space-y-4">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-500">
            <Layers className="w-3.5 h-3.5" />
            QMS Protocol Stack
          </div>
          <h2 className="text-2xl font-bold tracking-tight">
            Clear Separation Across All Four Layers
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: "var(--qs-text-secondary)" }}>
            QuantaShield maps your smart contracts accurately against QMS Testnet&apos;s verified architecture—never confusing hybrid finality signatures with user EVM transactions.
          </p>
          <ul className="space-y-2.5 text-xs" style={{ color: "var(--qs-text-secondary)" }}>
            <li className="flex items-start gap-2.5">
              <span className="mt-1 w-2 h-2 rounded-full bg-sky-400 shrink-0" />
              <span><strong style={{ color: "var(--qs-text)" }}>Execution Layer (EVM):</strong> Osaka fork, Chain ID 19480, standard ECDSA user accounts today.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-1 w-2 h-2 rounded-full bg-indigo-400 shrink-0" />
              <span><strong style={{ color: "var(--qs-text)" }}>Finality Layer:</strong> Hybrid ML-DSA-44 (FIPS 204) + Ed25519 permissioned finalizer set.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-1 w-2 h-2 rounded-full bg-violet-400 shrink-0" />
              <span><strong style={{ color: "var(--qs-text)" }}>Consensus Layer:</strong> Proof-of-Useful-Work (Casimir) with 10s target block time.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-1 w-2 h-2 rounded-full bg-orange-400 shrink-0" />
              <span><strong style={{ color: "var(--qs-text)" }}>Network & Explorer:</strong> Read-only probes via dRPC and Blockscout V2/V1 APIs.</span>
            </li>
          </ul>
        </div>
      </section>

      {/* 7. Clean Accordion (inspired by 10_faq_and_access_section) */}
      <section className="space-y-3">
        <div className="space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-violet-500">FAQ & Methodology</div>
          <h2 className="text-xl font-bold tracking-tight">Key Security & Accuracy Notes</h2>
        </div>
        <div className="qs-card divide-y overflow-hidden">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-500/5 transition"
                >
                  <span className="text-sm font-semibold">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`}
                    style={{ color: "var(--qs-text-muted)" }}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-xs leading-relaxed" style={{ color: "var(--qs-text-secondary)" }}>
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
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
    <div className={`qs-card p-5 space-y-1.5 ${className}`}>
      <div className="text-xs font-medium" style={{ color: "var(--qs-text-muted)" }}>
        {label}
      </div>
      <div className={`text-2xl font-bold tracking-tight tabular-nums ${accent ?? ""}`}>
        {value}
      </div>
      <div className="text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
        {sub}
      </div>
    </div>
  );
}
