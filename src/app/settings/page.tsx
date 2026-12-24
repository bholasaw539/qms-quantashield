"use client";

import React, { useState } from "react";
import { Moon, Shield, Sun, Trash2 } from "lucide-react";
import { useTheme } from "@/components/layout/ThemeProvider";

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleClearAll = async () => {
    if (!window.confirm("Permanently delete ALL locally stored scans, findings, reviews, and source files?")) return;
    setClearing(true);
    setMessage(null);
    try {
      const res = await fetch("/api/scans", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setMessage(`Deleted ${data.deletedCount} scan record(s) from local SQLite storage.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to clear scans.");
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm mt-1" style={{ color: "var(--qs-text-secondary)" }}>
          Appearance, privacy transparency, and local data management.
        </p>
      </div>

      {/* Theme */}
      <div className="qs-card p-5 space-y-3">
        <h2 className="text-sm font-semibold">Appearance Theme</h2>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setTheme("dark")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border ${
              theme === "dark" ? "border-violet-500 bg-violet-500/20 text-violet-200" : ""
            }`}
          >
            <Moon className="w-4 h-4" />
            Dark Charcoal (Default)
          </button>
          <button
            type="button"
            onClick={() => setTheme("light")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border ${
              theme === "light" ? "border-blue-500 bg-blue-500/15 text-blue-600" : ""
            }`}
          >
            <Sun className="w-4 h-4" />
            Light Mode
          </button>
        </div>
      </div>

      {/* Privacy Policy */}
      <div className="qs-card p-5 space-y-2.5 text-xs leading-relaxed" style={{ color: "var(--qs-text-secondary)" }}>
        <h2 className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--qs-text)" }}>
          <Shield className="w-4 h-4 text-emerald-400" />
          Privacy & Data Handling Policy
        </h2>
        <ul className="list-disc list-inside space-y-1">
          <li>Paste & <code>.sol</code> file scans run <strong>100% locally</strong> on your machine — no external AI service receives your code.</li>
          <li>QMS Testnet address scans send only the public <code>0x…</code> address to <code>rpc.testnet.qms.finance</code> and <code>testnet.qmsscan.io</code>.</li>
          <li>Source code retention defaults to <strong>ON</strong> (per your Phase 0 choice) and can be unchecked on every scan.</li>
          <li>QuantaShield never requests seed phrases, private keys, or wallet passwords.</li>
        </ul>
      </div>

      {/* Local Endpoints Info */}
      <div className="qs-card p-5 space-y-2 text-xs">
        <h2 className="text-sm font-semibold">Verified Read-Only QMS Endpoints</h2>
        <div className="grid sm:grid-cols-2 gap-3 pt-1">
          <div className="qs-card-elevated p-3">
            <div style={{ color: "var(--qs-text-muted)" }}>JSON-RPC (Chain ID 19480)</div>
            <div className="font-mono mt-0.5 break-all">https://rpc.testnet.qms.finance</div>
          </div>
          <div className="qs-card-elevated p-3">
            <div style={{ color: "var(--qs-text-muted)" }}>Explorer (Blockscout V2/V1)</div>
            <div className="font-mono mt-0.5 break-all">https://testnet.qmsscan.io</div>
          </div>
        </div>
      </div>

      {/* Danger Zone */}
      <div className="qs-card p-5 border-red-500/25 space-y-3">
        <h2 className="text-sm font-semibold text-red-400">Delete Local Data</h2>
        <p className="text-xs" style={{ color: "var(--qs-text-secondary)" }}>
          Permanently erase all stored scans, findings, review notes, and saved Solidity files from <code>data/quantashield.db</code>.
        </p>
        <button
          type="button"
          onClick={handleClearAll}
          disabled={clearing}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border border-red-500/40 text-red-400 hover:bg-red-500/10 disabled:opacity-50"
        >
          <Trash2 className="w-3.5 h-3.5" />
          {clearing ? "Deleting..." : "Delete All Stored Scans"}
        </button>
        {message && <p className="text-xs text-blue-300">{message}</p>}
      </div>
    </div>
  );
}
