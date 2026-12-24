# QMS QuantaShield — Phased Implementation Plan

> **Status:** Phase 0 Complete (Planning Only) — **STOPPING for your approval before Phase 1.**  
> **Golden Rule:** Every phase ends with a **Phase Acceptance Gate** (automated tests + browser verification + report + your approval). No phase is started until the previous one is approved.

---

## 1. Prerequisites Before Starting Phase 1

During our workspace check (`2026-12-24`), we found:

| Tool | Status Found | Needed For Phase 1? | Plain-Language Reason |
| --- | --- | --- | --- |
| **Node.js `v26.15.1`** | Installed | Yes | Runs Next.js, API routes, scanner engine, and tests. |
| **npm `v11.21.3`** | Installed (`npm.cmd`) | Yes | Installs project packages. *(Note: PowerShell blocks `npm.ps1`, so we use `npm.cmd`.)* |
| **Git** | **Not found** | **Recommended** | Lets us save clean "checkpoint snapshots" after every phase so you can undo mistakes safely. |
| **Python** | Not found | No | Not needed for the TypeScript MVP. Only needed later if you choose to run optional local Slither. |
| **Foundry (`forge`) / `solc` CLI** | Not found | No | Not needed for MVP; AST parsing runs via npm package `@solidity-parser/parser`. |

> **Action before Phase 1 (Optional but strongly recommended):** Install Git for Windows so we can create Git checkpoints after each phase.

---

## 2. Module Scope: MVP vs Future Phases

This maps every requested module (A–J) to *when* it becomes real and usable — so nothing is faked or rushed:

| Module | Name | Phase | MVP Status | Requires Future Infra? |
| --- | --- | --- | --- | --- |
| **A** | Overview Dashboard | Phase 1 | **Real in MVP** (live DB stats, empty state, live QMS RPC/Explorer status) | No |
| **B** | Smart Contract Scanner (paste, `.sol` upload, QMS Testnet address) | Phase 1 | **Real in MVP** (AST rules + Blockscout V2/V1 verified source + proxy check) | Enhanced compiler/Slither adapter in Phase 6 |
| **C** | PQ Readiness Analyzer & Transparent Scoring | Phase 1 | **Real in MVP** (5 categories, transparent weights, missing-info separation) | Refinements in Phase 2 |
| **D** | PQ Migration Assistant | Phase 2 | Labeled `Planned` in Phase 1 nav | No (deterministic rule-to-guidance engine) |
| **E** | Cryptography Library Analyzer (`package.json`, lockfiles, Foundry, imports) | Phase 2 | Labeled `Planned` in Phase 1 nav | Live vuln DB API (e.g., OSV.dev) with offline graceful fallback |
| **F** | Contract Security Passport (share URL, PDF, JSON, SARIF, integrity hash) | Phase 3 | Basic JSON view in Phase 1; full Passport in Phase 3 | Auth/access control if multi-user hosted |
| **G** | Security Knowledge Center (QMS + NIST FIPS 203/204/205 citations) | Phase 4 | Labeled `Planned` in Phase 1 nav | No (curated markdown with last-verified dates) |
| **H** | Interactive Attack Simulator (isolated vulnerable sample lab) | Phase 5 | Labeled `Planned` in Phase 1 nav | Isolated local simulation sandbox (no live networks) |
| **I** | Continuous Security Monitoring | Phase 6 | Labeled `Planned` in Phase 1 nav | **Yes:** background scheduler, DB diff worker, alerting/webhooks |
| **J** | Developer REST API, CLI & GitHub Actions | Phase 6 | Internal API routes in Phase 1; public API/CLI in Phase 6 | **Yes:** API keys, rate limiting, packaged CLI, CI action |

Cross-cutting quality features built progressively:
- **False Positive Management** (`Confirm` / `Dismiss` / `Review note` / `Reopen` with untouched original findings): Core workflow in **Phase 1**, refined in Phase 2.
- **Reproducible Scanning & Scan Comparison**: Fingerprint/metadata stored from **Phase 1**; side-by-side comparison UI in **Phase 2**.
- **Security Benchmark Lab**: Initial controlled sample contracts + test assertions in **Phase 1**; expanded suite + accuracy report page in **Phase 2**.

---

## 3. Detailed Phased Roadmap

### Phase 0 — Research & Architecture *(Current Phase — DONE)*
- **Complexity:** Low
- **Deliverables:** Workspace inspection, live QMS RPC/explorer verification, official docs verification, NIST FIPS 203/204/205 verification, licensing review, and 5 planning docs (`ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`, `DETECTION_RULES.md`, `SECURITY.md`, `PROJECT_STRUCTURE.md`).
- **Gate:** User reviews and approves architecture & dependencies.

---

