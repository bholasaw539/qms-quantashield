# QMS QuantaShield — Detection Rules & Scoring Methodology

> **Rules Engine Version Target:** `v1.0.0` (Phase 1)  
> **Design Principle:** Deterministic, AST-first, explainable, and versioned. **No AI hallucinated vulnerabilities.**

---

## 1. Core Accuracy Principles

1. **ECDSA ≠ Automatic Present-Day Vulnerability:** Using `ECDSA`, `ecrecover`, or `secp256k1` is standard on Ethereum and currently normal on QMS Testnet (whose execution layer uses standard Ethereum signatures). QuantaShield separates:
   - **Current security defects** (e.g., unchecked `ecrecover == address(0)`, missing replay protection, `block.prevrandao` randomness on QMS where it returns `0`).
   - **Future quantum migration concerns** (e.g., long-lived contracts permanently coupled to `secp256k1` with no upgrade or algorithm-agility path).
2. **No Bytecode-Only Illusion:** When a QMS contract address is unverified, QuantaShield marks source-level rules as `Not Assessed (Source Unavailable)` rather than guessing.
3. **Separate Evidence from Explanations:** Rule outputs are deterministic JSON records (`rule_id`, `evidence`, `file`, `line`). Any future AI explanation helper must never change a finding's status or severity.
4. **Every Finding Carries 4 Clear Labels:**
   - **Classification:** `Confirmed pattern` | `Potential risk` | `Heuristic warning` | `Informational observation`
   - **Severity:** `Critical` | `High` | `Medium` | `Low` | `Info`
   - **Confidence:** `High` | `Medium` | `Low`
   - **Category (PQ Readiness):**
     1. Cryptographic Dependency Risk
     2. Signature Compatibility
     3. Key Management
     4. Upgradeability and Migration
     5. Post-Quantum Integration

---

## 2. Detection Method Stack

1. **Solidity AST Parser (`@solidity-parser/parser`, MIT):** Extracts pragmas, imports, contracts, inheritance, state variables, modifiers, function calls, assembly blocks, and member accesses with exact line numbers — ignoring matches inside comments and unrelated strings (cutting false positives drastically vs naive regex).
2. **Targeted Pattern / Constant Checks:** Detects string literals or hex constants (e.g., EIP-712 type hashes, `secp256k1` curve constants like `0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0` / `secp256k1` half-order `n/2`), and comments noting PQ references separately as *Informational* only.
3. **Optional Compiler Diagnostics (`solc-js`, Phase 2):** Adds compiler AST resolution for complex inheritance/aliases where available.
4. **QMS Explorer & RPC Metadata (Phase 1):** Detects proxy/implementation relationships via Blockscout V2 fields (`proxy_type`, `implementations`) and EIP-1967 storage slot `0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc`.
5. **Optional External Static Analysis (Phase 6 / Local CLI):** Slither adapter (AGPL-3.0, not bundled in SaaS MVP).

---

## 3. Initial Rule Catalog (`v1.0.0` — Phase 1 & Phase 2 Core)

Each rule below will have its own isolated module under `src/lib/analyzer/rules/` and dedicated positive + negative Vitest tests.

### Category 1: Cryptographic Dependency Risk

| Rule ID | Title | Classification | Severity | Conf. | Detection Logic (AST) | False-Positive Notes & Tests |
| --- | --- | --- | --- | --- | --- | --- |
| `QS-CRYPTO-001` | Direct `ecrecover` usage | Confirmed pattern | Low *(Info-to-Medium migration context)* | High | Call to global identifier `ecrecover(...)` in AST | Ignore comments/strings; test bare call, renamed variable `ecrecover`, and comment-only mention. |
| `QS-CRYPTO-002` | OpenZeppelin `ECDSA` library dependency | Confirmed pattern | Low | High | Import path matching `@openzeppelin/.../ECDSA.sol` or library call `ECDSA.recover` / `using ECDSA` | Distinguish import-only vs active call; not a present-day bug. |
| `QS-CRYPTO-003` | `secp256k1` curve constant / assumption | Potential risk | Medium | Medium | Hex literal matching `secp256k1` order `n`, half-order `n/2`, or explicit `secp256k1` helper calls | Check exact hex constant normalization (strip leading zeros, lowercase). |
| `QS-CRYPTO-004` | Raw cryptographic signature verification (`v, r, s` decomposition) | Potential risk | Low | Medium | Functions accepting `(uint8 v, bytes32 r, bytes32 s)` or inline assembly `mload` + `staticcall` to precompile `0x01` (`ecrecover`) | Test standard EIP-2612 `permit` vs unrelated `v, r, s` variables. |
| `QS-CRYPTO-005` | `EIP-1271` contract signature validation | Informational observation | Info | High | Import/inheritance/call to `isValidSignature(bytes32,bytes)` or `IERC1271` | **Positive readiness signal:** flexible verification enables future PQ smart-account compatibility. |
| `QS-CRYPTO-006` | `EIP-712` / `EIP-2612` typed-data signing | Confirmed pattern | Low | High | Inheritance/usage of `EIP712`, `ERC20Permit`, `_hashTypedDataV4`, or `DOMAIN_SEPARATOR` | Note classical ECDSA signing dependency today + good domain-separation hygiene. |
| `QS-CRYPTO-007` | Hardcoded cryptographic hash/signature length assumptions | Heuristic warning | Medium | Low | Checks requiring `signature.length == 65` or `pubkey.length == 64`/`33` | ML-DSA-44 signatures are **~2,420 bytes** and SLH-DSA are even larger — hardcoded 65-byte checks block future PQ migration! |

