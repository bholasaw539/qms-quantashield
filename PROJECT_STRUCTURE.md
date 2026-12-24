# QMS QuantaShield — Proposed Project Structure

> **Status:** Planning Blueprint Only — **No application folders or code files have been created yet.**  
> Currently, only the 5 Phase 0 planning markdown documents exist at the root of `d:\projects\QMS QUANTASHIELD\`.

---

## 1. Proposed Directory Tree (Full Platform)

```text
QMS QUANTASHIELD/
├── ARCHITECTURE.md                 # [Created] System design, stack, QMS facts, licensing
├── IMPLEMENTATION_PLAN.md          # [Created] Phased roadmap (0-6) & acceptance gates
├── DETECTION_RULES.md              # [Created] Rules catalog, scoring formula, benchmarks
├── SECURITY.md                     # [Created] Threat model, privacy & upload safety
├── PROJECT_STRUCTURE.md            # [Created] This file
│
├── README.md                       # [Phase 1] Beginner quick-start & feature matrix
├── TESTING.md                      # [Phase 1] How to run tests + real benchmark results
├── ENVIRONMENT_SETUP.md            # [Phase 1] Windows setup, env vars, RPC guide
├── CHANGELOG.md                    # [Phase 1] Versioned release notes
├── API_DOCUMENTATION.md            # [Phase 1→6] REST API endpoints & schemas
├── .env.example                    # [Phase 1] Safe placeholder env vars (no secrets)
├── .gitignore                      # [Phase 1] Excludes node_modules, .env*, local DB
├── package.json                    # [Phase 1] Scripts & approved dependencies
├── next.config.ts                  # [Phase 1] Next.js config + security headers
├── tsconfig.json                   # [Phase 1] Strict TypeScript configuration
├── vitest.config.ts                # [Phase 1] Automated test configuration
│
├── public/
│   ├── logo.svg                    # [Phase 1] Original QuantaShield geometric shield SVG
│   └── favicon.svg                 # [Phase 1] Original QuantaShield favicon
│
├── data/                           # [Phase 1, gitignored] Local SQLite DB file
│
├── contracts-benchmark/            # [Phase 1] Controlled test contracts (never deployed)
│   ├── SafeCounter.sol
│   ├── StandardPermitToken.sol
│   ├── VulnerableEcrecover.sol
│   ├── HardcodedSigLength.sol
│   ├── CommentedFalsePositive.sol
│   ├── SimpleProxy.sol
│   ├── QmsHazards.sol
│   ├── PluggableVerifier.sol
│   └── Malformed.sol
│
├── src/
│   ├── app/                        # Next.js App Router pages & API routes
│   │   ├── layout.tsx              # [Phase 1] Root shell, fonts, theme provider
│   │   ├── globals.css             # [Phase 1] Design tokens (dark charcoal, purple, blue)
│   │   ├── page.tsx                # [Phase 1] Module A — Overview Dashboard
│   │   ├── scanner/page.tsx        # [Phase 1] Module B — Smart Contract Scanner
│   │   ├── readiness/page.tsx      # [Phase 1] Module C — PQ Readiness Analyzer
│   │   ├── history/page.tsx        # [Phase 1] Scan History & comparison entry
│   │   ├── scans/[id]/page.tsx     # [Phase 1] Scan detail, findings & review actions
│   │   ├── settings/page.tsx       # [Phase 1] Theme, source retention, data delete
│   │   ├── migration/page.tsx      # [Phase 2] Module D — PQ Migration Assistant
│   │   ├── libraries/page.tsx      # [Phase 2] Module E — Crypto Library Analyzer
│   │   ├── compare/page.tsx        # [Phase 2] Side-by-side Scan Comparison
│   │   ├── passport/[slug]/page.tsx# [Phase 3] Module F — Security Passport
│   │   ├── knowledge/page.tsx      # [Phase 4] Module G — Knowledge Center
│   │   ├── simulator/page.tsx      # [Phase 5] Module H — Attack Simulator
│   │   ├── monitoring/page.tsx     # [Phase 6] Module I — Continuous Monitoring
│   │   ├── developers/page.tsx     # [Phase 6] Module J — Developer API & CLI
│   │   └── api/                    # Server-side validated REST endpoints
│   │       ├── health/route.ts     # [Phase 1] App & DB health check
│   │       ├── qms/status/route.ts # [Phase 1] Live QMS RPC + Blockscout stats
│   │       ├── scans/route.ts      # [Phase 1] POST create scan / GET list scans
│   │       ├── scans/[id]/route.ts # [Phase 1] GET scan details / DELETE scan
│   │       ├── findings/[id]/review/route.ts # [Phase 1] POST review decision
│   │       ├── libraries/route.ts  # [Phase 2] Dependency manifest scan
│   │       ├── compare/route.ts    # [Phase 2] Diff two scans
│   │       ├── reports/route.ts    # [Phase 3] Create/verify Security Passports
│   │       └── v1/...              # [Phase 6] Authenticated public developer API
│   │
│   ├── components/                 # Reusable accessible UI building blocks
│   │   ├── layout/                 # Sidebar, Topbar, ThemeToggle, PlannedBadge
│   │   ├── brand/                  # QuantaShieldLogo SVG component
│   │   ├── dashboard/              # StatCard, SeverityChart, NetworkStatusCard
│   │   ├── scanner/                # CodePasteInput, FileDropzone, AddressInput
│   │   ├── findings/               # FindingCard, FindingReviewPanel, CodeEvidence
│   │   ├── readiness/              # CategoryScoreBar, MethodologyPanel
│   │   └── ui/                     # Button, Card, Badge, Table, EmptyState, Tooltip
│   │
│   └── lib/                        # Pure business logic (easy to test!)
│       ├── config.ts               # [Phase 1] Verified QMS constants & safety limits
│       ├── validation.ts           # [Phase 1] Zod schemas, file/path/address guards
│       ├── db/                     # [Phase 1] SQLite connection, migrations, queries
│       ├── qms/                    # [Phase 1] viem RPC client + Blockscout V2/V1 client
│       ├── analyzer/               # [Phase 1] Core modular static analysis engine
│       │   ├── index.ts            # Orchestrates parsing, rules, scoring, fingerprinting
│       │   ├── parser.ts           # @solidity-parser/parser wrapper + timeouts
│       │   ├── types.ts            # Rule, Finding, CategoryScore, ScanResult types
│       │   ├── fingerprint.ts      # SHA-256 source & finding fingerprints
│       │   ├── scorer.ts           # Transparent 5-category PQ readiness scorer
│       │   └── rules/              # One file per rule group (independently testable)
│       │       ├── crypto.ts       # QS-CRYPTO-001 .. 007
│       │       ├── signatures.ts   # QS-SIG-001 .. 006
│       │       ├── keymgmt.ts      # QS-KEY-001 .. 004
│       │       ├── upgradeability.ts # QS-UPG-001 .. 004
│       │       ├── pq.ts           # QS-PQ-001 .. 004
│       │       └── qms.ts          # QS-QMS-001 .. 003
│       ├── migration/              # [Phase 2] PQ Migration checklist & snippet engine
│       ├── dependencies/           # [Phase 2] Manifest/lockfile parsers + OSV client
│       ├── compare/                # [Phase 2] Reproducible scan diffing logic
│       ├── reports/                # [Phase 3] JSON, SARIF v2.1.0, PDF & hash verifier
│       ├── knowledge/              # [Phase 4] Cited QMS & NIST article loader
│       └── simulator/              # [Phase 5] Isolated educational contract traces
│
└── tests/                          # Automated Vitest test suites
    ├── rules/                      # Unit tests for every QS-* detection rule
    ├── benchmark/                  # Runs engine over contracts-benchmark/
    ├── qms/                        # RPC / Blockscout mock & failure tests
    ├── validation/                 # Upload limits, path traversal, bad address tests
    ├── api/                        # Route handler integration tests
    └── dependencies/               # [Phase 2] Lockfile & OSV parsing tests
