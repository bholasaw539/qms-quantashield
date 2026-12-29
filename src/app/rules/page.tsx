"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Play, Scale, Search, ShieldCheck, XCircle } from "lucide-react";
import { RULE_CATALOG } from "@/lib/analyzer/catalog";
import type { BenchmarkSuiteReport } from "@/lib/benchmark";
import { ClassificationBadge, SeverityBadge } from "@/components/ui/Badges";

const CATEGORIES = [
  "all",
  "cryptographic_dependency",
  "signature_compatibility",
  "key_management",
  "upgradeability_migration",
  "pq_qms_integration",
] as const;

const CAT_LABELS: Record<(typeof CATEGORIES)[number], string> = {
  all: "All Rules",
  cryptographic_dependency: "Crypto Deps",
  signature_compatibility: "Signatures & Security",
  key_management: "Key Mgmt & Auth",
  upgradeability_migration: "Upgradeability",
  pq_qms_integration: "PQ & QMS",
};

export default function RulesAndBenchmarksPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("all");
  const [bench, setBench] = useState<BenchmarkSuiteReport | null>(null);
  const [benchMeta, setBenchMeta] = useState<{ scannerVersion: string; rulesVersion: string } | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runBenchmarks = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/benchmark", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setBench(data.report as BenchmarkSuiteReport);
      setBenchMeta({ scannerVersion: data.scannerVersion, rulesVersion: data.rulesVersion });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run benchmark suite.");
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    runBenchmarks();
  }, []);

  const filtered = RULE_CATALOG.filter((r) => {
    if (category !== "all" && r.category !== category) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      r.ruleId.toLowerCase().includes(q) ||
      r.title.toLowerCase().includes(q) ||
      r.checks.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b pb-5">
        <div className="space-y-1">
          <div className="text-xs font-mono uppercase tracking-wider" style={{ color: "var(--qs-text-muted)" }}>
            Detection Engine Transparency
          </div>
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2.5">
            <Scale className="w-5 h-5" style={{ color: "var(--qs-accent-text)" }} />
            Rules Catalog & Live Benchmark Lab
          </h1>
          <p className="text-sm" style={{ color: "var(--qs-text-secondary)" }}>
            Inspect every deterministic AST rule ({RULE_CATALOG.length} active) and execute the controlled fixture suite live against the current scanner engine.
          </p>
        </div>
        <button
          type="button"
          onClick={runBenchmarks}
          disabled={running}
          className="qs-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold shrink-0 disabled:opacity-60"
        >
          {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
          Re-run Benchmark Suite
        </button>
      </div>

      {/* Live Benchmark Execution Results */}
      <section className="qs-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Live Fixture Benchmark Run</h2>
            <p className="text-xs font-mono" style={{ color: "var(--qs-text-muted)" }}>
              {benchMeta
                ? `scanner v${benchMeta.scannerVersion} · rules v${benchMeta.rulesVersion} · executed ${bench ? new Date(bench.executedAt).toLocaleTimeString() : ""}`
                : "Running controlled Solidity fixtures in server memory..."}
            </p>
          </div>
          {bench && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="px-2.5 py-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 text-emerald-400">
                {bench.passedCases}/{bench.totalCases} PASS
              </span>
              <span className="px-2.5 py-1 rounded-md border" style={{ color: "var(--qs-text-secondary)" }}>
                FP: {bench.falsePositivesCount}
              </span>
              <span className="px-2.5 py-1 rounded-md border" style={{ color: "var(--qs-text-secondary)" }}>
                FN: {bench.falseNegativesCount}
              </span>
              <span className="px-2.5 py-1 rounded-md border" style={{ color: "var(--qs-text-muted)" }}>
                {bench.totalDurationMs} ms
              </span>
            </div>
          )}
        </div>

        {error && <p className="text-xs text-red-400">{error}</p>}

        {bench && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b" style={{ color: "var(--qs-text-muted)" }}>
                  <th className="py-2 pr-3 font-medium">Fixture</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Score</th>
                  <th className="py-2 pr-3 font-medium">Time</th>
                  <th className="py-2 font-medium">Detected Rule IDs</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {bench.results.map((row) => (
                  <tr key={row.name}>
                    <td className="py-2.5 pr-3">
                      <div className="font-mono font-medium">{row.name}</div>
                      <div className="text-[11px]" style={{ color: "var(--qs-text-muted)" }}>{row.intent}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      {row.passed ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> PASS
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-red-400 font-semibold">
                          <XCircle className="w-3.5 h-3.5" /> FAIL
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums">{row.score ?? "N/A"}</td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums" style={{ color: "var(--qs-text-muted)" }}>
                      {row.durationMs}ms
                    </td>
                    <td className="py-2.5 font-mono text-[11px]" style={{ color: "var(--qs-text-secondary)" }}>
                      {row.detectedRules.length > 0 ? row.detectedRules.join(", ") : "none (expected)"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Rule Catalog */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-2.5" style={{ color: "var(--qs-text-muted)" }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search rule ID, check, or keyword..."
              className="w-full pl-9 pr-3 py-2 rounded-lg text-sm border bg-transparent focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition ${
                  category === c ? "border-blue-500/50 bg-blue-500/12" : "hover:bg-slate-500/10"
                }`}
                style={{ color: category === c ? "var(--qs-accent-text)" : "var(--qs-text-secondary)" }}
              >
                {CAT_LABELS[c]}
              </button>
            ))}
          </div>
        </div>

        <div className="qs-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b" style={{ color: "var(--qs-text-muted)" }}>
                <th className="py-2.5 px-4 font-medium">Rule ID</th>
                <th className="py-2.5 px-3 font-medium">Severity</th>
                <th className="py-2.5 px-3 font-medium">Type</th>
                <th className="py-2.5 px-3 font-medium">What It Checks</th>
                <th className="py-2.5 px-4 font-medium">False-Positive / Context Note</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map((rule) => (
                <tr key={rule.ruleId} className="align-top hover:bg-slate-500/[0.03]">
                  <td className="py-3 px-4 font-mono font-semibold whitespace-nowrap">{rule.ruleId}</td>
                  <td className="py-3 px-3"><SeverityBadge severity={rule.severity} /></td>
                  <td className="py-3 px-3 whitespace-nowrap"><ClassificationBadge classification={rule.classification} /></td>
                  <td className="py-3 px-3">
                    <div className="font-medium">{rule.title}</div>
                    <div className="font-mono text-[11px] mt-0.5" style={{ color: "var(--qs-text-muted)" }}>{rule.checks}</div>
                  </td>
                  <td className="py-3 px-4" style={{ color: "var(--qs-text-secondary)" }}>
                    {rule.falsePositiveNote}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs flex items-center gap-1.5" style={{ color: "var(--qs-text-muted)" }}>
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          Showing {filtered.length} of {RULE_CATALOG.length} deterministic AST rules. Zero LLM speculation is involved in rule matching.
        </p>
      </section>
    </div>
  );
}
