# API Documentation (Phase 1 — Internal Local Routes)

> **Note:** These are internal Next.js Route Handlers used by the local QuantaShield web UI. Public authenticated API v1, API keys, rate limits, CLI, and OpenAPI specs are planned for **Phase 6 (Module J)**.

## `GET /api/health`
Checks server and SQLite database health.
- **Response `200`:** `{ ok: true, name, scannerVersion, rulesVersion, database, timestamp }`

## `GET /api/qms/status`
Performs live read-only probes against QMS Testnet RPC (`https://rpc.testnet.qms.finance`) and Blockscout Explorer (`https://testnet.qmsscan.io/api/v2/stats`).
- **Response `200`:**
  - `rpc`: `{ ok, url, chainId, chainIdMatches, blockNumber, clientVersion, latencyMs, error }`
  - `explorer`: `{ ok, url, finalizedBlockNumber, averageBlockTimeMs, totalTransactions, totalAddresses, error }`

## `GET /api/scans`
Lists stored scans (most recent first).
- Query param `?summary=1` returns aggregated `DashboardSummary` (`totalScans`, `severityTotals`, `averageReadinessScore`, `recentScans`, `recentFindings`).

## `POST /api/scans`
Creates and executes a deterministic static AST scan. Accepts one of three discriminated `mode` bodies (validated via Zod):

1. **Paste Solidity:** `{ mode: "paste", sourceCode, fileName?, targetLabel?, retainSource? }`
2. **Upload `.sol` files:** `{ mode: "upload", files: [{ path, content }], targetLabel?, retainSource? }` *(max 25 files, 512 KB/file, 2 MB total, `.sol` only, path-traversal protected)*
3. **QMS Testnet address:** `{ mode: "address", contractAddress: "0x...", targetLabel?, retainSource? }` *(strict 40-hex regex + allowlisted HTTPS hosts)*

- **Response `201`:** `{ scan, lookup? }`
- **Errors:** `400` validation/path/extension error, `413` size limit exceeded, `500` unexpected failure.

## `DELETE /api/scans`
Permanently deletes ALL locally stored scans (cascading files, findings, reviews, scores).

## `GET /api/scans/:id`
Returns full scan detail (`scan`, `methodologyNote`, `limitationsNote`, `durationMs`, `files`, `categories`, `findings` with `latestReview`). Returns `404` if not found.

## `DELETE /api/scans/:id`
Permanently deletes one scan and all linked records.

## `POST /api/findings/:id/review`
Appends an immutable review record without modifying original scanner evidence.
- **Body:** `{ status: "confirmed" | "dismissed" | "reviewed" | "reopened", note: string }`
- Note is **required (min 3 chars)** when `status === "dismissed"`.
- **Response `201`:** `{ review }`

## `GET /api/migration?scanId=<id>` *(Phase 2)*
Builds a deterministic, NIST-grounded PQ migration plan from stored scan findings (excluding dismissed findings).
- **Response `200`:** `{ plan }`

## `GET /api/libraries` | `POST /api/libraries` | `DELETE /api/libraries?id=<id>` *(Phase 2)*
Lists, runs, or deletes static dependency manifest scans (`package.json`, `package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`, `foundry.toml`, `remappings.txt`, Solidity imports).
- **POST Body:** `{ fileName, content, enableOsvLookup?: boolean }` (`enableOsvLookup` defaults to `false`).

## `GET /api/compare?base=<id>&target=<id>` *(Phase 2)*
Computes reproducible finding diffs (new, resolved, changed severity, PQ/category deltas, version comparability warnings) between two stored scans.

## `GET /api/reports` | `POST /api/reports` *(Phase 3)*
Lists or creates shareable Contract Security Passports (`visibility: "public" | "private"`). Private passports return their raw token **once** and store only its SHA-256 hash.

## `GET /api/reports/:slug` | `DELETE /api/reports/:slug` *(Phase 3)*
Retrieves a passport JSON (or `?format=sarif` for SARIF v2.1.0). Private passports require `?token=...` or `x-passport-token`.

## `POST /api/reports/verify` *(Phase 3)*
Recomputes canonical SHA-256 over stored or supplied payload JSON to verify integrity against tampering.

## `GET /api/monitoring` | `POST /api/monitoring` | `DELETE /api/monitoring?id=<id>` *(Phase 6)*
Manages the QMS Testnet contract watchlist (`label`, `contractAddress`, `intervalMinutes`).

## `POST /api/monitoring/:id/check` *(Phase 6)*
Runs a live read-only QMS RPC/Explorer snapshot check and compares bytecode hash, EIP-1967 implementation slots, and verification status against the previous run.

## `POST /api/v1/scan` *(Phase 6 — Developer API)*
Machine-readable scan endpoint used by `cli/quantashield.mjs` and CI/CD pipelines.
- **Body:** `{ files: [{ path, content }], format?: "json" | "sarif", failOn?: "critical" | "high" | "medium" | "low" | "none" }`
- **Auth:** Enforces `x-api-key` or `Authorization: Bearer <key>` via `timingSafeEqual` when `QUANTASHIELD_API_KEY` env var is set.
- **Rate limit:** 30 req/min per IP (in-memory MVP).