### Phase 1 — Core MVP (Working Scanner, Readiness & Dashboard)
- **Complexity:** Medium-High
- **Dependencies:** Approved Phase 0 plan; core npm packages (`next`, `react`, `tailwindcss`, `zod`, `viem`, `lucide-react`, `recharts`, `@solidity-parser/parser`, `vitest`).
- **Deliverables:**
  1. Project scaffold, custom geometric QuantaShield SVG logo & favicon, dark charcoal/purple/blue theme (with light/dark CSS tokens).
  2. Responsive navigation shell showing **all 12 navigation items**, with Phase 2–6 modules clearly marked `Planned` (clickable info view explaining scope, never dead buttons).
  3. SQLite persistence layer (tables: `scans`, `scan_files`, `findings`, `finding_reviews`, `category_scores`) with privacy toggle (`retain_source`) and delete-scan feature.
  4. **Module B — Smart Contract Scanner:**
     - Paste Solidity code, upload single/multiple `.sol` files (size/type/path validated), or enter a QMS Testnet contract address.
     - Blockscout V2 primary + V1 fallback integration for verified source & multi-file projects.
     - Proxy/implementation detection (Blockscout metadata + EIP-1967 storage slot RPC check).
     - Honest unverified-contract handling (never pretends bytecode-only == source analysis).
  5. **Modular Detection Engine v1.0** (`DETECTION_RULES.md` core rules: imports, `ECDSA`, `ecrecover`, `secp256k1`, EIP-712/EIP-2612, replay-protection heuristics, signature malleability, `Ed25519`/`ML-DSA`/`ML-KEM`/`SLH-DSA` references, QMS `PREVRANDAO` & blob checks, upgradeability/proxy patterns, public-key assumptions).
  6. **Module C — PQ Readiness Analyzer:** 5-category transparent scoring with methodology, limitations, and explicit "Missing Info vs Confirmed Risk" display.
  7. **Module A — Overview Dashboard:** Real DB totals, severity breakdown chart, PQ summary, recent scans, recent findings, live QMS Testnet connectivity badge (RPC `eth_chainId` / `eth_blockNumber` + Explorer `/api/v2/stats` with real error states), and clean empty state when 0 scans exist.
  8. **Scan History & Finding Review:** View past scans, filter findings, mark `Confirmed` / `Dismissed` / `Reviewed` / `Reopen` with notes, delete scans.
  9. **Automated Tests & Initial Benchmark Contracts** (`contracts-benchmark/`): safe contract, ECDSA permit token, custom `ecrecover`, replay-vulnerable verifier, proxy contract, QMS `prevrandao` contract, malformed Solidity, invalid address, RPC failure mock.
- **Definition of Done:** All tests pass, live QMS address scan verified on `testnet.qmsscan.io`, browser UI inspected with zero critical console/server errors, `README.md` + `TESTING.md` + `ENVIRONMENT_SETUP.md` + `CHANGELOG.md` created.

---

### Phase 2 — Developer Intelligence (Migration, Libraries & Comparison)
- **Complexity:** Medium-High
- **Dependencies:** Approved Phase 1.
- **Deliverables:**
  1. **Module D — PQ Migration Assistant:** Rule-driven migration checklist generator, architecture improvement recommendations, illustrative before/after code snippets (grounded in NIST FIPS 203/204/205 — never auto-replacing production code or falsely claiming drop-in ML-DSA swaps), specialist-review flags.
  2. **Module E — Cryptography Library Analyzer:** Parsers for `package.json`, `package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`, `foundry.toml` / `remappings.txt`, and Solidity imports; OpenZeppelin version detection; real OSV.dev advisory lookup (only when user enables network check, with graceful offline state — zero fabricated CVEs); distinct tags for Confirmed Vulnerability / Outdated / Compatibility Concern / Heuristic Warning.
  3. **Scan Comparison:** Side-by-side diff of two scans (new, resolved, changed severity, dependency deltas, PQ score deltas) with version-mismatch warnings.
  4. **Expanded Detection Rules & Benchmark Accuracy Report:** Measured precision/recall/false-positive results strictly from actual Vitest benchmark runs.
  5. Optional `solc-js` AST/compiler warning enrichment (isolated, timeout-bounded).
- **Gate:** Full unit + integration tests for lockfile parsers, mock OSV responses, scan diffing, and browser verification.

---

### Phase 3 — Contract Security Passport & Advanced Exports
- **Complexity:** Medium
- **Dependencies:** Approved Phase 2.
- **Deliverables:**
  1. **Module F — Contract Security Passport:** Unique scan ID, target/address/network, timestamp, findings summary, severity chart, PQ score, methodology, limitations, and prominent *"Automated Analysis — NOT an Independent Audit or Certification"* disclaimer.
  2. Public/private visibility toggle with hashed access token for private share links.
  3. Canonical JSON **integrity hash (SHA-256)** + verification page to prove a report matches its generated record.
  4. **Exports:** PDF report (printable/downloadable), structured JSON report, and **SARIF v2.1.0** export for GitHub code scanning workflows.
- **Gate:** Verify private link blocks unauthorized access, integrity hash detects tampering, PDF/JSON/SARIF validate against schemas.

---

### Phase 4 — Security Knowledge Center
- **Complexity:** Low-Medium
- **Dependencies:** Approved Phase 3 (can also be built independently if desired).
- **Deliverables:**
  1. **Module G — Security Knowledge Center:** Beginner- and developer-friendly guides covering PQC fundamentals, `ECDSA` vs `ML-DSA`, `Ed25519` vs `ML-DSA-44`, `ML-KEM`, `SLH-DSA`, hybrid finality architecture, **QMS finality signatures vs EVM transaction signatures**, smart contract migration patterns, QMS architecture (live vs roadmap), and verified QMS technical updates.
  2. Every QMS-specific article shows its **official source URL** and **last-verified date**.
  3. Search and topic filtering; zero unverified roadmap claims presented as live.
