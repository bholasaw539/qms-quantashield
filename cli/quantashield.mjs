#!/usr/bin/env node
/**
 * QMS QuantaShield CLI (Phase 6 — Module J)
 * Usage:
 *   node cli/quantashield.mjs <file.sol> [--api-url http://localhost:3000] [--format json|sarif] [--fail-on critical|high|medium|low|none]
 */
import { readFileSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const targetFile = args.find((a) => !a.startsWith("--"));
const getFlag = (name, fallback) => {
  const idx = args.indexOf(name);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
};

if (!targetFile) {
  console.error("Usage: node cli/quantashield.mjs <Contract.sol> [--api-url URL] [--format json|sarif] [--fail-on high]");
  process.exit(2);
}

const apiUrl = getFlag("--api-url", process.env.QUANTASHIELD_API_URL || "http://localhost:3000");
const format = getFlag("--format", "json");
const failOn = getFlag("--fail-on", "none");
const apiKey = process.env.QUANTASHIELD_API_KEY || "";

const content = readFileSync(path.resolve(targetFile), "utf8");
const headers = { "Content-Type": "application/json" };
if (apiKey) headers["x-api-key"] = apiKey;

const res = await fetch(`${apiUrl.replace(/\/$/, "")}/api/v1/scan`, {
  method: "POST",
  headers,
  body: JSON.stringify({
    files: [{ path: path.basename(targetFile), content }],
    format,
    failOn,
  }),
});

const data = await res.json();
if (!res.ok) {
  console.error("QuantaShield scan error:", data?.error || `HTTP ${res.status}`);
  process.exit(2);
}

console.log(JSON.stringify(format === "sarif" ? data.sarif : data, null, 2));
if (data.thresholdExceeded) {
  console.error(`Threshold exceeded (--fail-on ${failOn}).`);
  process.exit(1);
}
