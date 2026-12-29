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
  Loader2,
  PackageSearch,
  RefreshCw,
  Route,
  Scale,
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

const TOOL_CARDS = [
  {
    href: "/scanner",
    tag: "AST",
    title: "Smart Contract Scanner",
    desc: "Paste Solidity, upload .sol files, or fetch verified QMS Testnet contracts.",
    icon: ScanSearch,
  },
  {
    href: "/readiness",
    tag: "PQ SCORE",
    title: "PQ Readiness Analyzer",
    desc: "5-category weighted model and NIST primitive comparison table.",
    icon: ShieldCheck,
  },
  {
    href: "/rules",
    tag: "37 RULES",
    title: "Rules & Benchmark Lab",
    desc: "Audit every rule definition and execute the live fixture suite.",
    icon: Scale,
  },
  {
    href: "/migration",
    tag: "FIPS 203-205",
    title: "PQ Migration Assistant",
    desc: "5-stage migration roadmap with illustrative before/after patterns.",
    icon: Route,
  },
  {
    href: "/libraries",
    tag: "LOCKFILES",
    title: "Crypto Library Analyzer",
    desc: "Parse package.json, lockfiles, Foundry configs & optional OSV checks.",
    icon: PackageSearch,
  },
  {
    href: "/passport",
    tag: "SHA-256",
    title: "Security Passport",
    desc: "Tamper-evident reports exported as PDF print, JSON & SARIF v2.1.0.",
    icon: FileCheck2,
  },
  {
    href: "/simulator",
    tag: "7 LABS",
    title: "Attack Simulator",
    desc: "Isolated educational traces covering reentrancy, replay, oracle & PQ traps.",
    icon: FlaskConical,
  },
];