- **Gate:** Link validation, accuracy audit against official docs, mobile/desktop readability check.

---

### Phase 5 — Interactive Attack Simulator (Safe Educational Lab)
- **Complexity:** High
- **Dependencies:** Approved Phase 4.
- **Deliverables:**
  1. **Module H — Interactive Attack Simulator:** Isolated, local-only educational demonstrations using intentionally vulnerable sample contracts only:
     - Reentrancy demonstration (visual step-by-step state trace + fix)
     - Signature replay demonstration (missing nonce / chainId / domain separator + EIP-712 fix)
     - Access-control mistakes (missing `onlyOwner` / `tx.origin` auth + fix)
     - Unsafe signature validation (zero-address `ecrecover` return / malleability + OZ `ECDSA` fix)
     - Cryptographic dependency walk-through
  2. Deterministic pure-local simulation engine (never touches live QMS RPC, never requests wallets or funds).
  3. Side-by-side vulnerable vs safe Solidity examples.
- **Gate:** Security review ensuring zero external execution/network calls; automated tests verifying each simulation trace matches expected exploit & patched outcomes.

---

### Phase 6 — Advanced Infrastructure (Monitoring, API, CLI & CI/CD)
- **Complexity:** High
- **Dependencies:** Approved Phase 5; production hosting decision (PostgreSQL + scheduler).
- **Deliverables:**
  1. **Module I — Continuous Security Monitoring:** Scheduled checks for contract implementation/proxy upgrades, ownership changes, permission changes, dependency updates, and new advisories using verified RPC/explorer APIs; configurable intervals; scan diff history; notification hooks. *(Marked inactive until scheduler worker is deployed and tested.)*
  2. **Module J — Developer REST API, CLI & GitHub Actions:** Versioned public REST API with API key auth & rate limits; Node CLI scanner (`quantashield scan`); GitHub Actions workflow template with severity thresholds & SARIF upload; `API_DOCUMENTATION.md`.
  3. **Production Hardening:** PostgreSQL migration path, optional user authentication/RBAC, optional isolated Python/Slither adapter (with clear AGPL-3.0 compliance notes), load/concurrency tests, security audit checklist.
- **Gate:** End-to-end API auth/rate-limit tests, CLI exit-code tests, CI workflow dry run, production deployment guide.

---

## 4. Phase Acceptance Gate Template

At the end of every phase, we will **STOP** and report:
1. Features implemented vs still incomplete
2. Files created or modified
3. Automated tests executed (pass/fail counts)
4. Browser verification results & screenshots
5. Backend/API verification (including live QMS Testnet probes where applicable)
6. Known limitations & remaining risks
7. Step-by-step instructions for you to test it yourself

---

## 5. Planned Documentation Set (Section 12)

| File | Status | Purpose |
| --- | --- | --- |
| `ARCHITECTURE.md` | Created (Phase 0) | Stack, data model, QMS verification, licensing |
| `IMPLEMENTATION_PLAN.md` | Created (Phase 0) | Roadmap, phases, gates, scope |
| `DETECTION_RULES.md` | Created (Phase 0) | Rules catalog, scoring formula, benchmarks |
| `SECURITY.md` | Created (Phase 0) | Threat model, privacy policy, upload/API safety |
| `PROJECT_STRUCTURE.md` | Created (Phase 0) | Folder map and conventions |
| `README.md` | Phase 1 | Quick-start beginner guide & feature status table |
| `TESTING.md` | Phase 1 | Test strategy, how to run tests & benchmark results |
| `ENVIRONMENT_SETUP.md` | Phase 1 | Windows setup, env vars, RPC configuration |
| `CHANGELOG.md` | Phase 1 | Versioned change history |
| `API_DOCUMENTATION.md` | Phase 1 (basic) → Phase 6 (full) | Endpoint specs, request/response schemas |

---

## 6. Decisions Needed From You Before Phase 1

1. **Architecture Approval:** Do you approve the **Unified Next.js + TypeScript + SQLite** MVP stack (instead of adding Python FastAPI right away)?
2. **Git Checkpoints:** Would you like to install Git for Windows before Phase 1 so we can save checkpoints, or proceed without Git for now?
3. **Theme Preference:** Dark theme as default with an optional light/dark toggle in Settings — sound good?
4. **Source Storage Default:** Should "Store uploaded source code locally for viewing later" default to **OFF** (maximum privacy, only metadata + line snippets/hashes stored) or **ON** (convenient re-inspection in local MVP)? Either way, users can toggle it per scan and delete anytime.
5. **QMS Testnet Lookup:** Do you approve calling the verified public endpoints (`https://rpc.testnet.qms.finance` and `https://testnet.qmsscan.io/api/v2/*`) from the backend solely for read-only connectivity status and user-requested contract lookups?
