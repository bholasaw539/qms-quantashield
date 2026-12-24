"use client";

import React, { useEffect, useState } from "react";
import { Activity, AlertTriangle, Loader2, Play, Plus, Trash2 } from "lucide-react";
import type { StoredMonitor, StoredMonitorRun } from "@/lib/db";

interface MonitorWithRuns extends StoredMonitor {
  recentRuns: StoredMonitorRun[];
}

export default function MonitoringPage() {
  const [monitors, setMonitors] = useState<MonitorWithRuns[]>([]);
  const [schedulerNote, setSchedulerNote] = useState("");
  const [label, setLabel] = useState("");
  const [contractAddress, setContractAddress] = useState("");
  const [intervalMinutes, setIntervalMinutes] = useState(60);
  const [loading, setLoading] = useState(true);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/monitoring", { cache: "no-store" });
      const data = await res.json();
      setMonitors(data.monitors ?? []);
      setSchedulerNote(data.schedulerNote ?? "");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/monitoring", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label, contractAddress, intervalMinutes }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error || `HTTP ${res.status}`);
      return;
    }
    setLabel("");
    setContractAddress("");
    await load();
  };

  const handleRunCheck = async (id: string) => {
    setCheckingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/monitoring/${id}/check`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Check failed.");
    } finally {
      setCheckingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/monitoring?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) setMonitors((prev) => prev.filter((m) => m.id !== id));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2.5">
          <Activity className="w-6 h-6 text-blue-400" />
          Contract Monitoring & Drift Detection
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--qs-text-secondary)" }}>
          Track QMS Testnet contracts for bytecode changes, EIP-1967 proxy implementation upgrades, and verification status changes.
        </p>
      </div>

      <div className="qs-card p-3.5 border-amber-500/30 flex items-start gap-2.5 text-xs" style={{ color: "var(--qs-text-secondary)" }}>
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <span>
          <strong>Honest Scheduler Status:</strong> {schedulerNote || "On-demand checks are live via 'Run Check Now' or external cron calling POST /api/monitoring/:id/check. A persistent background daemon is required for automatic 24/7 polling in production."}
        </span>
      </div>

      <form onSubmit={handleAdd} className="qs-card p-5 space-y-3">
        <h2 className="text-sm font-semibold">Add Contract to Watchlist</h2>
        <div className="grid md:grid-cols-4 gap-3">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label (e.g., QwapRouter)"
            className="px-3 py-2 rounded-lg text-sm border bg-transparent"
            required
          />
          <input
            type="text"
            value={contractAddress}
            onChange={(e) => setContractAddress(e.target.value)}
            placeholder="0x59ca63b6c1e0b42377edb27d93aa9c1a211f1cb1"
            className="px-3 py-2 rounded-lg text-sm font-mono border bg-transparent md:col-span-2"
            required
          />
          <select
            value={intervalMinutes}
            onChange={(e) => setIntervalMinutes(Number(e.target.value))}
            className="px-3 py-2 rounded-lg text-sm border"
            style={{ backgroundColor: "var(--qs-surface-elevated)", color: "var(--qs-text)" }}
          >
            <option value={15}>Target: every 15m</option>
            <option value={60}>Target: every 1h</option>
            <option value={360}>Target: every 6h</option>
            <option value={1440}>Target: daily</option>
          </select>
        </div>
        {error && <p className="text-xs text-red-400">{error}</p>}
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600"
        >
          <Plus className="w-3.5 h-3.5" /> Add Monitor
        </button>
      </form>

      {loading ? (
        <div className="qs-card p-10 text-center text-sm" style={{ color: "var(--qs-text-muted)" }}>
          Loading watchlist...
        </div>
      ) : monitors.length === 0 ? (
        <div className="qs-card p-10 text-center text-sm" style={{ color: "var(--qs-text-muted)" }}>
          No contracts in your watchlist yet.
        </div>
      ) : (
        <div className="space-y-4">
          {monitors.map((m) => (
            <div key={m.id} className="qs-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold">{m.label}</h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase border">
                      {m.lastStatus}
                    </span>
                  </div>
                  <div className="font-mono text-xs" style={{ color: "var(--qs-text-muted)" }}>
                    {m.contractAddress} · Target interval: {m.intervalMinutes}m
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={checkingId === m.id}
                    onClick={() => handleRunCheck(m.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-blue-500/40 text-blue-400 hover:bg-blue-500/10 disabled:opacity-50"
                  >
                    {checkingId === m.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    Run Check Now
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(m.id)}
                    className="text-red-400 hover:opacity-80 p-1.5"
                    aria-label="Delete monitor"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {m.recentRuns.length > 0 && (
                <div className="qs-card-elevated p-3 divide-y text-xs">
                  {m.recentRuns.map((run) => (
                    <div key={run.id} className="py-1.5 flex flex-wrap justify-between gap-2">
                      <span>
                        <strong className="uppercase">{run.status}</strong>:{" "}
                        {run.error ?? (run.changes.length > 0 ? run.changes.join(" ") : "No on-chain drift detected.")}
                      </span>
                      <span style={{ color: "var(--qs-text-muted)" }}>
                        {new Date(run.checkedAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
