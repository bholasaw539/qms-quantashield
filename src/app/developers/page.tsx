"use client";

import React, { useState } from "react";
import { Copy, Loader2, Play, Terminal } from "lucide-react";

const CLI_EXAMPLE = `node cli/quantashield.mjs contracts-benchmark/VulnerableEcrecover.sol \\
  --api-url http://localhost:3000 \\
  --format sarif \\
  --fail-on high`;

const CURL_EXAMPLE = `curl -X POST http://localhost:3000/api/v1/scan \\
  -H "Content-Type: application/json" \\
  -d '{"files":[{"path":"Test.sol","content":"pragma solidity ^0.8.20; contract T { function r() external view returns (uint) { return block.prevrandao; } }"}],"format":"json","failOn":"high"}'`;

export default function DevelopersPage() {
  const [format, setFormat] = useState<"json" | "sarif">("json");
  const [testing, setTesting] = useState(false);
  const [output, setOutput] = useState<string | null>(null);

  const runLiveTest = async () => {
    setTesting(true);
    setOutput(null);
    try {
      const res = await fetch("/api/v1/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          files: [
            {
              path: "QuickApiTest.sol",
              content: `pragma solidity ^0.8.20; contract QuickApiTest { function r() external view returns (uint256) { return block.prevrandao; } }`,
            },
          ],
          format,
          failOn: "high",
        }),
      });
      const data = await res.json();
      setOutput(JSON.stringify(data, null, 2));
    } catch (err) {
      setOutput(String(err));
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2.5">
          <Terminal className="w-6 h-6 text-violet-400" />
          Developer REST API, CLI & CI/CD
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--qs-text-secondary)" }}>
          Automate QuantaShield checks in terminals, pre-deployment scripts, and GitHub Actions with JSON or SARIF v2.1.0 outputs.
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="qs-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">
              CLI Scanner (<code className="font-mono text-xs">cli/quantashield.mjs</code>)
            </h2>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(CLI_EXAMPLE)}
              className="text-xs inline-flex items-center gap-1 text-blue-400 hover:underline"
            >
              <Copy className="w-3 h-3" /> Copy
            </button>
          </div>
          <pre className="p-3 rounded-lg text-xs font-mono overflow-x-auto border" style={{ backgroundColor: "var(--qs-code-bg)" }}>
            {CLI_EXAMPLE}
          </pre>
          <p className="text-xs" style={{ color: "var(--qs-text-muted)" }}>
            Exits with code <code>1</code> when findings meet or exceed <code>--fail-on</code> threshold. Set <code>QUANTASHIELD_API_KEY</code> env var on both server & CLI to enforce API-key authentication.
          </p>
        </div>

        <div className="qs-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">
              REST API v1 (<code className="font-mono text-xs">POST /api/v1/scan</code>)
            </h2>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(CURL_EXAMPLE)}
              className="text-xs inline-flex items-center gap-1 text-blue-400 hover:underline"
            >
              <Copy className="w-3 h-3" /> Copy
            </button>
          </div>
          <pre className="p-3 rounded-lg text-xs font-mono overflow-x-auto border" style={{ backgroundColor: "var(--qs-code-bg)" }}>
            {CURL_EXAMPLE}
          </pre>
          <p className="text-xs" style={{ color: "var(--qs-text-muted)" }}>
            Rate limit: 30 req/min per IP (in-memory MVP). API secrets are checked server-side via <code>timingSafeEqual</code> and never exposed in frontend code.
          </p>
        </div>
      </div>

      {/* Live API v1 Playground */}
      <div className="qs-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Live API v1 Smoke Test</h2>
          <div className="flex items-center gap-2">
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as "json" | "sarif")}
              className="px-2.5 py-1.5 rounded-lg text-xs border"
              style={{ backgroundColor: "var(--qs-surface-elevated)", color: "var(--qs-text)" }}
            >
              <option value="json">Format: JSON</option>
              <option value="sarif">Format: SARIF v2.1.0</option>
            </select>
            <button
              type="button"
              onClick={runLiveTest}
              disabled={testing}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600"
            >
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              Send Test Request
            </button>
          </div>
        </div>
        {output && (
          <pre
            className="p-3.5 rounded-xl text-[11px] font-mono overflow-auto max-h-80 border"
            style={{ backgroundColor: "var(--qs-code-bg)" }}
          >
            {output}
          </pre>
        )}
      </div>

      <div className="qs-card p-5 text-xs space-y-1.5" style={{ color: "var(--qs-text-secondary)" }}>
        <h2 className="text-sm font-semibold" style={{ color: "var(--qs-text)" }}>
          GitHub Actions Workflow Template
        </h2>
        <p>
          A starter CI workflow has been placed at <code>.github/workflows/quantashield.yml</code>. Point <code>QUANTASHIELD_API_URL</code> at your hosted QuantaShield instance and store <code>QUANTASHIELD_API_KEY</code> in GitHub Secrets before enabling automated PR gates.
        </p>
      </div>
    </div>
  );
}
