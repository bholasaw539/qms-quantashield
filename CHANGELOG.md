# Changelog

All notable changes to **QMS QuantaShield** are documented here.

## [0.6.1] — 2026-12-30 (Persistent Neon PostgreSQL Backend on Vercel)

### Added & Changed
- **Dual Database Layer (`src/lib/db/{types,sqlite,postgres,index}.ts`):** Added `@neondatabase/serverless` (`v1.2.2`, MIT, 0 vulnerabilities) HTTP adapter for permanent **Neon PostgreSQL** persistence when `DATABASE_URL` or `POSTGRES_URL` is configured (Vercel Production), while keeping zero-config `node:sqlite` fallback for local dev and Vitest tests.
- **Auto-Schema & Atomic Transactions:** Automatically creates tables and indexes on first connection inside an atomic `sql.transaction(...)`; uses parameterized `$1..$N` queries, single-query `DISTINCT ON` review joins, and `RETURNING id` delete checks.
- **Async API & Server Component Migration:** Updated all 13 database-backed API routes, Server Component pages (`/`, `/readiness`), `/api/health` (`database: "postgresql (Neon Serverless)"`), and DB/badge tests to `await` the unified async database facade.
- **Backend-Agnostic UI Copy:** Replaced hardcoded `"SQLite"` labels across Dashboard, History, Scanner, and Settings.

## [0.6.0] — 2026-12-30 (Source Inspector, PQ Gas Estimator, README Badges & Simulator Deep Links)

### Added & Updated
- **Multi-File Source Code Inspector (`SourceCodeBrowser.tsx`):** Integrated directly into `/scans/[id]` with file tabs, line numbers, pure-React Solidity syntax highlighting, severity-colored line highlights, inline rule tags, and **`View in Source`** jump-to-line buttons on every finding card whose source is retained.
- **Interactive PQ Signature Size & EVM Calldata Gas Calculator (`SignatureGasCalculator.tsx`):** Mounted on `/readiness` using exact NIST FIPS 204/205 byte sizes (`ECDSA`, `Ed25519`, `ML-DSA-44/65/87`, `SLH-DSA-SHA2-128s/f`), configurable zero-byte ratio & pubkey toggle, and live QMS Testnet `eth_gasPrice` fetched from `/api/qms/status`. Clearly states calldata-only scope.
- **Dynamic SVG Security Status Badge API (`/api/badge/[slug]`):** Generates crisp SVG shields for public Security Passports (refuses private passports with HTTP 403; labels automated score, not an audit) with live preview and one-click Copy README Markdown snippet on `/passport/[slug]`.
- **Finding → Attack Simulator Deep Links (`src/lib/simulator/mapping.ts`):** Maps 8 high-value rules (`QS-SEC-001/002/007`, `QS-SIG-001/003/004/005`, `QS-CRYPTO-007`) directly to matching isolated labs via **`Simulate →`** links using `/simulator?scenario=<id>` (Suspense-wrapped for static prerendering).
- **Presentation Deck & README Sync:** Updated `public/presentation.html` to a solid-cobalt engineering theme with accurate `v0.6.0` specs (37 AST rules, 7 simulator labs, live `/rules` benchmark lab, QMS RPC parity checks, Source Inspector, PQ Gas Calculator, SVG README badges) and synced `README.md`.
- **Tests:** Added `tests/platform/badge_mapping.test.ts` validating rule-to-simulator mappings and `/api/badge/[slug]` public/private/404/SVG-escaping behavior.

## [0.5.0] — 2026-12-30 (Anti-AI-Slop Engineering Redesign & QMS Dev Transparency)

