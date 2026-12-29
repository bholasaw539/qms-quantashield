# QMS QuantaShield

> **Prepare Today. Secure the Quantum Future.**  
> Independent Post-Quantum Smart Contract Security & Readiness Platform.  
> *Disclaimer: Independent builder project — NOT officially developed, approved, audited, or endorsed by QMS Network.*

---

## Feature Status (`v0.6.0` · Scanner `v0.2.0` · Rules `v1.1.0`)

| Module | Name | Status |
| --- | --- | --- |
| **A** | Overview Dashboard (real SQLite totals, severity chart, PQ score trend, live QMS RPC parity probe) | **Working** |
| **B** | Smart Contract Scanner (paste, `.sol` upload, QMS Testnet address + EIP-1967 proxy check) | **Working** |
| **—** | Multi-File Source Inspector (syntax-highlighted lines, severity highlights, jump-to-line from findings) | **Working** |
| **C** | PQ Readiness Analyzer (5-category scoring + NIST FIPS 204/205 Calldata Gas Estimator) | **Working** |
| **—** | Rules Catalog & Live Benchmark Lab (`/rules`, 37 AST rules, in-app fixture runner) | **Working** |
| **—** | Scan History & False Positive Review (source-type filter chips, immutable findings + notes) | **Working** |
| **D** | PQ Migration Assistant (5-stage roadmap, NIST checklists, before/after snippets) | **Working** |
| **E** | Cryptography Library Analyzer (manifests, lockfiles, optional OSV.dev check) | **Working** |
| **—** | Reproducible Scan Comparison (fingerprint diffs, persistent findings, JSON export) | **Working** |
| **F** | Contract Security Passport (PDF print, JSON, SARIF v2.1.0, SHA-256 verifier, SVG README Badge API) | **Working** |
| **G** | Security Knowledge Center (cited QMS + NIST FIPS 203/204/205 guides) | **Working** |
| **H** | Interactive Attack Simulator (7 isolated safe educational labs + deep links from findings) | **Working** |
| **I** | Continuous Security Monitoring (watchlist, RPC/Explorer drift diffing, on-demand + cron trigger*) | **Working*** |
| **J** | Developer REST API v1, CLI (`cli/quantashield.mjs`) & GitHub Actions template | **Working** |

> *Honest deployment notes: (1) On-demand monitoring checks and drift history work live today via **Run Check Now** or external cron calling `POST /api/monitoring/:id/check`. Automatic 24/7 background polling requires a persistent worker process. (2) Persistent database storage automatically uses **Neon Serverless PostgreSQL** whenever `DATABASE_URL` (or `POSTGRES_URL`) is configured (e.g., on Vercel), and falls back to local `node:sqlite` for zero-config local development and tests.*

---

## Quick Start (Beginner-Friendly, Windows)

1. Open PowerShell or Command Prompt inside `d:\projects\QMS QUANTASHIELD`.
2. *(Optional)* Copy `.env.example` to `.env.local` if you want custom settings.
3. Build and start the app (note: we use `npm.cmd` because PowerShell blocks `npm.ps1` by default on many Windows PCs):
   ```cmd
   npm.cmd run build
   npm.cmd run start
   ```
   *(Or for development mode with live reload: `npm.cmd run dev`)*
4. Open **http://localhost:3000** in your browser.
5. Run automated checks anytime:
   ```cmd
   npm.cmd run lint
   npm.cmd test
   ```

---

## Documentation Index

- [ARCHITECTURE.md](ARCHITECTURE.md) — System design, stack comparison, QMS verification, licensing
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) — Phased roadmap (Phases 0–6) and acceptance gates
- [DETECTION_RULES.md](DETECTION_RULES.md) — Full `QS-*` AST detection rules & PQ scoring formula
- [SECURITY.md](SECURITY.md) — Threat model, trust boundaries, privacy & upload safety
- [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md) — Directory map and conventions
- [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md) — Tooling, Git/GitHub guide, environment variables
- [TESTING.md](TESTING.md) — Test suites, benchmark lab, and real execution results
- [API_DOCUMENTATION.md](API_DOCUMENTATION.md) — Internal Phase 1 REST API reference
- [CHANGELOG.md](CHANGELOG.md) — Version history

---

## Key Safety Notes

- Never enter seed phrases, private keys, or wallet passwords.
- Uploaded Solidity source code is parsed into an AST as text — it is **never executed**.
- A high PQ Readiness Score means fewer detected migration blockers, **not** quantum-safety or formal certification.
