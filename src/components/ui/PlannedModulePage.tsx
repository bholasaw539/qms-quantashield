import React from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock } from "lucide-react";

export function PlannedModulePage({
  title,
  moduleCode,
  phase,
  summary,
  capabilities,
  note,
}: {
  title: string;
  moduleCode: string;
  phase: string;
  summary: string;
  capabilities: string[];
  note?: string;
}) {
  return (
    <div className="max-w-3xl mx-auto py-8 px-4">
      <div className="qs-card p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-violet-500/15 text-violet-300 border border-violet-500/30">
            <CalendarClock className="w-3.5 h-3.5" />
            Planned — {phase}
          </span>
          <span className="text-xs font-mono" style={{ color: "var(--qs-text-muted)" }}>
            {moduleCode}
          </span>
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm leading-relaxed" style={{ color: "var(--qs-text-secondary)" }}>
            {summary}
          </p>
        </div>
        <div className="qs-card-elevated p-4 space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--qs-text-muted)" }}>
            Scheduled Capabilities
          </h2>
          <ul className="space-y-1.5 text-sm" style={{ color: "var(--qs-text-secondary)" }}>
            {capabilities.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
        {note && (
          <p className="text-xs leading-relaxed border-l-2 border-violet-500/50 pl-3" style={{ color: "var(--qs-text-muted)" }}>
            {note}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            href="/scanner"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-90 transition"
          >
            Open Contract Scanner
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border hover:opacity-80 transition"
            style={{ color: "var(--qs-text-secondary)" }}
          >
            Back to Overview
          </Link>
        </div>
      </div>
    </div>
  );
}
