"use client";

import React, { useEffect, useState } from "react";
import { FileCode2 } from "lucide-react";
import type { Severity, StoredFinding } from "@/lib/analyzer/types";

const KEYWORDS = new Set([
  "pragma", "solidity", "contract", "interface", "library", "struct", "enum",
  "function", "modifier", "event", "error", "constructor", "fallback", "receive",
  "external", "public", "internal", "private", "view", "pure", "payable",
  "virtual", "override", "returns", "return", "require", "revert", "emit",
  "if", "else", "for", "while", "unchecked", "import", "from", "using", "is",
  "memory", "storage", "calldata", "constant", "immutable", "mapping", "true", "false",
]);

const TYPES = new Set([
  "address", "bool", "string", "bytes", "bytes4", "bytes20", "bytes32",
  "uint", "uint8", "uint16", "uint32", "uint64", "uint112", "uint128", "uint256",
  "int", "int256",
]);

const LINE_TOKEN_RE =
  /(\/\/.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b0x[a-fA-F0-9]+\b|\b\d+\b|\b[a-zA-Z_]\w*\b)/g;

function highlightLine(line: string): React.ReactNode {
  const parts: React.ReactNode[] = [];
  let last = 0;
  let k = 0;
  LINE_TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = LINE_TOKEN_RE.exec(line)) !== null) {
    if (m.index > last) parts.push(<React.Fragment key={k++}>{line.slice(last, m.index)}</React.Fragment>);
    const t = m[0];
    let cls = "";
    if (t.startsWith("//")) cls = "text-slate-500 italic";
    else if (t.startsWith('"') || t.startsWith("'")) cls = "text-emerald-400";
    else if (t.startsWith("0x") || /^\d+$/.test(t)) cls = "text-amber-300";
    else if (KEYWORDS.has(t)) cls = "text-blue-400 font-medium";
    else if (TYPES.has(t)) cls = "text-cyan-300";
    parts.push(cls ? <span key={k++} className={cls}>{t}</span> : <React.Fragment key={k++}>{t}</React.Fragment>);
    last = m.index + t.length;
  }
  if (last < line.length) parts.push(<React.Fragment key={k++}>{line.slice(last)}</React.Fragment>);
  return parts.length > 0 ? parts : " ";
}

const SEV_RANK: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

export interface SourceFileView {
  id: string;
  path: string;
  lineCount: number;
  content: string | null;
}

export function SourceCodeBrowser({
  files,
  findings,
  focusTarget,
}: {
  files: SourceFileView[];
  findings: StoredFinding[];
  focusTarget: { filePath: string; line: number; seq: number } | null;
}) {
  const viewable = files.filter((f) => typeof f.content === "string" && f.content.length > 0);
  const [activePath, setActivePath] = useState<string>(viewable[0]?.path ?? "");

  useEffect(() => {
    if (!focusTarget) return;
    if (viewable.some((f) => f.path === focusTarget.filePath)) {
      setActivePath(focusTarget.filePath);
      setTimeout(() => {
        const el = document.getElementById(`qs-src-line-${focusTarget.line}`);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 60);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTarget]);

  if (viewable.length === 0) return null;

  const current = viewable.find((f) => f.path === activePath) ?? viewable[0];
  const lines = (current.content ?? "").replace(/\r\n/g, "\n").split("\n");

  const lineSeverity = new Map<number, Severity>();
  const lineRules = new Map<number, string[]>();
  for (const f of findings) {
    if (f.filePath !== current.path) continue;
    for (let ln = f.lineStart; ln <= Math.min(f.lineEnd, lines.length); ln++) {
      const existing = lineSeverity.get(ln);
      if (!existing || SEV_RANK[f.severity] < SEV_RANK[existing]) {
        lineSeverity.set(ln, f.severity);
      }
      const list = lineRules.get(ln) ?? [];
      if (!list.includes(f.ruleId)) list.push(f.ruleId);
      lineRules.set(ln, list);
    }
  }

  return (
    <div id="qs-source-viewer" className="qs-card overflow-hidden">
      <div className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2" style={{ backgroundColor: "var(--qs-surface-elevated)" }}>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <FileCode2 className="w-4 h-4" style={{ color: "var(--qs-accent-text)" }} />
          Source Inspector
          <span className="font-mono font-normal" style={{ color: "var(--qs-text-muted)" }}>
            ({viewable.length} file{viewable.length > 1 ? "s" : ""})
          </span>
        </div>
        <span className="text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
          Flagged lines are highlighted in severity color
        </span>
      </div>

      {/* File Tabs */}
      <div className="flex overflow-x-auto border-b px-2 pt-2 gap-1" style={{ backgroundColor: "var(--qs-surface-elevated)" }}>
        {viewable.map((f) => {
          const count = findings.filter((x) => x.filePath === f.path).length;
          const active = f.path === current.path;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setActivePath(f.path)}
              className={`px-3 py-1.5 rounded-t-md text-xs font-mono whitespace-nowrap border-t border-x transition ${
                active ? "font-semibold" : "border-transparent opacity-70 hover:opacity-100"
              }`}
              style={
                active
                  ? { backgroundColor: "var(--qs-code-bg)", color: "var(--qs-text)" }
                  : { color: "var(--qs-text-secondary)" }
              }
            >
              {f.path}
              {count > 0 && (
                <span className="ml-1.5 px-1.5 py-0.2 rounded text-[10px] bg-orange-500/20 text-orange-400">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Numbered Code Lines */}
      <div
        className="overflow-auto max-h-[440px] text-[11.5px] font-mono leading-5"
        style={{ backgroundColor: "var(--qs-code-bg)", color: "var(--qs-text)" }}
      >
        <table className="w-full border-collapse">
          <tbody>
            {lines.map((line, i) => {
              const ln = i + 1;
              const sev = lineSeverity.get(ln);
              const rules = lineRules.get(ln);
              const isFocused = focusTarget?.filePath === current.path && focusTarget.line === ln;
              const bgCls =
                sev === "critical"
                  ? "bg-red-500/15"
                  : sev === "high"
                    ? "bg-orange-500/14"
                    : sev === "medium"
                      ? "bg-amber-500/10"
                      : sev === "low"
                        ? "bg-sky-500/10"
                        : "";
              return (
                <tr
                  key={ln}
                  id={`qs-src-line-${ln}`}
                  className={`${bgCls} ${isFocused ? "outline outline-1 outline-blue-400" : ""}`}
                >
                  <td
                    className="select-none text-right pr-3 pl-3 py-0.5 align-top w-12 sticky left-0"
                    style={{ color: "var(--qs-text-muted)", backgroundColor: "var(--qs-code-bg)" }}
                  >
                    {ln}
                  </td>
                  <td className="whitespace-pre pr-4 py-0.5">
                    {highlightLine(line)}
                    {rules && rules.length > 0 && (
                      <span className="ml-3 px-1.5 py-0.5 rounded text-[10px] bg-slate-800/80 text-amber-300 border border-amber-500/30">
                        {rules.join(", ")}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