### Category 2: Signature Compatibility & Current Security Defects

| Rule ID | Title | Classification | Severity | Conf. | Detection Logic (AST) | False-Positive Notes & Tests |
| --- | --- | --- | --- | --- | --- | --- |
| `QS-SIG-001` | Unchecked `ecrecover` zero-address return | Potential risk | **High** | Medium | Result of `ecrecover(...)` compared directly to an address parameter without `!= address(0)` guard | **Current security defect!** If `expectedSigner` can be `address(0)`, invalid signatures pass. Test safe OZ `ECDSA.recover` vs vulnerable raw check. |
| `QS-SIG-002` | Possible signature malleability (missing `s` upper-bound check) | Heuristic warning | Medium | Medium | Raw `ecrecover` call in a contract with no `ECDSA` import and no comparison against `secp256k1` half-order `0x7FFF...20A0` | **Current security defect if signatures are used as unique IDs/nullifiers.** Lower confidence if contract uses OpenZeppelin wrapper under alias. |
| `QS-SIG-003` | Potential missing replay protection (no nonce/deadline/chainId) | Heuristic warning | **High** | Low-Med | Function invoking `ecrecover` or `ECDSA.recover` where surrounding contract lacks state-changing `nonce` mapping, `usedSignatures`/`usedHashes` mapping, or `block.chainid` binding | Carefully labeled *Heuristic warning* because replay protection may live in an inherited parent contract or caller. |
| `QS-SIG-004` | Use of `tx.origin` for authentication | Potential risk | **High** | High | `require(tx.origin == ...)` or `if (tx.origin == ...)` authorization check | Breaks smart accounts, multisigs, and future PQ account abstraction; phishing risk today. |
| `QS-SIG-005` | Missing `ecrecover` domain separation (`address(this)` / `block.chainid`) | Heuristic warning | Medium | Medium | Signature digest (`keccak256`/`abi.encode*`) near recovery call lacking `chainid` or `address(this)` | Cross-chain / cross-contract replay risk (e.g., QMS Chain ID `19480` vs Ethereum `1`). |
| `QS-SIG-006` | Unverified `abi.encodePacked` hash collision risk with dynamic args | Heuristic warning | Low-Med | Medium | `keccak256(abi.encodePacked(...))` with 2+ dynamic types (`string`, `bytes`, arrays) | Standard Solidity static analysis hygiene warning. |

### Category 3: Key Management & Auth Patterns

| Rule ID | Title | Classification | Severity | Conf. | Detection Logic (AST) | False-Positive Notes & Tests |
| --- | --- | --- | --- | --- | --- | --- |
| `QS-KEY-001` | Immutable / hardcoded signer or owner address | Potential risk | Medium | Medium | `address public constant/immutable` used in auth/signer comparison without rotation function | Blocks key rotation during future cryptographic migrations. |
| `QS-KEY-002` | Single-key privileged owner without rotation/multisig signal | Heuristic warning | Low | Low | `Ownable` (single owner) controlling sensitive functions without `AccessControl` or `Ownable2Step` | Informational/low migration hygiene note. |
| `QS-KEY-003` | Explicit public-key handling or custom verifier logic | Confirmed pattern | Low | Medium | Variable/function names or parameters handling raw public keys (`pubKey`, `publicKey`, `verifyEd25519`, `verifySignature`) | Flags custom crypto requiring specialist review. |
| `QS-KEY-004` | Missing zero-address check in signer/owner setter | Heuristic warning | Low | Medium | Function setting privileged `signer`/`owner` address without `!= address(0)` check | Ignore `renounceOwnership` patterns. |

### Category 4: Upgradeability & Migration Readiness

