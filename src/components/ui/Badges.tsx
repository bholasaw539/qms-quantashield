import React from "react";
import type { Classification, ReviewStatus, Severity } from "@/lib/analyzer/types";

export function SeverityBadge({ severity }: { severity: Severity }) {
  const styles: Record<Severity, string> = {
    critical: "bg-red-500/15 text-red-400 border-red-500/30",
    high: "bg-orange-500/15 text-orange-400 border-orange-500/30",
    medium: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    low: "bg-sky-500/15 text-sky-400 border-sky-500/30",
    info: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide border ${styles[severity]}`}
    >
      {severity}
    </span>
  );
}

export function ClassificationBadge({ classification }: { classification: Classification }) {
  const labels: Record<Classification, { text: string; cls: string }> = {
    confirmed_pattern: { text: "Confirmed Pattern", cls: "bg-violet-500/15 text-violet-300 border-violet-500/30" },
    potential_risk: { text: "Potential Risk", cls: "bg-orange-500/12 text-orange-300 border-orange-500/25" },
    heuristic_warning: { text: "Heuristic Warning", cls: "bg-amber-500/12 text-amber-300 border-amber-500/25" },
    informational: { text: "Informational", cls: "bg-blue-500/12 text-blue-300 border-blue-500/25" },
  };
  const cfg = labels[classification];
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${cfg.cls}`}>
      {cfg.text}
    </span>
  );
}

export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  if (status === "unreviewed") return null;
  const styles: Record<Exclude<ReviewStatus, "unreviewed">, { text: string; cls: string }> = {
    confirmed: { text: "Confirmed", cls: "bg-red-500/15 text-red-300 border-red-500/30" },
    dismissed: { text: "Dismissed", cls: "bg-slate-500/20 text-slate-300 border-slate-500/30" },
    reviewed: { text: "Reviewed", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
    reopened: { text: "Reopened", cls: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  };
  const cfg = styles[status];
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${cfg.cls}`}>
      {cfg.text}
    </span>
  );
}

export function ScorePill({ score }: { score: number | null }) {
  if (score === null) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-500/15 text-slate-300 border border-slate-500/30">
        N/A
      </span>
    );
  }
  const cls =
    score >= 85
      ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
      : score >= 65
        ? "bg-blue-500/15 text-blue-400 border-blue-500/30"
        : score >= 40
          ? "bg-amber-500/15 text-amber-400 border-amber-500/30"
          : "bg-red-500/15 text-red-400 border-red-500/30";
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border tabular-nums ${cls}`}>
      {score}/100
    </span>
  );
}