const PROTOCOL_LAYERS = [
  {
    layer: "Execution",
    status: "Live (ECDSA today)",
    detail: "EVM Osaka fork, Chain ID 19480. Ordinary user accounts use standard Ethereum ECDSA signatures.",
    badgeCls: "border-amber-500/30 text-amber-400 bg-amber-500/10",
  },
  {
    layer: "Finality",
    status: "Live (Hybrid PQ)",
    detail: "Asynchronous block finality signed by ML-DSA-44 (FIPS 204) + Ed25519; both must verify.",
    badgeCls: "border-emerald-500/30 text-emerald-400 bg-emerald-500/10",
  },
  {
    layer: "Consensus",
    status: "Live (PoUW)",
    detail: "Casimir Proof-of-Useful-Work with 10 s target block time; block.prevrandao returns 0.",
    badgeCls: "border-blue-500/30 text-blue-400 bg-blue-500/10",
  },
  {
    layer: "RPC & Explorer",
    status: "Read-only verified",
    detail: "dRPC endpoint (eth, net, web3 only — no debug/trace) and Blockscout V2/V1 APIs.",
    badgeCls: "border-slate-500/30 text-slate-300 bg-slate-500/10",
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
    <div className="space-y-6">
      {/* Workbench Header (disciplined left-aligned engineering style) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b pb-5">
        <div className="space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-wider" style={{ color: "var(--qs-text-muted)" }}>
            Static Solidity Analyzer · Scanner v0.2.0 · Rules v1.1.0
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Security Overview</h1>
          <p className="text-sm" style={{ color: "var(--qs-text-secondary)" }}>
            Computed strictly from stored SQLite scans and live QMS Testnet RPC / Blockscout probes.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={refreshAll}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border hover:opacity-85 transition disabled:opacity-50"
            style={{ backgroundColor: "var(--qs-surface)", color: "var(--qs-text-secondary)" }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <Link
            href="/scanner"
            className="qs-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold"
          >
            <ScanSearch className="w-3.5 h-3.5" />
            New Scan
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <StatCard label="Total Scans" value={String(summary.totalScans)} sub={`${summary.statusCounts.completed} ok · ${summary.statusCounts.partial} partial`} />
        <StatCard label="Critical" value={String(summary.severityTotals.critical)} accent="text-red-500" sub="Immediate review" />
        <StatCard label="High" value={String(summary.severityTotals.high)} accent="text-orange-500" sub="Prioritize fix" />
        <StatCard label="Medium / Low" value={`${summary.severityTotals.medium} / ${summary.severityTotals.low}`} accent="text-amber-500" sub="Hardening & migration" />
        <StatCard
          label="Avg PQ Readiness"
          value={summary.averageReadinessScore === null ? "N/A" : `${summary.averageReadinessScore}/100`}
          accent="text-blue-500"
          sub={summary.assessedScansCount > 0 ? `${summary.assessedScansCount} assessed` : "No assessed scans"}
          className="col-span-2 lg:col-span-1"
        />
      </section>

      {/* Live QMS Testnet RPC Telemetry Panel (including gasPrice & safe==finalized check!) */}
      <section className="qs-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Activity className="w-4 h-4" style={{ color: "var(--qs-accent-text)" }} />
            <h2 className="text-sm font-semibold">QMS Testnet Live Telemetry</h2>
            <span className="text-[11px] font-mono" style={{ color: "var(--qs-text-muted)" }}>
              Chain ID 19480
            </span>
          </div>
          {netLoading ? (
            <span className="inline-flex items-center gap-1.5 text-xs" style={{ color: "var(--qs-text-muted)" }}>
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Probing RPC & explorer...
            </span>
          ) : netStatus?.rpc.ok && netStatus?.explorer.ok ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-emerald-500/12 text-emerald-400 border border-emerald-500/30">
              <CheckCircle2 className="w-3.5 h-3.5" /> RPC & EXPLORER ONLINE
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-amber-500/12 text-amber-400 border border-amber-500/30">
              <AlertTriangle className="w-3.5 h-3.5" /> {netStatus ? "PARTIAL / DEGRADED" : "UNAVAILABLE"}
            </span>
          )}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <TelemetryCell
            label="Latest Block"
            value={netStatus?.rpc.ok ? `#${netStatus.rpc.blockNumber?.toLocaleString()}` : netLoading ? "…" : "Unreachable"}
            sub={netStatus?.rpc.ok ? `chainId ${netStatus.rpc.chainId} · ${netStatus.rpc.latencyMs}ms` : netStatus?.rpc.error ?? "rpc.testnet.qms.finance"}
            ok={netStatus?.rpc.ok}
          />
          <TelemetryCell
            label="Finalized Block"
            value={
              netStatus?.explorer.ok && netStatus.explorer.finalizedBlockNumber !== null
                ? `#${netStatus.explorer.finalizedBlockNumber.toLocaleString()}`
                : netLoading ? "…" : "—"
            }
            sub="Hybrid ML-DSA-44 + Ed25519"
          />
          <TelemetryCell
            label="safe == finalized"
            value={
              netStatus?.rpc.safeMatchesFinalized === true
                ? "Verified (true)"
                : netStatus?.rpc.safeMatchesFinalized === false
                  ? "Diverged"
                  : netLoading ? "…" : "—"
            }
            sub={
              netStatus?.rpc.safeBlockNumber !== null && netStatus?.rpc.safeBlockNumber !== undefined
                ? `safe #${netStatus.rpc.safeBlockNumber.toLocaleString()}`
                : "QMS tag parity check"
            }
          />
          <TelemetryCell
            label="eth_gasPrice"
            value={netStatus?.rpc.gasPriceGwei ? `${netStatus.rpc.gasPriceGwei} Gwei` : netLoading ? "…" : "—"}
            sub="Priority + 2× base fee"
          />
          <TelemetryCell
            label="Avg Block Time"
            value={
              netStatus?.explorer.ok && netStatus.explorer.averageBlockTimeMs !== null
                ? `${(netStatus.explorer.averageBlockTimeMs / 1000).toFixed(2)} s`
                : netLoading ? "…" : "—"
            }
            sub="Target: 10.0 s (PoUW)"
          />
        </div>
      </section>

      {/* Main Analytics (Empty state OR real charts + tables) */}
      {summary.totalScans === 0 ? (
        <section className="qs-card p-10 text-center space-y-4">
          <div className="mx-auto w-11 h-11 rounded-xl flex items-center justify-center border" style={{ backgroundColor: "var(--qs-pill-bg)", color: "var(--qs-accent-text)" }}>
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-lg font-semibold">No smart contract scans stored</h2>
            <p className="text-sm" style={{ color: "var(--qs-text-secondary)" }}>
              Scan pasted Solidity code, upload <code>.sol</code> files, or fetch a verified QMS Testnet contract address.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <Link href="/scanner" className="qs-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold">
              <ScanSearch className="w-3.5 h-3.5" /> Run First Scan
            </Link>
            <Link href="/rules" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border hover:opacity-85">
              Inspect Rules & Benchmarks
            </Link>
          </div>
        </section>
      ) : (
        <section className="space-y-4">
          <div className="grid lg:grid-cols-5 gap-4">
            <div className="qs-window-frame lg:col-span-2 flex flex-col">
              <div className="px-4 py-3 border-b flex items-center justify-between" style={{ backgroundColor: "var(--qs-surface-elevated)" }}>
                <h2 className="text-xs font-semibold uppercase tracking-wide">Findings by Severity</h2>
                <span className="text-[11px] font-mono" style={{ color: "var(--qs-text-muted)" }}>SQLite</span>
              </div>
              <div className="p-4 flex-1">
                {hasAnyFindings ? (
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                        <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis allowDecimals={false} tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip
                          cursor={{ fill: "rgba(148, 163, 184, 0.08)" }}
                          contentStyle={{ backgroundColor: "#11161f", border: "1px solid #2b3548", borderRadius: "8px", fontSize: "12px", color: "#eef2f7" }}
                        />
                        <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                          {chartData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="h-52 flex items-center justify-center text-xs" style={{ color: "var(--qs-text-muted)" }}>
                    Zero findings recorded across stored scans.
                  </div>
                )}
              </div>
            </div>

            <div className="qs-window-frame lg:col-span-3 flex flex-col">
              <div className="px-4 py-3 border-b flex items-center justify-between" style={{ backgroundColor: "var(--qs-surface-elevated)" }}>
                <h2 className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" style={{ color: "var(--qs-accent-text)" }} /> Recent Scans
                </h2>
                <Link href="/history" className="text-xs font-medium hover:underline inline-flex items-center gap-1" style={{ color: "var(--qs-accent-text)" }}>
                  View all <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
              <div className="p-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b" style={{ color: "var(--qs-text-muted)" }}>
                      <th className="py-2 pr-3 font-medium">Target</th>
                      <th className="py-2 pr-3 font-medium">Source</th>
                      <th className="py-2 pr-3 font-medium">Findings</th>
                      <th className="py-2 pr-3 font-medium">Score</th>
                      <th className="py-2 font-medium text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {summary.recentScans.map((scan) => (
                      <tr key={scan.id} className="hover:bg-slate-500/[0.04]">
                        <td className="py-2.5 pr-3">
                          <Link href={`/scans/${scan.id}`} className="font-medium hover:underline" style={{ color: "var(--qs-accent-text)" }}>
                            {scan.targetLabel}
                          </Link>
                        </td>
                        <td className="py-2.5 pr-3 font-mono uppercase text-[10px]" style={{ color: "var(--qs-text-muted)" }}>{scan.sourceType}</td>
                        <td className="py-2.5 pr-3 font-mono tabular-nums">{scan.counts.total}</td>
                        <td className="py-2.5 pr-3"><ScorePill score={scan.overallScore} /></td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
                          {new Date(scan.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="grid lg:grid-cols-5 gap-4">
            <div className="qs-card p-5 lg:col-span-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">PQ Readiness Score Trend</h2>
                <span className="text-[11px] font-mono" style={{ color: "var(--qs-text-muted)" }}>
                  ok:{summary.statusCounts.completed} · partial:{summary.statusCounts.partial} · fail:{summary.statusCounts.failed}
                </span>
              </div>
              {summary.readinessTrend.length >= 2 ? (
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={summary.readinessTrend} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                      <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ backgroundColor: "#11161f", border: "1px solid #2b3548", borderRadius: "8px", fontSize: "12px", color: "#eef2f7" }} />
                      <Line type="monotone" dataKey="score" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3.5, fill: "#60a5fa" }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-44 flex items-center justify-center text-xs" style={{ color: "var(--qs-text-muted)" }}>
                  Run at least 2 assessed scans to plot your trend line.
                </div>
              )}
            </div>

            <div className="qs-card p-5 lg:col-span-2 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Priority Recommendations</h2>
                <Link href="/migration" className="text-xs hover:underline" style={{ color: "var(--qs-accent-text)" }}>
                  Roadmap →
                </Link>
              </div>
              {summary.topRecommendations.length === 0 ? (
                <p className="text-xs py-4" style={{ color: "var(--qs-text-muted)" }}>No urgent findings recorded yet.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {summary.topRecommendations.map((rec) => (
                    <div key={rec.ruleId} className="qs-card-elevated p-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <SeverityBadge severity={rec.severity} />
                        <span className="font-mono text-[10px]" style={{ color: "var(--qs-text-muted)" }}>
                          {rec.ruleId} · {rec.occurrences}×
                        </span>
                      </div>
                      <div className="font-medium leading-snug">{rec.title}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="qs-card p-5 space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-orange-500" />
              Recent Findings
            </h2>
            {summary.recentFindings.length === 0 ? (
              <p className="text-xs py-2" style={{ color: "var(--qs-text-muted)" }}>No findings recorded yet.</p>
            ) : (
              <div className="divide-y">
                {summary.recentFindings.map((f) => (
                  <Link key={f.id} href={`/scans/${f.scanId}`} className="py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-500/[0.04] px-1 rounded transition">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SeverityBadge severity={f.severity} />
                      <span className="font-mono text-[11px]" style={{ color: "var(--qs-text-muted)" }}>{f.ruleId}</span>
                      <span className="text-sm font-medium truncate">{f.title}</span>
                    </div>
                    <span className="text-[11px] font-mono truncate" style={{ color: "var(--qs-text-muted)" }}>
                      {f.targetLabel} · {f.filePath}:{f.lineStart}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Clean Engineering Workbench Modules Grid */}
      <section className="space-y-3">
        <div className="text-xs font-mono uppercase tracking-wider" style={{ color: "var(--qs-text-muted)" }}>
          Security Modules
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {TOOL_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                className="qs-card p-4 hover:border-blue-500/45 transition flex flex-col justify-between gap-3 group"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Icon className="w-4 h-4" style={{ color: "var(--qs-accent-text)" }} />
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border" style={{ color: "var(--qs-text-muted)" }}>
                      {card.tag}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold group-hover:text-blue-400 transition">{card.title}</h3>
                    <p className="text-xs leading-relaxed" style={{ color: "var(--qs-text-secondary)" }}>
                      {card.desc}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium" style={{ color: "var(--qs-text-muted)" }}>
                  Open <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Factual 4-Tier QMS Protocol Architecture */}
      <section className="qs-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">QMS Protocol Architecture (Verified Reference)</h2>
          <a
            href="https://docs.qms.finance/overview/how-qms-works-at-a-glance/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-mono hover:underline"
            style={{ color: "var(--qs-accent-text)" }}
          >
            docs.qms.finance ↗
          </a>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {PROTOCOL_LAYERS.map((p) => (
            <div key={p.layer} className="qs-card-elevated p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{p.layer}</span>
                <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border whitespace-nowrap ${p.badgeCls}`}>
                  {p.status}
                </span>
              </div>
              <p className="leading-relaxed" style={{ color: "var(--qs-text-secondary)" }}>{p.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Technical FAQ Accordion */}
      <section className="qs-card divide-y overflow-hidden">
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openFaq === idx;
          return (
            <div key={item.q}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenFaq(isOpen ? null : idx)}
                className="w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 hover:bg-slate-500/[0.04] transition"
              >
                <span className="text-sm font-medium">{item.q}</span>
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
      </section>
    </div>
  );
}

function TelemetryCell({
  label,
  value,
  sub,
  ok,
}: {
  label: string;
  value: string;
  sub: string;
  ok?: boolean;
}) {
  return (
    <div className="qs-card-elevated p-3 space-y-0.5">
      <div className="text-[11px]" style={{ color: "var(--qs-text-muted)" }}>{label}</div>
      <div className="font-semibold font-mono text-[13px] flex items-center gap-1.5 truncate">
        {ok === true && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
        {ok === false && <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />}
        <span className="truncate">{value}</span>
      </div>
      <div className="text-[11px] font-mono truncate" style={{ color: "var(--qs-text-muted)" }}>{sub}</div>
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
      <div className="text-[11px] font-medium uppercase tracking-wide" style={{ color: "var(--qs-text-muted)" }}>
        {label}
      </div>
      <div className={`text-2xl font-semibold tracking-tight font-mono tabular-nums ${accent ?? ""}`}>
        {value}
      </div>
      <div className="text-[11px]" style={{ color: "var(--qs-text-muted)" }}>{sub}</div>
    </div>
  );
}
