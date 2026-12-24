# QMS QuantaShield — System Architecture

> **Status:** Phase 0 Planning Draft (Awaiting Approval — No Application Code Written Yet)  
> **Last Verified Research Date:** 2026-12-24  
> **Product Positioning:** Independent builder project — *not* officially developed, approved, audited, or endorsed by QMS Network.

---

## 1. Plain-Language Summary

Think of **QMS QuantaShield** like an automated building inspector for smart contracts:

1. A developer pastes Solidity code, uploads `.sol` files, or enters a QMS Testnet contract address.
2. QuantaShield reads the code **without ever running it** (just like reading a blueprint instead of turning on the electricity).
3. A modular **Analysis Engine** checks the blueprint for cryptographic dependencies (like `ECDSA`, `ecrecover`, `secp256k1`), signature safety patterns, upgradeability, and QMS-specific behavior (like `block.prevrandao` returning `0`).
4. Results are saved in a **local database** with a unique Scan ID, source fingerprint (SHA-256 hash), scanner version, and rule version so scans are reproducible and comparable over time.
5. The **Web Dashboard** displays findings, transparent Post-Quantum (PQ) readiness scores, remediation guidance, and shareable Security Passports — never fabricating numbers or showing fake live status.

---

## 2. Technology Stack Comparison & Selection

During workspace inspection on **2026-12-24**, we discovered:

- **Node.js `v26.15.1`** and **npm `v11.21.3`** are already installed.
- **Python is NOT installed** (only the Windows Store stub exists).
- **Git, `solc`, `forge`, and `slither` are NOT installed.**
- Windows PowerShell execution policy blocks `npm.ps1` (commands should use `npm.cmd` or `cmd /c npm` until adjusted).

### Option Comparison (Simple Trade-Offs)

| Option | Pros | Cons | Verdict |
| --- | --- | --- | --- |
| **Option A: Unified Next.js + TypeScript Full-Stack** *(Frontend + API Route Handlers + TS Analyzer + SQLite)* | Works immediately with installed Node.js; one language (`TypeScript`) for everything; simpler for a beginner to run (`1` command instead of `2` servers); easy to test and deploy; MIT-licensed Solidity AST parser (`@solidity-parser/parser`) and `solc-js` run right inside Node. | Cannot natively call Python-only Slither directly inside the same process; very heavy AST jobs need careful worker/timeout handling. | **RECOMMENDED for MVP (Phases 1–5)** |
| **Option B: Next.js Frontend + Python FastAPI Backend** | Native access to Python tools like Slither and scientific libraries. | Requires installing and maintaining Python, `pip`, virtualenvs, and two separate servers (`npm` + `uvicorn`); higher complexity and more failure points on Windows; Slither is AGPL-3.0 (SaaS licensing obligations). | Better deferred as an **optional isolated CLI/worker adapter** in Phase 6 |

### Recommended MVP Stack

| Layer | Technology | Why It Fits | License |
| --- | --- | --- | --- |
| **Frontend & UI** | Next.js (App Router) + React + TypeScript + Tailwind CSS | Modern, fast, responsive, accessible components; standard SaaS structure; built-in server API routes. | MIT |
| **UI Components & Charts** | Reusable accessible primitives + lightweight icons (`lucide-react`) + real-data charts (`recharts`) | Clean dark cybersecurity SaaS aesthetic without heavy bloated dependencies. | MIT / ISC |
| **Backend API** | Next.js Route Handlers (`src/app/api/**`) + `zod` input validation | Same repo & server as frontend; strict validation of every request payload and file upload. | MIT |
| **Solidity AST Analysis** | `@solidity-parser/parser` (primary AST) + optional `solc` (`solc-js`) compiler diagnostics | Deterministic parsing without running untrusted code; works pure JS/WASM without native toolchain installs. | MIT |
| **Static Analysis (External)** | **Slither** *(NOT bundled in MVP)* | Powerful detector suite, **but AGPL-3.0 licensed**. If offered over a network as SaaS, AGPL-3.0 triggers source-disclosure obligations. | **AGPL-3.0** (defer / optional local CLI) |
| **Blockchain Integration** | `viem` + `fetch` to QMS Explorer Blockscout V2/V1 API | Modern, strictly typed TypeScript EVM client with small bundle size and clean RPC error handling. | MIT |
| **Database (MVP → Prod)** | **SQLite** (local MVP; e.g., `node:sqlite` or `better-sqlite3` — verify Node 26 compatibility at Phase 1 start!) → **PostgreSQL** (production) | Zero-setup local persistence for scan history, review decisions, and reports; clean repository abstraction makes migrating to Postgres straightforward. | MIT / Public Domain |
| **PDF / Report Export** | Server-side/printable HTML-to-PDF or lightweight PDF lib (Phase 3) + JSON + SARIF | Keeps MVP fast; Phase 3 adds downloadable PDF and SARIF v2.1.0 for CI workflows. | MIT |
| **Testing** | `vitest` (unit & rule tests) + Playwright / browser verification | Fast TypeScript test runner covering scanner rules, API validation, failure cases, and benchmark contracts. | MIT / Apache-2.0 |

