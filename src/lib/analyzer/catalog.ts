import type { Classification, PqCategory, Severity } from "@/lib/analyzer/types";

export interface RuleCatalogEntry {
  ruleId: string;
  category: PqCategory;
  severity: Severity;
  classification: Classification;
  title: string;
  checks: string;
  falsePositiveNote: string;
}

/**
 * Single source of truth describing every active deterministic AST rule (v1.1.0).
 * Displayed directly in the in-app Rules Inspector & Benchmark page so reviewers
 * can audit exactly what QuantaShield detects and where heuristics apply.
 */
export const RULE_CATALOG: RuleCatalogEntry[] = [
  { ruleId: "QS-CRYPTO-001", category: "cryptographic_dependency", severity: "low", classification: "confirmed_pattern", title: "Direct EVM ecrecover() precompile usage", checks: "AST call to global ecrecover(...)", falsePositiveNote: "Ignores comments/strings. Not a present-day bug on EVM/QMS; marks future PQ migration dependency." },
  { ruleId: "QS-CRYPTO-002", category: "cryptographic_dependency", severity: "low", classification: "confirmed_pattern", title: "ECDSA cryptographic library dependency", checks: "ECDSA.sol import or ECDSA.recover/tryRecover call", falsePositiveNote: "Safe classical wrapper today; tracked for future PQ transition inventory." },
  { ruleId: "QS-CRYPTO-003", category: "cryptographic_dependency", severity: "medium", classification: "potential_risk", title: "Hardcoded secp256k1 curve constant", checks: "Normalized hex literal matching curve order n or half-order n/2", falsePositiveNote: "Indicates low-level curve math; review manually." },
  { ruleId: "QS-CRYPTO-004", category: "cryptographic_dependency", severity: "low", classification: "potential_risk", title: "Raw (v, r, s) ECDSA signature parameters", checks: "Function parameters containing v, r, and s", falsePositiveNote: "ML-DSA-44 (~2,420B) cannot fit fixed (v, r, s) ABI params." },
  { ruleId: "QS-CRYPTO-005", category: "cryptographic_dependency", severity: "info", classification: "informational", title: "EIP-1271 contract signature validation", checks: "IERC1271/SignatureChecker import or isValidSignature function", falsePositiveNote: "Positive agility signal for smart-account compatibility." },
  { ruleId: "QS-CRYPTO-006", category: "cryptographic_dependency", severity: "low", classification: "confirmed_pattern", title: "EIP-712 / EIP-2612 typed-data dependency", checks: "EIP712/ERC20Permit import", falsePositiveNote: "Good classical domain separation; tracks ECDSA dependency." },
  { ruleId: "QS-CRYPTO-007", category: "cryptographic_dependency", severity: "medium", classification: "heuristic_warning", title: "Hardcoded 65/64/33-byte crypto length", checks: "Binary comparison on sig/pubkey/key .length == 65|64|33", falsePositiveNote: "Blocks larger NIST PQ signatures unless delegated to verifier." },

  { ruleId: "QS-SIG-001", category: "signature_compatibility", severity: "high", classification: "potential_risk", title: "Unchecked ecrecover() zero-address return", checks: "Function calling raw ecrecover without != address(0) check", falsePositiveNote: "Current security defect if expected signer can be zero." },
  { ruleId: "QS-SIG-002", category: "signature_compatibility", severity: "medium", classification: "heuristic_warning", title: "Potential ECDSA signature malleability", checks: "Raw ecrecover without ECDSA.sol import or n/2 constant", falsePositiveNote: "Lower risk if signatures are never used as unique IDs." },
  { ruleId: "QS-SIG-003", category: "signature_compatibility", severity: "high", classification: "heuristic_warning", title: "Potential missing signature replay protection", checks: "Signature recovery lacking nonce/used/deadline identifiers in contract", falsePositiveNote: "Protection may live in an inherited parent contract — verify manually." },
  { ruleId: "QS-SIG-004", category: "signature_compatibility", severity: "high", classification: "potential_risk", title: "Use of tx.origin for authorization", checks: "Binary comparison involving tx.origin", falsePositiveNote: "Phishing risk today and incompatible with smart accounts." },
  { ruleId: "QS-SIG-005", category: "signature_compatibility", severity: "medium", classification: "heuristic_warning", title: "Possible missing chainId / contract domain separation", checks: "Recovery function without EIP-712 or block.chainid + address(this)", falsePositiveNote: "Prevents cross-chain replay (e.g., chain 1 vs QMS 19480)." },
  { ruleId: "QS-SIG-006", category: "signature_compatibility", severity: "low", classification: "heuristic_warning", title: "keccak256(abi.encodePacked(...)) review", checks: "encodePacked with >= 2 arguments inside keccak256", falsePositiveNote: "Only exploitable when adjacent dynamic args collide." },

  { ruleId: "QS-KEY-001", category: "key_management", severity: "medium", classification: "potential_risk", title: "Immutable/constant privileged address", checks: "constant/immutable address matching signer/owner/admin/verifier", falsePositiveNote: "Blocks key rotation without redeployment." },
  { ruleId: "QS-KEY-002", category: "key_management", severity: "low", classification: "heuristic_warning", title: "Single-key Ownable without 2-step/RBAC", checks: "Ownable.sol import without AccessControl or Ownable2Step", falsePositiveNote: "Informational migration hygiene suggestion." },
  { ruleId: "QS-KEY-003", category: "key_management", severity: "low", classification: "confirmed_pattern", title: "Custom cryptographic verification function", checks: "Function name matching verify(ed25519|mldsa|dilithium|slhdsa|sig)", falsePositiveNote: "Always requires specialist cryptographic review." },
  { ruleId: "QS-KEY-004", category: "key_management", severity: "low", classification: "heuristic_warning", title: "Missing zero-address check in privileged setter", checks: "set/update/change(signer|owner|admin|verifier) lacking address(0) guard", falsePositiveNote: "Ignores renounceOwnership patterns." },

  { ruleId: "QS-UPG-001", category: "upgradeability_migration", severity: "low", classification: "informational", title: "Non-upgradeable classical crypto contract", checks: "Classical crypto present without proxy or pluggable verifier", falsePositiveNote: "Immutability can be valid; document state migration plan." },
  { ruleId: "QS-UPG-002", category: "upgradeability_migration", severity: "info", classification: "informational", title: "Proxy / upgradeable architecture detected", checks: "Upgradeable imports or delegatecall usage", falsePositiveNote: "Dual-edged: aids PQ migration, increases governance risk." },
  { ruleId: "QS-UPG-003", category: "upgradeability_migration", severity: "info", classification: "informational", title: "Pluggable verifier state detected", checks: "Mutable state variable matching *verifier*", falsePositiveNote: "Positive algorithm-agility signal when properly governed." },
  { ruleId: "QS-UPG-004", category: "upgradeability_migration", severity: "medium", classification: "potential_risk", title: "Legacy Solidity pragma (< 0.8.0)", checks: "Pragma directive upper minor < 8", falsePositiveNote: "Lacks built-in arithmetic checks & modern tooling." },

  { ruleId: "QS-PQ-001", category: "pq_qms_integration", severity: "info", classification: "informational", title: "Ed25519 reference in AST", checks: "AST identifiers/imports matching ed25519", falsePositiveNote: "Classical curve; not quantum-safe on its own." },
  { ruleId: "QS-PQ-002", category: "pq_qms_integration", severity: "info", classification: "informational", title: "ML-DSA (FIPS 204) reference in AST", checks: "AST identifiers/imports matching mldsa/dilithium/fips204", falsePositiveNote: "No native QMS EVM precompile is currently documented." },
  { ruleId: "QS-PQ-003", category: "pq_qms_integration", severity: "info", classification: "informational", title: "ML-KEM (FIPS 203) reference in AST", checks: "AST identifiers/imports matching mlkem/kyber/fips203", falsePositiveNote: "Key encapsulation only — not a signing algorithm." },
  { ruleId: "QS-PQ-004", category: "pq_qms_integration", severity: "info", classification: "informational", title: "SLH-DSA (FIPS 205) reference in AST", checks: "AST identifiers/imports matching slhdsa/sphincs/fips205", falsePositiveNote: "Hash-based fallback with large calldata/gas cost." },
  { ruleId: "QS-PQ-005", category: "pq_qms_integration", severity: "info", classification: "informational", title: "256-bit hash primitive (keccak256/sha256)", checks: "FunctionCall to keccak256 or sha256", falsePositiveNote: "Strong ~128-bit Grover margin; audit encoding separately." },
  { ruleId: "QS-PQ-006", category: "cryptographic_dependency", severity: "medium", classification: "potential_risk", title: "Legacy 160-bit ripemd160() hash", checks: "FunctionCall to ripemd160", falsePositiveNote: "Weaker collision/Grover margin than 256-bit hashes." },

  { ruleId: "QS-QMS-001", category: "pq_qms_integration", severity: "high", classification: "confirmed_pattern", title: "block.prevrandao / difficulty returns 0 on QMS", checks: "MemberAccess block.prevrandao or block.difficulty", falsePositiveNote: "Verified QMS v1 behavior — unsafe for randomness." },
  { ruleId: "QS-QMS-002", category: "pq_qms_integration", severity: "medium", classification: "confirmed_pattern", title: "EIP-4844 blob opcode assumption on QMS", checks: "block.blobbasefee or blobhash(...) call", falsePositiveNote: "Type-3 blob txs rejected; BLOBBASEFEE=1, BLOBHASH=0." },
  { ruleId: "QS-QMS-003", category: "pq_qms_integration", severity: "low", classification: "heuristic_warning", title: "Hardcoded non-QMS Chain ID assumption", checks: "Comparison of block.chainid with common foreign chain IDs", falsePositiveNote: "QMS Testnet Chain ID is 19480 (0x4c18)." },

  { ruleId: "QS-SEC-001", category: "signature_compatibility", severity: "critical", classification: "potential_risk", title: "Potential reentrancy (CEI violation)", checks: "State assignment after external .call{value:...} in unguarded public/external fn", falsePositiveNote: "Confirm exploitability with runtime Foundry/Hardhat tests." },
  { ruleId: "QS-SEC-002", category: "signature_compatibility", severity: "medium", classification: "potential_risk", title: "Unchecked low-level .call/.send return value", checks: "AST ExpressionStatement invoking .call/.send without capturing bool", falsePositiveNote: "Catches both single-line and multi-line calls." },
  { ruleId: "QS-SEC-003", category: "upgradeability_migration", severity: "high", classification: "potential_risk", title: "Low-level delegatecall() execution risk", checks: "MemberAccess delegatecall", falsePositiveNote: "Expected inside trusted proxies; confirm target governance." },
  { ruleId: "QS-SEC-004", category: "signature_compatibility", severity: "low", classification: "heuristic_warning", title: "Unchecked arithmetic block", checks: "UncheckedStatement block", falsePositiveNote: "Often intentional gas optimization around bounded loops." },
  { ruleId: "QS-SEC-005", category: "key_management", severity: "high", classification: "confirmed_pattern", title: "Unprotected privileged setter or selfdestruct()", checks: "selfdestruct/suicide call, or privileged setter lacking modifier/sender check", falsePositiveNote: "Guard may exist in inherited base contract; verify manually." },
  { ruleId: "QS-SEC-006", category: "upgradeability_migration", severity: "medium", classification: "heuristic_warning", title: "Potential DoS: external call/transfer in loop", checks: "for/while loop combined with .transfer/.send/.call", falsePositiveNote: "Requires runtime gas bounds verification." },
  { ruleId: "QS-SEC-007", category: "signature_compatibility", severity: "high", classification: "heuristic_warning", title: "Possible spot-price AMM reserve oracle", checks: ".getReserves() inside price/rate/oracle/collateral/borrow/mint fn", falsePositiveNote: "Check whether TWAP or external oracle guards already exist." },
];