| Rule ID | Title | Classification | Severity | Conf. | Detection Logic (AST / RPC) | False-Positive Notes & Tests |
| --- | --- | --- | --- | --- | --- | --- |
| `QS-UPG-001` | Non-upgradeable contract with hardwired cryptographic verification | Informational observation | Low | Medium | Has `QS-CRYPTO-001/002/003` and no proxy/upgradeability/pluggable-verifier pattern | Highlights migration effort required when PQ accounts arrive on QMS. |
| `QS-UPG-002` | Proxy / upgradeable architecture detected | Informational observation | Info | High | Detects `UUPSUpgradeable`, `TransparentUpgradeableProxy`, `ERC1967`, `delegatecall` proxy, or Blockscout `proxy_type` / EIP-1967 slot | Dual-edged note: aids future PQ migration *but* adds governance/storage-layout security risk. |
| `QS-UPG-003` | Algorithm-agility pattern (pluggable verifier interface) | Informational observation | Info | Low | Contract holds mutable verifier interface/address passed to signature verification | **Positive readiness signal** for migrating verification schemes cleanly. |
| `QS-UPG-004` | Hardcoded legacy `pragma solidity <0.8.0` | Potential risk | Medium | High | `pragma solidity` upper bound below `0.8.0` | Lacks built-in overflow checks and modern EIP-712 / PQ-friendly tooling compatibility. |

### Category 5: Post-Quantum Integration & QMS-Specific Rules

| Rule ID | Title | Classification | Severity | Conf. | Detection Logic (AST) | False-Positive Notes & Tests |
| --- | --- | --- | --- | --- | --- | --- |
| `QS-PQ-001` | Reference to `Ed25519` curve/library | Informational observation | Info | High | Identifier/import/literal referencing `Ed25519` / `ed25519` | Explain: classical elliptic curve (also used alongside `ML-DSA-44` in QMS finality); not quantum-safe on its own. |
| `QS-PQ-002` | Reference to `ML-DSA` / `Dilithium` / `FIPS 204` | Informational observation | Info | High | Identifier/import/literal referencing `MLDSA`, `ML_DSA`, `Dilithium`, `FIPS204` | Note: verify implementation against NIST FIPS 204 final; **do not assume native QMS EVM precompile exists**. |
| `QS-PQ-003` | Reference to `ML-KEM` / `Kyber` / `FIPS 203` | Informational observation | Info | High | Identifier/import/literal referencing `MLKEM`, `Kyber`, `FIPS203` | Clarify ML-KEM is for **key encapsulation**, not on-chain signature verification. |
| `QS-PQ-004` | Reference to `SLH-DSA` / `SPHINCS+` / `FIPS 205` | Informational observation | Info | High | Identifier/import/literal referencing `SLHDSA`, `SPHINCS`, `FIPS205` | Note large signature sizes & gas cost tradeoffs on EVM. |
| `QS-QMS-001` | **`PREVRANDAO` / `block.difficulty` used on QMS Testnet** | **Confirmed pattern** | **High** | High | Member access `block.prevrandao` or `block.difficulty` | **Verified QMS v1 behavior:** returns **`0`** on QMS Testnet — completely predictable if used for randomness! |
| `QS-QMS-002` | **EIP-4844 blob opcode usage (`block.blobbasefee` / `blobhash`)** | Confirmed pattern | Medium | High | Member access `block.blobbasefee` or call to `blobhash(...)` | **Verified QMS v1 behavior:** type-3 blob txs are rejected; `BLOBBASEFEE` = `1 wei`, `BLOBHASH` = `0`. |
| `QS-QMS-003` | Hardcoded non-QMS Chain ID assumption (e.g. `chainId == 1`) | Heuristic warning | Low | Medium | Hardcoded `1` / `137` / `42161` comparison with `block.chainid` or domain separator constant | QMS Testnet Chain ID is **`19480`** (`0x4c18`). |

### Phase 2 Additions (Library & Dependency Rules)
- `QS-LIB-001`: OpenZeppelin version detection (v4 vs v5 API/EIP-712/ECDSA changes).
- `QS-LIB-002`: Known advisory match from **OSV.dev** (only with real reference URL/GHSA/CVE — zero invented CVEs).
- `QS-LIB-003`: Outdated cryptographic package detection.
- `QS-LIB-004`: Compatibility concern (e.g., Solidity compiler mismatch with imported library).

---

## 4. Transparent PQ Readiness Scoring Methodology

> **Important Disclaimer Shown Next to Every Score:**  
> A high PQ Readiness Score indicates **better architectural preparation and fewer identified migration blockers** based on automated checks. It does **NOT** mean a contract is "quantum-safe", formally certified, or free of security bugs.

### 5 Weighted Categories (Total = 100 points when all categories are assessable)

