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

      <div className="qs-card p-5 space-y-3 overflow-x-auto">
        <h2 className="text-sm font-semibold">API v1 Response & Error Codes</h2>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b" style={{ color: "var(--qs-text-muted)" }}>
              <th className="py-2 pr-3 font-medium">HTTP Status</th>
              <th className="py-2 pr-3 font-medium">Meaning</th>
              <th className="py-2 font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ color: "var(--qs-text-secondary)" }}>
            <tr><td className="py-2 pr-3 font-mono text-emerald-400">200</td><td className="py-2 pr-3">Scan completed</td><td className="py-2">Inspect <code>thresholdExceeded</code>, <code>findings</code>, or <code>sarif</code></td></tr>
            <tr><td className="py-2 pr-3 font-mono text-amber-400">400</td><td className="py-2 pr-3">Invalid JSON, path traversal, or binary input</td><td className="py-2">Fix request payload matching Zod schema</td></tr>
            <tr><td className="py-2 pr-3 font-mono text-red-400">401</td><td className="py-2 pr-3">Missing/invalid API key</td><td className="py-2">Pass <code>x-api-key</code> or <code>Bearer</code> matching server <code>QUANTASHIELD_API_KEY</code></td></tr>
            <tr><td className="py-2 pr-3 font-mono text-amber-400">413</td><td className="py-2 pr-3">Payload exceeds size limit</td><td className="py-2">Keep files ≤ 512 KB and total ≤ 2 MB</td></tr>
            <tr><td className="py-2 pr-3 font-mono text-orange-400">429</td><td className="py-2 pr-3">Rate limit exceeded (30 req/min/IP)</td><td className="py-2">Back off and retry after 60 seconds</td></tr>
          </tbody>
        </table>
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