> **Important Note on Node.js v26 Compatibility:** Before installing Phase 1 packages, we will confirm that the chosen Next.js, Tailwind, and SQLite driver versions install cleanly on Node `v26.15.1` (preferring pure-JS or built-in `node:sqlite` over native C++ addons if Windows build tools are absent). If any ecosystem tool requires Node 20/22 LTS, we will inform you and ask before proceeding.

---

## 3. High-Level Architecture Diagram

```mermaid
flowchart TD
    User["Developer Browser (Desktop / Tablet / Mobile)"]
    UI["Next.js App Shell & Modules (A-J)"]
    API["Validated API Route Handlers (/api/* + Zod)"]
    JobGuard["Upload Guard, Limits & Timeout Controller"]
    Engine["Modular Static Analysis Engine (Pure AST + Rules)"]
    PQ["PQ Readiness Scorer & Migration Advisor"]
    Deps["Dependency Manifest Analyzer (Phase 2)"]
    Chain["QMS Integration Client (viem + Blockscout V2/V1)"]
    DB[("SQLite (MVP) / PostgreSQL (Prod)")]
    QMSRPC["QMS Testnet RPC (https://rpc.testnet.qms.finance)"]
    QMSExp["QMS Blockscout Explorer (https://testnet.qmsscan.io)"]

    User --> UI
    UI --> API
    API --> JobGuard
    JobGuard --> Engine
    JobGuard --> Deps
    API --> Chain
    Chain --> QMSRPC
    Chain --> QMSExp
    Engine --> PQ
    Engine --> DB
    PQ --> DB
    Deps --> DB
    API --> DB
```

### Key Architectural Boundary: Zero Code Execution
Uploaded Solidity code and fetched verified source code are **always treated as untrusted text**. They are parsed into data structures (ASTs) and matched against deterministic rules. They are **never** executed, deployed, or passed into shell commands.

---

## 4. Database Design (Conceptual — MVP SQLite)

To guarantee **reproducible scanning** (Section 15.D) and **immutable false-positive management** (Section 15.C), original scanner findings and user review decisions are stored in **separate tables**:

```mermaid
erDiagram
    SCANS ||--o{ SCAN_FILES : includes
    SCANS ||--o{ FINDINGS : produces
    SCANS ||--o{ CATEGORY_SCORES : summarizes
    FINDINGS ||--o{ FINDING_REVIEWS : reviewed_by
    SCANS ||--o| REPORTS : generates
    DEPENDENCY_SCANS ||--o{ DEPENDENCY_ITEMS : contains

    SCANS {
        string id PK
        string source_type "paste | upload | address"
        string target_label
        string contract_address "nullable"
        string network "local | qms-testnet"
        int chain_id "nullable (19480)"
        string source_hash "SHA-256 fingerprint"
        string scanner_version
        string rules_version
        string compiler_version "nullable"
        string analysis_config_json
        string status "queued | running | completed | failed"
        string limitation_notes
        string created_at
        int retain_source "0 or 1 (privacy control)"
    }
    SCAN_FILES {
        string id PK
        string scan_id FK
        string file_path
        string file_hash
        int line_count
        string content "nullable if retention disabled"
    }
    FINDINGS {
        string id PK
        string scan_id FK
        string rule_id
        string fingerprint "stable hash for scan comparison"
        string classification "confirmed_pattern | potential_risk | heuristic_warning | informational"
        string severity "critical | high | medium | low | info"
        string confidence "high | medium | low"
        string category
        string title
        string file_path
        int line_start
        int line_end
        string evidence
        string explanation
        string impact
        string remediation
        string references_json
    }
    FINDING_REVIEWS {
        string id PK
        string finding_id FK
        string status "confirmed | dismissed | reviewed | reopened"
        string note
        string created_at
    }
    CATEGORY_SCORES {
        string id PK
        string scan_id FK
        string category
        float score "nullable when insufficient data"
        float max_score
        string data_status "assessed | partial | missing_info"
        string rationale
    }
    REPORTS {
        string id PK
        string scan_id FK
        string share_slug UK
        string visibility "private | public"
        string access_token_hash "nullable for private"
        string integrity_hash "SHA-256 of canonical report JSON"
        string created_at
    }
```

### Why This Schema Works Well
- **Never alters original evidence:** When a user dismisses a false positive, a new row is added to `FINDING_REVIEWS`; the original `FINDINGS` row stays untouched.
- **Privacy by default:** `retain_source` lets users choose whether raw Solidity source is stored at all. Deleting a scan cascades and removes its files, findings, scores, and reports.
- **Reproducibility & comparison:** `source_hash`, `scanner_version`, `rules_version`, and `findings.fingerprint` let QuantaShield accurately diff two scans (new / resolved / changed severity) and warn when scanner versions differ.

---

## 5. Verified QMS Network Integration & Technical Facts

Every QMS-specific claim below was checked directly against official documentation and live endpoints on **2026-12-24**.

### A. Verified Live Network Parameters

