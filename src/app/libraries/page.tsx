"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ExternalLink,
  Loader2,
  PackageSearch,
  Trash2,
  Upload,
} from "lucide-react";
import type { DependencyFinding } from "@/lib/dependencies";
import type { StoredDependencyScan } from "@/lib/db";

const SAMPLE_PACKAGE_JSON = `{
  "name": "example-qms-dapp",
  "version": "1.0.0",
  "dependencies": {
    "@openzeppelin/contracts": "^4.9.3",
    "ethers": "^6.13.0",
    "viem": "^2.21.0",
    "elliptic": "^6.5.5"
  }
}`;

const CATEGORY_BADGE: Record<DependencyFinding["category"], { label: string; cls: string }> = {
  confirmed_vulnerability: {
    label: "Confirmed Vulnerability",
    cls: "bg-red-500/15 text-red-400 border-red-500/30",
  },
  outdated_or_compat: {
    label: "Outdated / Compat",
    cls: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  },
  crypto_dependency: {
    label: "Crypto Dependency",
    cls: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  },
  heuristic_warning: {
    label: "Heuristic Warning",
    cls: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  },
};

export default function LibrariesPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("package.json");
  const [content, setContent] = useState("");
  const [enableOsvLookup, setEnableOsvLookup] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeScan, setActiveScan] = useState<StoredDependencyScan | null>(null);
  const [history, setHistory] = useState<StoredDependencyScan[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await fetch("/api/libraries", { cache: "no-store" });
      const data = await res.json();
      setHistory(data.scans ?? []);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleFile = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const f = files[0];
    if (f.size > 2 * 1024 * 1024) {
      setError("Manifest exceeds the 2 MB safety limit.");
      return;
    }
    setError(null);
    setFileName(f.name);
    setContent(await f.text());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) {
      setError("Please paste or upload a dependency manifest first.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/libraries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName, content, enableOsvLookup }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setActiveScan(data.scan as StoredDependencyScan);
      setHistory((prev) => [data.scan as StoredDependencyScan, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze dependencies.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/libraries?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      setHistory((prev) => prev.filter((s) => s.id !== id));
      if (activeScan?.id === id) setActiveScan(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2.5">
          <PackageSearch className="w-6 h-6 text-blue-400" />
          Cryptography Library Analyzer
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--qs-text-secondary)" }}>
          Statically parse <code>package.json</code>, <code>package-lock.json</code>, <code>yarn.lock</code>,{" "}
          <code>pnpm-lock.yaml</code>, <code>foundry.toml</code>, <code>remappings.txt</code>, or Solidity imports. Never runs <code>npm install</code>.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="qs-card p-5 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="manifestName" className="text-xs font-medium" style={{ color: "var(--qs-text-secondary)" }}>
              Manifest Filename
            </label>
            <input
              id="manifestName"
              type="text"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="package.json"
              className="w-full px-3 py-2 rounded-lg text-sm font-mono border bg-transparent focus:outline-none focus:border-violet-500"
            />
          </div>
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border hover:opacity-85 transition"
            >
              <Upload className="w-3.5 h-3.5" /> Upload Manifest
            </button>
            <button
              type="button"
              onClick={() => {
                setFileName("package.json");
                setContent(SAMPLE_PACKAGE_JSON);
                setError(null);
              }}
              className="text-xs text-blue-400 hover:underline px-2 py-2"
            >
              Load sample package.json
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,.lock,.yaml,.yml,.toml,.txt,.sol"
              className="hidden"
              onChange={(e) => handleFile(e.target.files)}
            />
          </div>
        </div>

        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={9}
          placeholder="Paste package.json, lockfile, foundry.toml, remappings.txt, or Solidity imports..."
          className="w-full px-3.5 py-3 rounded-xl text-xs font-mono border focus:outline-none focus:border-violet-500 resize-y"
          style={{ backgroundColor: "var(--qs-code-bg)", color: "var(--qs-text)" }}
        />

        <label className="flex items-start gap-2.5 text-xs cursor-pointer" style={{ color: "var(--qs-text-secondary)" }}>
          <input
            type="checkbox"
            checked={enableOsvLookup}
            onChange={(e) => setEnableOsvLookup(e.target.checked)}
            className="mt-0.5 accent-violet-600"
          />
          <span>
            <strong style={{ color: "var(--qs-text)" }}>Query OSV.dev for known advisories (optional, OFF by default).</strong>{" "}
            Sends only pinned npm package names & versions to <code>api.osv.dev</code>—never source code. Zero CVEs are ever fabricated if offline.
          </span>
        </label>

        {error && (
          <div className="rounded-lg px-3.5 py-2.5 text-xs border border-red-500/35 bg-red-500/10 text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-90 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Analyzing...
              </>
            ) : (
              <>
                <PackageSearch className="w-4 h-4" /> Analyze Dependencies
              </>
            )}
          </button>
        </div>
      </form>

      {/* Active Result */}
      {activeScan && (
        <div className="qs-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">
                Results: {activeScan.fileName}{" "}
                <span className="text-xs font-mono" style={{ color: "var(--qs-text-muted)" }}>
                  ({activeScan.manifestType})
                </span>
              </h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--qs-text-muted)" }}>
                {activeScan.osvLookupNote}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="qs-card-elevated p-3">
              <div style={{ color: "var(--qs-text-muted)" }}>Parsed Entries</div>
              <div className="text-xl font-semibold tabular-nums">{activeScan.totalPackagesParsed}</div>
            </div>
            <div className="qs-card-elevated p-3">
              <div style={{ color: "var(--qs-text-muted)" }}>Crypto Libraries</div>
              <div className="text-xl font-semibold text-blue-400 tabular-nums">{activeScan.cryptoPackagesCount}</div>
            </div>
            <div className="qs-card-elevated p-3">
              <div style={{ color: "var(--qs-text-muted)" }}>Confirmed Vulns</div>
              <div className="text-xl font-semibold text-red-400 tabular-nums">
                {activeScan.confirmedVulnerabilitiesCount}
              </div>
            </div>
            <div className="qs-card-elevated p-3">
              <div style={{ color: "var(--qs-text-muted)" }}>Outdated / Compat</div>
              <div className="text-xl font-semibold text-amber-400 tabular-nums">
                {activeScan.compatibilityConcernsCount}
              </div>
            </div>
          </div>

          {(activeScan.items as DependencyFinding[]).length === 0 ? (
            <p className="text-sm py-2" style={{ color: "var(--qs-text-muted)" }}>
              No cryptographic libraries, outdated patterns, or confirmed advisories matched in this manifest.
            </p>
          ) : (
            <div className="divide-y">
              {(activeScan.items as DependencyFinding[]).map((item, idx) => {
                const badge = CATEGORY_BADGE[item.category];
                return (
                  <div key={`${item.name}-${idx}`} className="py-3 space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <span className="font-mono font-semibold">
                        {item.name}@{item.version}
                      </span>
                      {item.advisoryId && (
                        <span className="font-mono text-red-400">{item.advisoryId}</span>
                      )}
                    </div>
                    <p style={{ color: "var(--qs-text-secondary)" }}>{item.summary}</p>
                    {item.compatibilityNote && (
                      <p style={{ color: "var(--qs-text-muted)" }}>{item.compatibilityNote}</p>
                    )}
                    {item.referenceUrl && (
                      <a
                        href={item.referenceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-400 hover:underline inline-flex items-center gap-1"
                      >
                        Reference <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Saved History */}
      <div className="qs-card p-5 space-y-3">
        <h2 className="text-sm font-semibold">Recent Library Scans</h2>
        {loadingHistory ? (
          <div className="text-xs" style={{ color: "var(--qs-text-muted)" }}>Loading...</div>
        ) : history.length === 0 ? (
          <div className="text-xs" style={{ color: "var(--qs-text-muted)" }}>No library scans stored yet.</div>
        ) : (
          <div className="divide-y">
            {history.map((s) => (
              <div key={s.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveScan(s)}
                  className="text-left font-medium text-blue-400 hover:underline"
                >
                  {s.fileName} ({s.manifestType}) — {s.totalPackagesParsed} pkgs, {s.cryptoPackagesCount} crypto
                </button>
                <div className="flex items-center gap-3">
                  <span style={{ color: "var(--qs-text-muted)" }}>
                    {new Date(s.createdAt).toLocaleString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDelete(s.id)}
                    className="text-red-400 hover:opacity-80"
                    aria-label="Delete dependency scan"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