```

---

## 2. Plain-Language Guide to the Folders

- **`src/app/`** — The pages users click through in the browser *and* the backend API endpoints that do the work safely on the server.
- **`src/components/`** — Reusable visual pieces (buttons, cards, charts, logo, finding cards) so the design stays consistent everywhere.
- **`src/lib/`** — The "brain" of QuantaShield. Keeping analysis logic separate from UI makes it easy to test automatically and reuse later in a CLI or API.
- **`contracts-benchmark/`** — Intentionally safe, vulnerable, and edge-case Solidity sample files used to *prove* the scanner actually works and avoids false positives.
- **`tests/`** — Automated checks we run after every change to catch bugs early.
- **`data/`** — Where your local scan history database lives (kept out of Git so private scan data is never accidentally shared).

---

## 3. Conventions

- **One responsibility per file:** Keep files small, readable, and clearly named.
- **Every rule has an ID & test:** Every rule in `src/lib/analyzer/rules/` maps 1:1 to `DETECTION_RULES.md` and has matching positive + negative test cases in `tests/rules/`.
- **No fabricated placeholders in UI:** Phase 2–6 pages display an honest `Planned` status card describing what is coming and which phase unlocks it — never fake metrics or broken buttons.
- **Clean Git commits (once Git is installed):** One checkpoint tag/commit at the end of each approved phase (e.g., `phase-1-mvp`).