### Changed & Added
- **Anti-AI-Slop Visual Overhaul:** Replaced rainbow pastel cards, tilted decorative squares, centered marketing hero, and purple-to-blue gradient buttons across all pages with a disciplined, solid-cobalt engineering workbench theme (Dark & Light modes intact). Replaced stale slogans and dev-phase copy (`"in Phase 1"`, `"5 isolated labs"`) with exact technical metadata.
- **Rules Catalog & Live Benchmark Lab (`/rules`, `/api/benchmark`, [catalog.ts](src/lib/analyzer/catalog.ts), [benchmark/index.ts](src/lib/benchmark/index.ts)):** Single-source-of-truth 37-rule AST catalog inspector plus live in-app fixture runner reporting real `PASS/FAIL`, `FP: 0`, `FN: 0`, and runtime `ms`.
- **Live QMS RPC Parity Probes (`/api/qms/status`):** Added live `eth_gasPrice` (Gwei, 2× base-fee rule) and `safe == finalized` block-tag parity verification directly against QMS Testnet RPC.
- **Pure-React Solidity Syntax Highlighter (`SolidityCode.tsx`):** Added safe zero-dependency tokenization (keywords, types, strings, comments, numbers — no `dangerouslySetInnerHTML`) on Scan Detail evidence and Attack Simulator code blocks, plus visual `Copied!` feedback on `Copy Fix`.
- **Tests:** Added `tests/benchmark/catalog_suite.test.ts` (40/40 total tests passing).

## [0.4.0] — 2026-12-25 (Scanner v0.2.0 / Rules v1.1.0 — Product Advancement)

### Added
- **General Solidity Security AST Rules (`QS-SEC-001..007`):** Reentrancy (CEI violation), unchecked low-level `.call`/`.send` return value, `delegatecall` risk, `unchecked {}` arithmetic blocks, unprotected privileged setters & deprecated `selfdestruct`, loop transfer DoS patterns, and AMM spot-reserve (`getReserves`) oracle heuristics.
- **Hash Primitive PQ Rules (`QS-PQ-005`, `QS-PQ-006`):** Identifies 256-bit hashes (`keccak256`/`sha256`, Grover-resistant margin) and legacy 160-bit `ripemd160`.
- **Attack Simulator Expanded (7 Labs):** Added **Spot-Price Oracle Manipulation** and **Unsafe External Call (Unchecked Return Value)**.
- **Migration Assistant Roadmap:** Added visual 5-stage migration roadmap + guidance for all new `QS-SEC-*` and `QS-PQ-006` rules.
- **Dashboard Analytics:** Added real **PQ Readiness Score Trend** (`LineChart`), scan status breakdown (`completed`/`partial`/`failed`), **Top Priority Recommendations**, and FAQ `aria-expanded` accessibility attribute.
- **History, Compare, Passport & Developer UX:** Source-type filter chips on `/history`, `persistentFindings` + **Export Comparison JSON** on `/compare`, **Copy Fix** button on Scan Detail findings, duplicate-submit guard (`inFlightRef`) on `/scanner`, **Copy Hash** + **Final Automated Assessment** on `/passport/[slug]`, **Quantum Primitives Matrix** on `/readiness`, and **API v1 HTTP Error Reference Table** on `/developers`.
- **Visual SaaS Redesign:** Clean atmospheric hero frame, elevated deep-navy focal QMS connectivity panel, window-framed analytics cards, pastel/frosted module cards, and 4-layer isometric QMS stack (preserving all original text, branding, and Dark/Light themes).

## [0.3.0] — 2026-12-24 (Phases 3–6 Complete)

### Added
- **Phase 3 — Contract Security Passport (`/passport`, `/passport/[slug]`, `/api/reports*`):** Public/private shareable reports with hashed private access tokens, canonical **SHA-256 integrity hash** + verification tool, **SARIF v2.1.0** download, JSON download, and crisp print-to-PDF layout.
- **Phase 4 — Security Knowledge Center (`/knowledge`):** 8 cited guides covering NIST FIPS 203 (`ML-KEM`), FIPS 204 (`ML-DSA`), FIPS 205 (`SLH-DSA`), hybrid finality (`ML-DSA-44` + `Ed25519`) vs EVM user signing, QMS Testnet EVM differences, and migration checklists — every article carries official URLs and `lastVerified: 2026-12-24`.
- **Phase 5 — Interactive Attack Simulator (`/simulator`):** 5 isolated local educational labs (Reentrancy, Signature Replay, `tx.origin` Phishing, Unsafe `ecrecover`, 65-Byte PQ Migration Trap) with step-by-step Vulnerable vs Patched traces and side-by-side Solidity code.
- **Phase 6 — Monitoring & Developer Infrastructure (`/monitoring`, `/developers`, `/api/monitoring*`, `/api/v1/scan`, `cli/quantashield.mjs`, `.github/workflows/quantashield.yml`):** Watchlist & live on-chain drift detection (`eth_getCode`, EIP-1967 proxy slot, Blockscout verification), API v1 with optional `QUANTASHIELD_API_KEY` (`timingSafeEqual`) + rate limiter + JSON/SARIF + `failOn` CI threshold, standalone CLI, and GitHub Actions workflow template.
- **Automated Tests:** Added suites for reports/SARIF/hash tampering and knowledge/simulator invariants.

