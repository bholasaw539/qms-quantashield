import React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Info, ShieldCheck } from "lucide-react";
import { listScans } from "@/lib/db";
import { PQ_CATEGORY_META } from "@/lib/analyzer/types";
import { ScorePill } from "@/components/ui/Badges";

export const dynamic = "force-dynamic";

export default function ReadinessPage() {
  const scans = listScans(20);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">PQ Readiness Analyzer</h1>
          <p className="text-sm mt-1" style={{ color: "var(--qs-text-secondary)" }}>
            Transparent 5-category methodology separating current security defects from future post-quantum migration risks.
          </p>
        </div>
        <Link
          href="/scanner"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-90 transition shrink-0"
        >
          Scan a Contract
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Crucial QMS Distinction Callout */}
      <div className="qs-card p-5 border-amber-500/30 space-y-2">
        <div className="flex items-center gap-2 text-amber-300 font-semibold text-sm">
          <AlertTriangle className="w-4 h-4" />
          Important Distinction: QMS Finality vs Ordinary EVM Transactions
        </div>
        <p className="text-xs leading-relaxed" style={{ color: "var(--qs-text-secondary)" }}>
          QMS Testnet (v1) secures <strong>block finality</strong> using hybrid <code>ML-DSA-44</code> (NIST FIPS 204) + <code>Ed25519</code> signatures run by a permissioned finalizer set. However, QMS&apos;s EVM execution layer still uses <strong>standard Ethereum ECDSA (secp256k1) signatures</strong> for user accounts and transactions. Post-quantum smart accounts are a future roadmap item—not yet deployed. Using ECDSA today is <strong>not automatically a present-day bug</strong>, though it creates a future migration dependency.
        </p>
      </div>

      {/* 5 Categories */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {Object.entries(PQ_CATEGORY_META).map(([key, meta]) => (
          <div key={key} className="qs-card p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">{meta.label}</h2>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/25">
                {meta.weight}%
              </span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: "var(--qs-text-secondary)" }}>
              {meta.description}
            </p>
          </div>
        ))}
        <div className="qs-card p-4 space-y-2 border-violet-500/30">
          <div className="flex items-center gap-2 text-sm font-semibold text-violet-300">
            <Info className="w-4 h-4" />
            Limitations & Honesty
          </div>
          <p className="text-xs leading-relaxed" style={{ color: "var(--qs-text-secondary)" }}>
            A high score indicates fewer detected migration blockers—it does <strong>NOT</strong> mean a contract is quantum-safe, audited, or certified. Unverified bytecode-only addresses receive <code>N/A</code> instead of guessed scores.
          </p>
        </div>
      </div>

      {/* Assessed Scans */}
      <div className="qs-card p-5 space-y-3">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          Assessed Contracts
        </h2>
        {scans.length === 0 ? (
          <p className="text-sm py-4" style={{ color: "var(--qs-text-muted)" }}>
            No scans stored yet. Run a scan to inspect per-category deductions and rationale.
          </p>
        ) : (
          <div className="divide-y">
            {scans.map((scan) => (
              <Link
                key={scan.id}
                href={`/scans/${scan.id}`}
                className="py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-white/[0.02] px-1 rounded transition"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-sm font-medium text-blue-300 truncate">{scan.targetLabel}</div>
                  <div className="text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
                    {scan.ratingLabel} · Exposure: {scan.cryptoExposure.replace("_", " ")} ·{" "}
                    {scan.counts.total} finding(s)
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <ScorePill score={scan.overallScore} />
                  <ArrowRight className="w-4 h-4 opacity-50" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
