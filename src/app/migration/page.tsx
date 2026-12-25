"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckSquare,
  ExternalLink,
  Loader2,
  Route,
  Square,
  UserCheck,
} from "lucide-react";
import type { ScanRecord } from "@/lib/analyzer/types";
import { InlineFormattedText } from "@/components/ui/InlineFormattedText";
import type { MigrationItem, MigrationPlan } from "@/lib/migration";

const PRIORITY_BADGE: Record<MigrationItem["priority"], { label: string; cls: string }> = {
  immediate: { label: "Immediate Fix", cls: "bg-red-500/15 text-red-400 border-red-500/30" },
  high: { label: "High Priority", cls: "bg-orange-500/15 text-orange-400 border-orange-500/30" },
  planned: { label: "PQ Migration Plan", cls: "bg-blue-500/15 text-blue-400 border-blue-500/30" },
  informational: { label: "Guidance / Info", cls: "bg-slate-500/15 text-slate-300 border-slate-500/30" },
};

export default function MigrationPage() {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [selectedScanId, setSelectedScanId] = useState("");
  const [plan, setPlan] = useState<MigrationPlan | null>(null);
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [loadingScans, setLoadingScans] = useState(true);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("qs-migration-checks");
      if (saved) setCheckedIds(JSON.parse(saved) as Record<string, boolean>);
    } catch {
      // ignore storage errors
    }
    fetch("/api/scans", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        const list = (data.scans ?? []) as ScanRecord[];
        setScans(list);
        if (list.length > 0) setSelectedScanId(list[0].id);
      })
      .catch(() => setError("Failed to load scans."))
      .finally(() => setLoadingScans(false));
  }, []);

  useEffect(() => {
    if (!selectedScanId) {
      setPlan(null);
      return;
    }
    setLoadingPlan(true);
    setError(null);
    fetch(`/api/migration?scanId=${encodeURIComponent(selectedScanId)}`, { cache: "no-store" })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data?.error || `HTTP ${r.status}`);
        setPlan(data.plan as MigrationPlan);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to build migration plan."))
      .finally(() => setLoadingPlan(false));
  }, [selectedScanId]);

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        window.localStorage.setItem("qs-migration-checks", JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const completedCount = plan ? plan.items.filter((i) => checkedIds[i.id]).length : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2.5">
            <Route className="w-6 h-6 text-violet-400" />
            PQ Migration Assistant
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--qs-text-secondary)" }}>
            Deterministic, standards-grounded migration checklists derived directly from your scan findings.
          </p>
        </div>
        <Link
          href="/scanner"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-90 transition shrink-0"
        >
          New Contract Scan <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Warning banner */}
      <div className="qs-card p-3.5 border-amber-500/30 flex items-start gap-2.5 text-xs" style={{ color: "var(--qs-text-secondary)" }}>
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <span>
          <strong>No auto-replacement:</strong> QuantaShield generates illustrative planning guidance only. ML-DSA-44 (~2,420-byte signatures) cannot simply replace ECDSA (65 bytes) without architectural changes and specialist review.
        </span>
      </div>

      {loadingScans ? (
        <div className="qs-card p-10 flex items-center justify-center gap-2 text-sm" style={{ color: "var(--qs-text-muted)" }}>
          <Loader2 className="w-4 h-4 animate-spin" /> Loading stored scans...
        </div>
      ) : scans.length === 0 ? (
        <div className="qs-card p-10 text-center space-y-3">
          <p className="text-sm" style={{ color: "var(--qs-text-secondary)" }}>
            No smart contract scans exist yet. Run a scan first to generate a tailored PQ migration plan.
          </p>
          <Link href="/scanner" className="text-sm text-blue-400 hover:underline">
            Go to Contract Scanner →
          </Link>
        </div>
      ) : (
        <>
          <div className="qs-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 flex-1 max-w-md">
              <label htmlFor="scanSelect" className="text-xs font-medium" style={{ color: "var(--qs-text-muted)" }}>
                Select Scan to Plan
              </label>
              <select
                id="scanSelect"
                value={selectedScanId}
                onChange={(e) => setSelectedScanId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm border focus:outline-none focus:border-violet-500"
                style={{ backgroundColor: "var(--qs-surface-elevated)", color: "var(--qs-text)" }}
              >
                {scans.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.targetLabel} ({s.overallScore === null ? "N/A" : `${s.overallScore}/100`} · {s.counts.total} findings)
                  </option>
                ))}
              </select>
            </div>
            {plan && (
              <div className="grid grid-cols-3 sm:flex items-center gap-4 text-xs">
                <div>
                  <div style={{ color: "var(--qs-text-muted)" }}>Immediate</div>
                  <div className="text-lg font-semibold text-red-400 tabular-nums">{plan.immediateCount}</div>
                </div>
                <div>
                  <div style={{ color: "var(--qs-text-muted)" }}>High Priority</div>
                  <div className="text-lg font-semibold text-orange-400 tabular-nums">{plan.highCount}</div>
                </div>
                <div>
                  <div style={{ color: "var(--qs-text-muted)" }}>Specialist Review</div>
                  <div className="text-lg font-semibold text-violet-400 tabular-nums">{plan.specialistReviewCount}</div>
                </div>
                {plan.items.length > 0 && (
                  <div className="col-span-3 sm:col-span-1">
                    <div style={{ color: "var(--qs-text-muted)" }}>Checklist (local)</div>
                    <div className="text-lg font-semibold text-emerald-400 tabular-nums">
                      {completedCount}/{plan.items.length}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg px-3.5 py-2.5 text-xs border border-red-500/35 bg-red-500/10 text-red-300">
              {error}
            </div>
          )}

          {plan && (
            <div className="qs-card p-5 space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--qs-text-muted)" }}>
                Visual Migration Roadmap
              </h2>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
                {[
                  { step: "1. Current State", val: plan.targetLabel, sub: "Scanned source baseline", cls: "border-slate-500/30" },
                  { step: "2. Identified Risks", val: `${plan.immediateCount + plan.highCount} urgent`, sub: `${plan.items.length} total item(s)`, cls: "border-orange-500/35" },
                  { step: "3. Changes", val: `${plan.plannedCount} PQ steps`, sub: "NIST FIPS 203/204/205", cls: "border-blue-500/35" },
                  { step: "4. Priority Review", val: `${plan.specialistReviewCount} specialist`, sub: "Manual crypto sign-off", cls: "border-violet-500/35" },
                  { step: "5. Validation", val: `${completedCount}/${plan.items.length} done`, sub: "Browser-saved checklist", cls: "border-emerald-500/35" },
                ].map((stage) => (
                  <div key={stage.step} className={`qs-card-elevated p-3 border ${stage.cls} space-y-0.5`}>
                    <div className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: "var(--qs-text-muted)" }}>
                      {stage.step}
                    </div>
                    <div className="font-semibold truncate">{stage.val}</div>
                    <div className="text-[11px]" style={{ color: "var(--qs-text-muted)" }}>{stage.sub}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {loadingPlan ? (
            <div className="qs-card p-10 flex items-center justify-center gap-2 text-sm" style={{ color: "var(--qs-text-muted)" }}>
              <Loader2 className="w-4 h-4 animate-spin" /> Generating migration checklist...
            </div>
          ) : plan && plan.items.length === 0 ? (
            <div className="qs-card p-8 text-center text-sm" style={{ color: "var(--qs-text-secondary)" }}>
              {plan.summary}
            </div>
          ) : (
            plan && (
              <div className="space-y-4">
                <p className="text-xs" style={{ color: "var(--qs-text-secondary)" }}>
                  {plan.summary} Checklist ticks are saved locally in your browser. Dismissed findings from Scan Detail are excluded automatically.
                </p>
                {plan.items.map((item) => {
                  const badge = PRIORITY_BADGE[item.priority];
                  const done = Boolean(checkedIds[item.id]);
                  return (
                    <div key={item.id} className={`qs-card p-5 space-y-3 transition ${done ? "opacity-70" : ""}`}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() => toggleCheck(item.id)}
                            className="mt-0.5 text-violet-400 hover:opacity-80 shrink-0"
                            aria-label={done ? "Mark incomplete" : "Mark complete"}
                          >
                            {done ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5" />}
                          </button>
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badge.cls}`}>
                                {badge.label}
                              </span>
                              <span className="font-mono text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
                                {item.ruleId}
                              </span>
                              {item.needsSpecialistReview && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-violet-500/15 text-violet-300 border border-violet-500/30">
                                  <UserCheck className="w-3 h-3" /> Specialist Review
                                </span>
                              )}
                            </div>
                            <h2 className={`text-base font-semibold ${done ? "line-through" : ""}`}>{item.title}</h2>
                          </div>
                        </div>
                      </div>

                      <div className="grid md:grid-cols-3 gap-3 text-xs leading-relaxed pl-8">
                        <div>
                          <div className="font-semibold mb-0.5">Why it matters</div>
                          <p style={{ color: "var(--qs-text-secondary)" }}>
                            <InlineFormattedText text={item.whyItMatters} />
                          </p>
                        </div>
                        <div>
                          <div className="font-semibold mb-0.5">Recommended action</div>
                          <p style={{ color: "var(--qs-text-secondary)" }}>
                            <InlineFormattedText text={item.action} />
                          </p>
                        </div>
                        <div>
                          <div className="font-semibold mb-0.5">Compatibility note</div>
                          <p style={{ color: "var(--qs-text-secondary)" }}>
                            <InlineFormattedText text={item.compatibilityNote} />
                          </p>
                        </div>
                      </div>

                      {(item.exampleBefore || item.exampleAfter) && (
                        <div className="grid md:grid-cols-2 gap-3 pl-8 pt-1">
                          {item.exampleBefore && (
                            <div className="space-y-1">
                              <div className="text-[11px] font-semibold text-red-400">Before (Illustrative)</div>
                              <pre
                                className="p-3 rounded-lg text-[11px] font-mono overflow-x-auto border"
                                style={{ backgroundColor: "var(--qs-code-bg)" }}
                              >
                                {item.exampleBefore}
                              </pre>
                            </div>
                          )}
                          {item.exampleAfter && (
                            <div className="space-y-1">
                              <div className="text-[11px] font-semibold text-emerald-400">After (Illustrative Pattern)</div>
                              <pre
                                className="p-3 rounded-lg text-[11px] font-mono overflow-x-auto border"
                                style={{ backgroundColor: "var(--qs-code-bg)" }}
                              >
                                {item.exampleAfter}
                              </pre>
                            </div>
                          )}
                        </div>
                      )}

                      {item.references.length > 0 && (
                        <div className="flex flex-wrap gap-3 pl-8 text-xs">
                          {item.references.map((r) => (
                            <a
                              key={r.url}
                              href={r.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-blue-400 hover:underline inline-flex items-center gap-1"
                            >
                              {r.label} <ExternalLink className="w-3 h-3" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          )}
        </>
      )}
    </div>
  );
}