## [0.2.0] — 2026-12-24 (Phase 2 — Developer Intelligence)

### Added
- **Module D — PQ Migration Assistant (`/migration`, `/api/migration`):** Rule-driven migration checklists grounded in NIST FIPS 203/204/205 & QMS docs, illustrative before/after Solidity examples, specialist-review flags, browser-saved checklist progress, and automatic exclusion of dismissed findings.
- **Module E — Cryptography Library Analyzer (`/libraries`, `/api/libraries`):** Static parsers for `package.json`, `package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`, `foundry.toml`, `remappings.txt`, and Solidity imports; OpenZeppelin v4→v5 and legacy Solidity/EVM compatibility checks; optional privacy-first **OSV.dev** live advisory lookup (OFF by default, zero fabricated CVEs); SQLite persistence (`dependency_scans`).
- **Reproducible Scan Comparison (`/compare`, `/api/compare`):** Fingerprint-based diffing across any two stored scans (new, resolved, changed severity, PQ/category score deltas) with version-mismatch comparability warnings.
- **UI Polish from Phase 1 QA:** Improved Light Mode contrast, pure-React inline `bold`/`code` rendering for finding text, and explicit `Compiler` version badge on Scan Detail.
- **Automated Tests:** Added unit tests for migration plans, dependency parsing + OSV mock/offline handling, and scan comparison.

## [0.1.0] — 2026-12-24 (Phase 1 — Core MVP)

### Added
- **Phase 0 Planning Docs:** `ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`, `DETECTION_RULES.md`, `SECURITY.md`, `PROJECT_STRUCTURE.md`.
- **Original Branding:** Geometric hexagonal shield SVG logo & favicon (`public/logo.svg`, `public/favicon.svg`), dark charcoal / deep purple / electric blue theme with Light/Dark toggle.
- **SQLite Persistence (`node:sqlite`):** Tables for `scans`, `scan_files`, `findings`, `finding_reviews`, and `category_scores` with foreign-key cascade delete and opt-in `retain_source` privacy control.
- **QMS Testnet Integration:** Verified read-only `viem` RPC client (`Chain ID 19480`, `rpc.testnet.qms.finance`) + Blockscout V2 primary / V1 fallback contract source fetcher + EIP-1967 proxy slot check + strict SSRF host allowlist.
- **Modular AST Detection Engine (`v1.0.0` rules):** `QS-CRYPTO-001..007`, `QS-SIG-001..006`, `QS-KEY-001..004`, `QS-UPG-001..004`, `QS-PQ-001..004`, and verified QMS rules `QS-QMS-001..003`.
- **PQ Readiness Scorer:** Transparent 5-category weighted methodology separating missing source info (`N/A`) from confirmed risks.
- **Core UI Pages:** Overview Dashboard (Module A), Smart Contract Scanner (Module B), PQ Readiness Analyzer (Module C), Scan History, Scan Detail with False Positive review workflow & JSON export, Settings, and honest `Planned` pages for Modules D–J.
- **Benchmark Lab & Tests:** 9 controlled Solidity sample contracts (`contracts-benchmark/`) + 21 automated Vitest tests (all passing).
- **Documentation:** `README.md`, `ENVIRONMENT_SETUP.md`, `API_DOCUMENTATION.md`, `TESTING.md`.
