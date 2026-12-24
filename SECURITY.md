# QMS QuantaShield — Security Policy & Threat Model

> **Security Posture:** Security is a core product requirement, not an afterthought. All user-supplied source code, uploaded files, dependency manifests, and external API responses are treated as **untrusted input**.

---

## 1. Fundamental Safety Guarantees (Non-Negotiable)

- **NO** seed phrases, private keys, or wallet passwords are ever requested or accepted.
- **NO** wallet connection is required to scan source code, uploaded files, or public contract addresses.
- **NO** uploaded Solidity code is ever executed or deployed.
- **NO** mainnet transactions or real-fund operations are ever performed.
- **NO** user source code is sent to any external AI provider by default.
- **NO** live contracts are attacked or modified (Module H Attack Simulator runs strictly on isolated local sample contracts).
- **NO** claim of official QMS endorsement, certification, or formal security audit.

---

## 2. Threat Model & Trust Boundaries

```mermaid
flowchart LR
    U["Untrusted Input (Paste / .sol Upload / Address / Manifest)"]
    V["Trust Boundary 1: Strict Validation (Zod, Size, Ext, Path, Addr Regex)"]
    A["Trust Boundary 2: Isolated Pure-AST Analyzer (No exec/shell, Timeouts)"]
    E["Trust Boundary 3: External Fetch Allowlist (QMS RPC & Blockscout Only)"]
    S["Trust Boundary 4: Parameterized SQLite Store (Retention Opt-in, Cascade Delete)"]
    O["Trust Boundary 5: Escaped UI & Token-Gated Private Reports"]

    U --> V --> A --> S --> O
    V --> E --> A
```

### Threat Matrix

| # | Threat | Risk | Mitigation Strategy |
| --- | --- | --- | --- |
| 1 | **Malicious uploaded `.sol` file** (crafted AST bombs, deeply nested syntax, huge file, disguised executable) | High | Allowlist extensions (`.sol` in Phase 1; manifest allowlist in Phase 2); enforce max size (512 KB/file, 2 MB/scan) and max file count (25); never execute files; wrap parsing in timeout budget (10 s); reject binary/null-byte content. |
| 2 | **Malformed dependency manifests** (`package.json` / lockfiles in Phase 2, prototype pollution, huge YAML/JSON) | Medium | Parse with strict schemas (`zod`), block `__proto__`/`constructor` keys, size-cap manifests, never run `npm install` on user uploads. |
| 3 | **Command injection** | Critical | **Zero shell execution** (`child_process.exec`) in the MVP scanner. Pure in-process JS/TS AST parsing. Any future optional CLI adapter (Phase 6 Slither) must use strict `execFile` argument arrays, no shell, inside a container sandbox. |
| 4 | **Path traversal** (e.g., `../../.env` inside uploaded filenames) | High | Strip directory components or normalize strictly, reject `..`, absolute paths, drive letters, and reserved Windows names. Uploaded content is stored in DB/memory — **never written directly to executable project paths**. |
| 5 | **Resource exhaustion (DoS / ReDoS / concurrent scans)** | High | Input length caps, avoid catastrophic-backtracking regexes (prefer AST traversal), per-scan time limit, simple concurrency cap on active scans, request rate limiting before public hosting. |
| 6 | **SSRF & unsafe external API responses** | High | Contract address lookup **only** calls fixed, allowlisted origins (`https://rpc.testnet.qms.finance` and `https://testnet.qmsscan.io`) — never arbitrary user-supplied URLs. Validate address strictly against `/^0x[a-fA-F0-9]{40}$/`. Timeout external requests (10 s) and validate JSON schemas with `zod`. |
| 7 | **XSS / Injection via rendered Solidity code or report notes** | High | Rely on React's automatic output escaping; **never** use `dangerouslySetInnerHTML` on contract source, ABI, contract names, explorer strings, or user review notes. Strict Content-Security-Policy (CSP) headers for production. |
| 8 | **Unauthorized access to private reports** | Medium-High | Phase 3 private Security Passports use unguessable random tokens stored **hashed (SHA-256)** in DB; public vs private explicitly chosen by user. In hosted deployments, add full user authentication & ownership checks. |
| 9 | **Source-code privacy leakage** | High | Local-first SQLite storage; no third-party AI API calls by default; per-scan `retain_source` setting; one-click permanent scan deletion (cascading files/findings/scores/reports). |
| 10 | **Secrets exposure** | High | All future API keys (e.g. dedicated dRPC key) live strictly in server-only `.env.local` (never `NEXT_PUBLIC_*`). Provide `.env.example` with placeholders only; add `.env*` to `.gitignore`. |
| 11 | **Insecure background jobs (Phase 2+/6)** | Medium | Strict job state machine, memory/time caps, isolated worker process, no deserialization of arbitrary JS objects. |
| 12 | **Supply-chain / license risk** | Medium | Lockfile committed (`package-lock.json`), minimal well-known dependencies, license review before adding packages (Slither AGPL-3.0 intentionally excluded from SaaS MVP). |

---

## 3. Privacy & Data Retention Policy

Users will always be able to see and control:

1. **What is stored:** Scan metadata, source SHA-256 hash, findings, category scores, review notes, and *(only when enabled)* source text.
2. **Retention:** Stored locally inside the project's SQLite database until the user deletes a scan or resets local data.
3. **External transmission:**
   - Paste / `.sol` file scans: **100% local — nothing leaves your computer.**
   - QMS Testnet address scans: sends *only* the public `0x...` address to `rpc.testnet.qms.finance` and `testnet.qmsscan.io`.
   - Phase 2 dependency vulnerability lookups (when enabled): sends *only* package names and versions to OSV.dev — never contract source code.
   - External AI providers: **disabled / not used by default.** Any future opt-in AI explainer must display an explicit consent dialog listing exactly what data is transmitted.
4. **Deletion:** One-click "Delete Scan" permanently removes the scan, stored files, findings, reviews, and report records via foreign-key `ON DELETE CASCADE`.

---

## 4. Security Report Integrity (Phase 3)

- Each generated Security Passport computes a **SHA-256 integrity hash** over the canonical serialized report payload (excluding mutable UI state).
- Anyone verifying a report can recompute or check the hash to detect post-generation tampering.
- Every report displays a permanent disclaimer: *"Automated static analysis record — NOT an independent security audit, certification, or guarantee of safety."*

---

## 5. Production Deployment Checklist (Before Any Public Hosting)

- [ ] Move from local SQLite to managed PostgreSQL with backups and least-privilege DB role.
- [ ] Add authentication, authorization, and per-IP/per-user rate limiting.
- [ ] Configure dedicated RPC API key (dRPC or self-hosted node) in server-only environment variables.
- [ ] Enable HTTPS, HSTS, strict CSP, `X-Content-Type-Options: nosniff`, and `Referrer-Policy`.
- [ ] Enforce background worker sandboxing with OS/container memory and CPU limits.
- [ ] Complete legal review before integrating any AGPL-3.0 tools (such as Slither).
- [ ] Run `npm audit` and verify zero unresolved critical dependency vulnerabilities.

---

## 6. Vulnerability Reporting

If you discover a security issue in QMS QuantaShield itself, document it privately in a dedicated issue/contact channel once the repository is published rather than posting exploit payloads publicly.