| Category | Weight | What Moves Score Lower | What Supports Higher Score |
| --- | --- | --- | --- |
| **1. Cryptographic Dependency Risk** | 25% | Direct `ecrecover`, `secp256k1` constants, hardcoded 65-byte sig lengths | Minimal classical coupling, `EIP-1271`, clean library wrappers |
| **2. Signature Compatibility** | 25% | `QS-SIG-001` (zero-addr), `QS-SIG-002` (malleability), `QS-SIG-003` (replay), `QS-SIG-004` (`tx.origin`) | Nonce + deadline + `chainid` + domain separation + OZ `ECDSA` |
| **3. Key Management** | 15% | Hardcoded unrotatable signers, missing zero-addr checks | Rotatable signers, `AccessControl` / `Ownable2Step` |
| **4. Upgradeability & Migration** | 20% | Immutable hardwired crypto, legacy `<0.8.0` pragma | Pluggable verifier interface, clean upgrade/migration plan |
| **5. Post-Quantum & QMS Integration** | 15% | QMS `PREVRANDAO`/blob hazards, hardcoded foreign chainId | No QMS incompatibilities, clear separation of concerns / PQ design awareness |

### Handling Missing Information (Never Confuse Unknown With Safe or Risky!)

- Each category has a `data_status`: `assessed`, `partial`, or `missing_info`.
- If a contract is **unverified bytecode only**, all 5 categories are marked `missing_info`, and **no numeric score is fabricated** (displays `"Insufficient Source Data — N/A"`).
- If a contract has **no cryptographic logic at all** (e.g., simple storage counter), Categories 1–2 display `Low Exposure / N/A — No on-chain signature logic detected` with a clear explanation instead of falsely awarding "100% Quantum-Safe".
- Every deduction is linked directly to its `rule_id` so developers can audit the math point-by-point.

---

## 5. False Positive Management Workflow

```text
[Scanner Produces Finding]  (Original row in `findings` — IMMUTABLE)
            │
            ▼
       Unreviewed (default)
     ┌──────┼───────┬────────┐
     ▼      ▼       ▼        ▼
 Reviewed Confirmed Dismissed (with required review note)
                      │
                      ▼
                   Reopened
```

- Original scanner output is **never** modified or deleted by review actions.
- Readiness score views can show both **Raw Automated Score** and **Reviewed Score (excluding dismissed findings)** side by side for full transparency.

---

## 6. Reproducible Scanning & Scan Comparison

Every scan saves:
- `scan_id` (UUID)
- `source_hash` (SHA-256 of normalized file list + contents)
- `scanner_version` (e.g., `0.1.0`)
- `rules_version` (e.g., `1.0.0`)
- `compiler_version` (when applicable)
- `analysis_config_json` (which rule packs were enabled)
- `finding.fingerprint` = `SHA-256(rule_id + normalized_file_path + normalized_evidence_snippet)`

When comparing Scan A vs Scan B:
- If `scanner_version` or `rules_version` differs, QuantaShield displays a **Comparability Warning Banner** explaining why diffs may reflect new detection logic rather than code changes.
- Output lists: **New Findings**, **Resolved Findings**, **Changed Severity**, and **PQ Score Delta**.

---

## 7. Security Benchmark Lab (Controlled Test Suite)

Under `contracts-benchmark/` (never deployed to mainnet):

1. `SafeCounter.sol` — zero cryptographic dependencies (tests false-positive rate).
2. `StandardPermitToken.sol` — OpenZeppelin-style `EIP-712`/`EIP-2612` + `ECDSA` (tests distinguishing normal ECDSA from bugs).
3. `VulnerableEcrecover.sol` — unchecked `ecrecover == 0`, missing nonce/chainId, `tx.origin` auth (must catch `QS-SIG-001/003/004/005`).
4. `HardcodedSigLength.sol` — `require(sig.length == 65)` + `secp256k1` half-order constant (tests `QS-CRYPTO-003/007`).
5. `CommentedFalsePositive.sol` — mentions `ecrecover`, `secp256k1`, `block.prevrandao` **only inside comments and strings** (must trigger **0** AST findings!).
6. `SimpleProxy.sol` — `delegatecall` / ERC-1967 proxy pattern (tests `QS-UPG-002`).
7. `QmsHazards.sol` — uses `block.prevrandao`, `block.blobbasefee`, hardcoded `chainId == 1` (tests `QS-QMS-001/002/003`).
8. `PluggableVerifier.sol` — `EIP-1271` + rotatable verifier interface (tests positive readiness signals).
9. `Malformed.sol` — broken Solidity syntax (tests graceful parse-error handling, no crash).

Benchmark metrics (precision, recall, false positives, false negatives, scan duration) are generated strictly from actual automated test runs and never hardcoded.