| Parameter | Value | Verification Source | Verified On | Status |
| --- | --- | --- | --- | --- |
| Network Name | `QMS Testnet` (QMS v1 / Testnet 2) | [Network and RPC](https://docs.qms.finance/for-developers/network-and-rpc/) | 2026-12-24 | Verified (Official Docs) |
| Chain ID | `19480` (`0x4c18`) | Docs + live `eth_chainId` → `"0x4c18"` | 2026-12-24 | **Verified Live** |
| HTTPS RPC | `https://rpc.testnet.qms.finance` | Docs + live `eth_blockNumber` → `208592` (`0x32ed0`) | 2026-12-24 | **Verified Live** |
| WebSocket RPC | `wss://rpc.testnet.qms.finance` | [Network and RPC](https://docs.qms.finance/for-developers/network-and-rpc/) | 2026-12-24 | Documented (Not yet WS-probed) |
| RPC Client Version | Docs state execution client is a **fork of Reth**; live `web3_clientVersion` returned **`Geth/v10.0.0/drpc`** | Docs vs live RPC gateway (dRPC) | 2026-12-24 | Verified (Note gateway discrepancy) |
| Currency Symbol | `QMS` | [Network and RPC](https://docs.qms.finance/for-developers/network-and-rpc/) | 2026-12-24 | Verified (Official Docs) |
| Target Block Time | `10 s` (live explorer avg: `~9.25 s`) | Docs + `/api/v2/stats` | 2026-12-24 | **Verified Live** |
| Block Explorer | `https://testnet.qmsscan.io` (modified Blockscout) | Docs + live HTTP 200 | 2026-12-24 | **Verified Live** |
| Faucet / Status | `https://faucet.testnet.qms.finance` / `https://status.testnet.qms.finance` | [Network and RPC](https://docs.qms.finance/for-developers/network-and-rpc/) | 2026-12-24 | Documented |
| Supported RPC Namespaces | `eth`, `net`, `web3` (**no** `debug`, **no** `trace`) | [Network and RPC](https://docs.qms.finance/for-developers/network-and-rpc/) | 2026-12-24 | Verified (Official Docs) |
| Rate Limits | Public dRPC endpoint is shared and rate-limited per IP (dev/testing only) | [Network and RPC](https://docs.qms.finance/for-developers/network-and-rpc/) | 2026-12-24 | Verified (Official Docs) |

### B. Verified Explorer API Endpoints (Blockscout)

| Endpoint | Purpose | Live Probe Result (2026-12-24) |
| --- | --- | --- |
| `GET https://testnet.qmsscan.io/api/v2/stats` | Network stats (`average_block_time`, `finalized_block_number`, `total_blocks`, `total_transactions`, `gas_prices`) | **HTTP 200 JSON** (e.g. `finalized_block_number: 208606`) |
| `GET https://testnet.qmsscan.io/api/v2/smart-contracts/{address}` | **Primary** verified contract lookup (`name`, `is_verified`, `source_code`, `additional_sources`, `abi`, `compiler_version`, `evm_version`, `proxy_type`, `implementations`, `license_type`, `deployed_bytecode`) | **HTTP 200 JSON** (verified on `0x59ca63b6c1e0b42377edb27d93aa9c1a211f1cb1` — `QwapRouter`, 9 additional sources) |
| `GET https://testnet.qmsscan.io/api?module=contract&action=getsourcecode&address={address}` | **Fallback** Etherscan-compatible V1 contract lookup | **HTTP 200 JSON** (PascalCase schema) |

> **Important Note on Unverified Contracts:** If a contract is **not verified** on `testnet.qmsscan.io`, QuantaShield can still inspect RPC metadata (bytecode existence, bytecode size, EIP-1967 proxy storage slot check via `eth_getStorageAt`), **but will clearly warn that bytecode-only checks are NOT equivalent to source-code analysis**.

### C. Verified EVM Compatibility Differences (Useful for Scanner Rules!)

Source: [EVM Compatibility](https://docs.qms.finance/for-developers/evm-compatibility/) (verified **2026-12-24**):

- **Osaka hard fork active from genesis** (`prague`, `osaka`, and `cancun` bytecode supported).
- **Transaction types:** Type 0 (legacy), 1 (access list), 2 (EIP-1559), 4 (EIP-7702) supported. **Type 3 (EIP-4844 blob) rejected** with `-32003 transaction type not supported`. `BLOBBASEFEE` returns `1 wei`; `BLOBHASH` returns `0`.
- **`PREVRANDAO` returns `0`:** `block.prevrandao` / `block.difficulty` must NOT be used for randomness.
- **Explicit finality tags:** Both `safe` and `finalized` RPC block tags return the last finalized block.
- **Fees:** `eth_gasPrice` returns priority fee + `2×` base fee (Ethereum clients add `1×`).
- **Block rewards:** Paid in the next block via EIP-4895 withdrawals.

### D. CRITICAL Distinction: Live Features vs Roadmap Features

| Feature | Current Status (QMS v1 Testnet) | What QuantaShield MUST Say |
| --- | --- | --- |
| **Proof-of-Useful-Work (Casimir)** | **Live** (solving randomly generated optimization problems) | Do *not* claim commercial client jobs are already live on-chain. |
| **Hybrid PQ Finality (`ML-DSA-44` + `Ed25519`)** | **Live** (permissioned finalizer set; both signatures required; runs asynchronously) | Clearly explain this secures **block finality**, NOT user EVM transactions. |
| **EVM Transaction Signatures** | **Standard Ethereum ECDSA (`secp256k1`)** | **Exact doc quote:** *"Accounts use standard Ethereum signatures. The post-quantum account options described in Why QMS are not part of the current release; there is no way to upgrade an account to post-quantum signatures on QMS Testnet."* |
| **Open Staked Finalizer Set** | **Roadmap** | Label as planned future phase. |
| **Useful-Work Marketplace (QMS v2)** | **Roadmap** | Label as planned QMS v2 release. |
| **PQ Smart Accounts & Account Upgrades** | **Roadmap** | Label as future roadmap — NEVER as deployed. |
| **Freezing Non-Upgraded Accounts + PQ ZK Seed Recovery** | **Roadmap** | Label as long-term design target from White Paper / Why QMS. |
| **Official QMS Public GitHub / PQ Precompile Addresses** | **Unverified** | Do *not* invent repo URLs, precompile addresses, or custom RPC methods. |

---

## 6. Post-Quantum Cryptography Reference Standards

All finalized August 13, 2024:

- **NIST FIPS 203 — ML-KEM** ([csrc.nist.gov/pubs/fips/203/final](https://csrc.nist.gov/pubs/fips/203/final)): Lattice-based **Key-Encapsulation Mechanism** (from CRYSTALS-Kyber). Used for key establishment, *not* digital signatures.
- **NIST FIPS 204 — ML-DSA** ([csrc.nist.gov/pubs/fips/204/final](https://csrc.nist.gov/pubs/fips/204/final)): Lattice-based **Digital Signature Algorithm** (from CRYSTALS-Dilithium). `ML-DSA-44` is used in QMS's hybrid finality layer.
- **NIST FIPS 205 — SLH-DSA** ([csrc.nist.gov/pubs/fips/205/final](https://csrc.nist.gov/pubs/fips/205/final)): Stateless **Hash-Based Digital Signature Algorithm** (from SPHINCS+). Conservative fallback with larger signatures and slower signing.

---

## 7. Open-Source Licensing Summary

| Dependency / Tool | License | Commercial / SaaS Note |
| --- | --- | --- |
| Next.js, React, Tailwind CSS, `zod`, `viem` | MIT | Permissive — safe to use and distribute with attribution. |
| `@solidity-parser/parser` | MIT | Permissive — safe for AST analysis inside QuantaShield. |
| `solc` (`solc-js`) | MIT | Permissive wrapper (note: upstream Solidity C++ compiler is GPL-3.0, check redistribution if bundling binaries). |
| OpenZeppelin Contracts (reference / benchmark) | MIT | Permissive for core smart contract library. |
| **Slither (`crytic/slither`)** | **AGPL-3.0** | **Strong copyleft.** Modifying or offering as a network service requires disclosing source code under AGPL-3.0. **Not bundled in MVP.** |

---

## 8. Branding & Visual Design System

- **Brand Name:** QMS QuantaShield (*short:* QuantaShield)
- **Tagline:** *Prepare Today. Secure the Quantum Future.*
- **Palette:** Dark charcoal background (`#0B0D12` / `#11151E` surfaces), deep purple accents (`#6D28D9` / `#7C3AED`), electric blue highlights (`#3B82F6` / `#60A5FA`), silver-white text (`#E5E7EB` / `#F3F4F6`), muted slate secondary text (`#94A3B8`).
- **Status Colors:** Critical (`#EF4444`), High (`#F97316`), Medium (`#EAB308`), Low (`#38BDF8`), Info (`#94A3B8`), Verified/Pass (`#22C55E`).
- **Logo & Favicon:** Original geometric hexagonal/shield mark containing subtle connected cryptographic nodes (SVG, custom-designed — *never* copying the official QMS logo).
- **Principles:** Clean hierarchy, calm restrained motion, no excessive neon/cyberpunk clutter, no fake terminal effects, accessible contrast, responsive desktop/tablet/mobile layouts, light/dark toggle planned cleanly via CSS variables.
- **Honesty in UI:** Empty states when no scans exist; explicit `Planned` / `Coming Soon` badges on Modules not yet implemented; no dead buttons.

---

## 9. Background Processing & Future Scaling

- **MVP (Phase 1):** Synchronous request handler with strict **input limits** (e.g., max file size 512 KB per file / 2 MB total, max 25 files) and **execution timeout** (e.g., 10 s analysis budget) — fast for typical Solidity contracts and easy to debug.
- **Phase 2+ / Large Projects:** Lightweight async job tracker (`queued` → `running` → `completed` / `failed` in DB) + isolated worker thread/child process with memory and CPU time caps.
- **Production Evolution:** Swap SQLite repository adapter for PostgreSQL; add optional authenticated user accounts, rate limiting, and dedicated dRPC/self-hosted QMS RPC key via server-side environment variables.
