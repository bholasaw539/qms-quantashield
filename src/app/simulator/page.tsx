"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ExternalLink, FlaskConical, Play, RotateCcw, ShieldCheck } from "lucide-react";
import { SIMULATION_SCENARIOS } from "@/lib/simulator";
import { InlineFormattedText } from "@/components/ui/InlineFormattedText";
import { SolidityCode } from "@/components/ui/SolidityCode";
import { SeverityBadge } from "@/components/ui/Badges";

function SimulatorContent() {
  const searchParams = useSearchParams();
  const requested = searchParams.get("scenario");
  const initialId =
    requested && SIMULATION_SCENARIOS.some((s) => s.id === requested)
      ? requested
      : SIMULATION_SCENARIOS[0].id;

  const [scenarioId, setScenarioId] = useState(initialId);
  const [mode, setMode] = useState<"vulnerable" | "safe">("vulnerable");
  const [visibleCount, setVisibleCount] = useState(1);

  useEffect(() => {
    if (requested && SIMULATION_SCENARIOS.some((s) => s.id === requested)) {
      setScenarioId(requested);
      setVisibleCount(1);
    }
  }, [requested]);

  const scenario = SIMULATION_SCENARIOS.find((s) => s.id === scenarioId) ?? SIMULATION_SCENARIOS[0];
  const steps = mode === "vulnerable" ? scenario.vulnerableSteps : scenario.safeSteps;
  const shownSteps = steps.slice(0, visibleCount);

  const pickScenario = (id: string) => {
    setScenarioId(id);
    setVisibleCount(1);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2.5">
          <FlaskConical className="w-6 h-6 text-violet-400" />
          Interactive Attack Simulator
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--qs-text-secondary)" }}>
          Isolated educational security laboratory using deterministic local traces only — never touches live contracts, wallets, or funds.
        </p>
      </div>

      <div className="qs-card p-3.5 border-blue-500/30 flex items-center gap-2.5 text-xs" style={{ color: "var(--qs-text-secondary)" }}>
        <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
        <span>
          <strong>Safe Sandbox Guarantee:</strong> Every demonstration runs on intentionally vulnerable educational sample contracts purely in-memory. Zero external network calls.
        </span>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {SIMULATION_SCENARIOS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => pickScenario(s.id)}
            className={`text-left p-3 rounded-xl border transition space-y-1 ${
              s.id === scenario.id ? "border-violet-500/50 bg-violet-500/12" : "qs-card hover:border-slate-500/40"
            }`}
          >
            <div className="text-[10px] uppercase tracking-wide" style={{ color: "var(--qs-text-muted)" }}>
              {s.category}
            </div>
            <div className="text-xs font-semibold leading-snug">{s.title}</div>
          </button>
        ))}
      </div>

      <div className="qs-card p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <SeverityBadge severity={scenario.severity} />
              <span className="text-xs" style={{ color: "var(--qs-text-muted)" }}>{scenario.category}</span>
            </div>
            <h2 className="text-xl font-semibold">{scenario.title}</h2>
            <p className="text-sm" style={{ color: "var(--qs-text-secondary)" }}>{scenario.summary}</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { setMode("vulnerable"); setVisibleCount(1); }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                mode === "vulnerable" ? "border-red-500/50 bg-red-500/15 text-red-400" : ""
              }`}
            >
              Vulnerable Lab
            </button>
            <button
              type="button"
              onClick={() => { setMode("safe"); setVisibleCount(1); }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                mode === "safe" ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-400" : ""
              }`}
            >
              Patched Safe Lab
            </button>
          </div>
        </div>

        {/* Trace controls */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={visibleCount >= steps.length}
              onClick={() => setVisibleCount((c) => Math.min(steps.length, c + 1))}
              className="qs-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" /> Next Step ({visibleCount}/{steps.length})
            </button>
            <button
              type="button"
              onClick={() => setVisibleCount(steps.length)}
              className="px-3 py-1.5 rounded-lg text-xs border hover:opacity-85"
            >
              Run All Steps
            </button>
            <button
              type="button"
              onClick={() => setVisibleCount(1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs border hover:opacity-85"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>

          <div className="space-y-2">
            {shownSteps.map((st) => (
              <div
                key={`${mode}-${st.step}`}
                className={`p-3 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  st.outcome === "exploit"
                    ? "border-red-500/40 bg-red-500/10"
                    : st.outcome === "blocked"
                      ? "border-emerald-500/40 bg-emerald-500/10"
                      : "qs-card-elevated"
                }`}
              >
                <div className="space-y-0.5">
                  <div className="font-semibold flex items-center gap-2">
                    <span className="font-mono">Step {st.step}</span> · {st.actor}
                    {st.outcome === "exploit" && <AlertTriangle className="w-3.5 h-3.5 text-red-400" />}
                    {st.outcome === "blocked" && <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />}
                  </div>
                  <div style={{ color: "var(--qs-text-secondary)" }}>{st.action}</div>
                </div>
                <div className="flex flex-wrap gap-1.5 shrink-0">
                  {Object.entries(st.stateSnapshot).map(([k, v]) => (
                    <span key={k} className="px-2 py-0.5 rounded font-mono text-[10px] border bg-black/20">
                      {k}: {v}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Code Comparison */}
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-red-400">Vulnerable Pattern (Educational Only)</div>
            <SolidityCode code={scenario.vulnerableCode} />
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-emerald-400">Defensive Safe Pattern</div>
            <SolidityCode code={scenario.safeCode} />
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-4 text-xs leading-relaxed border-t pt-4">
          <div>
            <div className="font-semibold mb-1">Why it happens</div>
            <p style={{ color: "var(--qs-text-secondary)" }}><InlineFormattedText text={scenario.explanation} /></p>
          </div>
          <div>
            <div className="font-semibold mb-1">How to defend</div>
            <p style={{ color: "var(--qs-text-secondary)" }}><InlineFormattedText text={scenario.mitigationSummary} /></p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 text-xs">
          {scenario.references.map((r) => (
            <a key={r.url} href={r.url} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline inline-flex items-center gap-1">
              {r.label} <ExternalLink className="w-3 h-3" />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function SimulatorPage() {
  return (
    <Suspense
      fallback={
        <div className="qs-card p-8 text-sm" style={{ color: "var(--qs-text-muted)" }}>
          Loading Attack Simulator labs...
        </div>
      }
    >
      <SimulatorContent />
    </Suspense>
  );
}
