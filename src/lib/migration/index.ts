import type { StoredFinding } from "@/lib/analyzer/types";

export interface MigrationItem {
  id: string;
  ruleId: string;
  priority: "immediate" | "high" | "planned" | "informational";
  title: string;
  whyItMatters: string;
  action: string;
  compatibilityNote: string;
  needsSpecialistReview: boolean;
  exampleBefore?: string;
  exampleAfter?: string;
  references: { label: string; url: string }[];
}

export interface MigrationPlan {
  scanId: string;
  targetLabel: string;
  summary: string;
  immediateCount: number;
  highCount: number;
  plannedCount: number;
  specialistReviewCount: number;
  items: MigrationItem[];
  caveat: string;
}

const RULE_GUIDANCE: Record<string, Omit<MigrationItem, "id" | "ruleId">> = {
  "QS-QMS-001": {
    priority: "immediate",
    title: "Remove block.prevrandao / block.difficulty randomness on QMS",
    whyItMatters:
      "Official QMS Testnet documentation confirms PREVRANDAO returns 0 on QMS v1, making any randomness derived from it completely predictable today.",
    action:
      "Replace PREVRANDAO-based randomness with a commit-reveal scheme or a verified external randomness source before deploying to QMS.",
    compatibilityNote: "Immediate present-day security bug on QMS Testnet (not a future quantum issue).",
    needsSpecialistReview: false,
    exampleBefore: `// Unsafe on QMS Testnet (returns 0)\nuint256 winner = uint256(keccak256(abi.encode(block.prevrandao, msg.sender))) % n;`,
    exampleAfter: `// Pattern: commit-reveal phase (illustrative)\n// 1) Players commit keccak256(abi.encode(secret, msg.sender))\n// 2) Reveal verifies hash & mixes entropy after commit deadline\n// Note: use a vetted randomness oracle for high-value games.`,
    references: [
      { label: "QMS EVM Compatibility", url: "https://docs.qms.finance/for-developers/evm-compatibility/" },
    ],
  },
  "QS-SIG-001": {
    priority: "immediate",
    title: "Guard ecrecover() against zero-address returns",
    whyItMatters:
      "Raw `ecrecover` returns `address(0)` on invalid signatures instead of reverting. If an expected signer is uninitialized, authentication can be bypassed.",
    action:
      "Use OpenZeppelin's `ECDSA.recover` (or explicitly require `recovered != address(0)`).",
    compatibilityNote: "Safe drop-in upgrade for current EVM & QMS Testnet execution layers.",
    needsSpecialistReview: false,
    exampleBefore: `address recovered = ecrecover(digest, v, r, s);\nrequire(recovered == signer, "Invalid");`,
    exampleAfter: `// Using OpenZeppelin ECDSA (current-day safety)\naddress recovered = ECDSA.recover(digest, signature);\nrequire(recovered == signer && recovered != address(0), "Invalid");`,
    references: [
      { label: "OpenZeppelin ECDSA Docs", url: "https://docs.openzeppelin.com/contracts/5.x/api/utils#ECDSA" },
    ],
  },
  "QS-SIG-004": {
    priority: "immediate",
    title: "Eliminate tx.origin authorization",
    whyItMatters:
      "Vulnerable to phishing attacks today and incompatible with multisigs, smart-contract wallets, and future post-quantum account abstraction.",
    action:
      "Replace `tx.origin` comparisons with `msg.sender` and role-based access control (`Ownable2Step` / `AccessControl`).",
    compatibilityNote: "Essential prerequisite before any smart-account or PQ wallet migration.",
    needsSpecialistReview: false,
    exampleBefore: `require(tx.origin == owner, "Not owner");`,
    exampleAfter: `require(msg.sender == owner, "Not owner"); // Or onlyRole(ADMIN_ROLE)`,
    references: [
      { label: "Solidity tx.origin Security Note", url: "https://docs.soliditylang.org/en/latest/security-considerations.html#tx-origin" },
    ],
  },
  "QS-SIG-003": {
    priority: "high",
    title: "Add signature replay protection (nonces & deadlines)",
    whyItMatters:
      "Without a consumed nonce/digest mapping and deadline, valid signed messages can be resubmitted repeatedly.",
    action:
      "Track per-account nonces (e.g., OpenZeppelin `Nonces`) and include an expiry `deadline` in every signed payload.",
    compatibilityNote: "Applies equally to classical ECDSA today and future PQ signature schemes.",
    needsSpecialistReview: false,
    exampleBefore: `function execute(bytes32 digest, bytes calldata sig) external {\n  require(verify(digest, sig), "Bad sig");\n  _doAction();\n}`,
    exampleAfter: `mapping(address => uint256) public nonces;\nfunction execute(address user, uint256 deadline, bytes calldata sig) external {\n  require(block.timestamp <= deadline, "Expired");\n  uint256 nonce = nonces[user]++;\n  bytes32 digest = _hashAction(user, nonce, deadline, block.chainid, address(this));\n  require(verify(user, digest, sig), "Bad sig");\n  _doAction();\n}`,
    references: [
      { label: "OpenZeppelin Nonces", url: "https://docs.openzeppelin.com/contracts/5.x/api/utils#Nonces" },
    ],
  },
  "QS-SIG-002": {
    priority: "high",
    title: "Protect against ECDSA signature malleability",
    whyItMatters:
      "Raw `ecrecover` accepts flipped `s` values (`n - s`). If signatures are hashed as unique IDs, attackers can create a second valid encoding.",
    action:
      "Use OpenZeppelin `ECDSA.recover` and track replay state by nonce or message digest rather than raw signature bytes.",
    compatibilityNote: "Required for present-day ECDSA hygiene until PQ signatures replace it.",
    needsSpecialistReview: false,
    references: [
      { label: "OpenZeppelin ECDSA Docs", url: "https://docs.openzeppelin.com/contracts/5.x/api/utils#ECDSA" },
    ],
  },
  "QS-SIG-005": {
    priority: "high",
    title: "Bind signatures to chainId and verifyingContract (EIP-712)",
    whyItMatters:
      "Without domain separation, a signature signed for Ethereum or another testnet could be replayed on QMS Testnet (Chain ID 19480).",
    action:
      "Adopt EIP-712 typed-data hashing containing `chainId` and `verifyingContract`.",
    compatibilityNote: "Domain separation remains essential even after migrating to ML-DSA or SLH-DSA.",
    needsSpecialistReview: false,
    references: [
      { label: "EIP-712 Standard", url: "https://eips.ethereum.org/EIPS/eip-712" },
    ],
  },
  "QS-QMS-002": {
    priority: "high",
    title: "Remove or guard EIP-4844 blob opcode assumptions on QMS",
    whyItMatters:
      "QMS Testnet rejects type-3 blob transactions (`-32003`); `BLOBBASEFEE` returns 1 wei and `BLOBHASH` returns 0.",
    action:
      "Ensure core QMS contract logic does not depend on EIP-4844 blob hashes or blob fee markets.",
    compatibilityNote: "Verified QMS v1 execution-layer difference.",
    needsSpecialistReview: false,
    references: [
      { label: "QMS EVM Compatibility", url: "https://docs.qms.finance/for-developers/evm-compatibility/" },
    ],
  },
  "QS-CRYPTO-007": {
    priority: "planned",
    title: "Replace hardcoded 65/64/33-byte signature length checks",
    whyItMatters:
      "NIST ML-DSA-44 signatures are ~2,420 bytes (public key 1,312 bytes) and SLH-DSA signatures are ~7.8–49 KB. Fixed 65-byte checks will reject future PQ signatures.",
    action:
      "Accept opaque `bytes calldata signature` and delegate length validation to the scheme-specific verifier contract.",
    compatibilityNote: "ML-DSA is NOT a drop-in 65-byte replacement for ECDSA; calldata gas sizing must also be planned.",
    needsSpecialistReview: false,
    exampleBefore: `require(signature.length == 65, "Invalid length");`,
    exampleAfter: `// Delegate length rules to pluggable verifier\ninterface ISigVerifier {\n  function isValid(bytes32 digest, bytes calldata sig) external view returns (bool);\n}\nrequire(verifier.isValid(digest, signature), "Invalid sig");`,
    references: [
      { label: "NIST FIPS 204 (ML-DSA)", url: "https://csrc.nist.gov/pubs/fips/204/final" },
      { label: "NIST FIPS 205 (SLH-DSA)", url: "https://csrc.nist.gov/pubs/fips/205/final" },
    ],
  },
  "QS-CRYPTO-004": {
    priority: "planned",
    title: "Transition external ABIs away from fixed (v, r, s) parameters",
    whyItMatters:
      "Fixed `(uint8 v, bytes32 r, bytes32 s)` parameters can only encode classical ECDSA signatures and force breaking ABI upgrades later.",
    action:
      "For new versions, expose overloaded or primary entrypoints accepting `bytes calldata signature` alongside EIP-1271 support.",
    compatibilityNote: "Keep `(v, r, s)` only where backwards compatibility with legacy EIP-2612 tools is explicitly required.",
    needsSpecialistReview: false,
    references: [
      { label: "EIP-1271 Specification", url: "https://eips.ethereum.org/EIPS/eip-1271" },
    ],
  },
  "QS-CRYPTO-001": {
    priority: "planned",
    title: "Plan algorithm-agility path for direct ecrecover() calls",
    whyItMatters:
      "Direct `ecrecover` couples authorization permanently to secp256k1 (vulnerable to future quantum computers running Shor's algorithm).",
    action:
      "Wrap signature verification behind a modular verifier interface (or EIP-1271 `SignatureChecker`) so classical ECDSA can later coexist with hybrid or PQ schemes.",
    compatibilityNote:
      "QMS Testnet currently uses standard Ethereum ECDSA user signatures—do NOT remove ECDSA prematurely without official PQ account support.",
    needsSpecialistReview: false,
    references: [
      { label: "QMS EVM Compatibility (Accounts)", url: "https://docs.qms.finance/for-developers/evm-compatibility/" },
      { label: "NIST FIPS 204 (ML-DSA)", url: "https://csrc.nist.gov/pubs/fips/204/final" },
    ],
  },
  "QS-CRYPTO-002": {
    priority: "planned",
    title: "Track ECDSA library dependency for future PQ migration",
    whyItMatters:
      "OpenZeppelin ECDSA is safe and recommended today, but still depends on secp256k1 under the hood.",
    action:
      "Inventory every contract relying on ECDSA/EIP-712 so your team can upgrade cleanly once QMS publishes its post-quantum smart-account standards.",
    compatibilityNote: "Not a present-day vulnerability. Continue using audited wrappers today.",
    needsSpecialistReview: false,
    references: [
      { label: "OpenZeppelin ECDSA Docs", url: "https://docs.openzeppelin.com/contracts/5.x/api/utils#ECDSA" },
    ],
  },
  "QS-CRYPTO-003": {
    priority: "planned",
    title: "Specialist review for hardcoded secp256k1 curve math",
    whyItMatters:
      "Custom elliptic-curve constants indicate low-level cryptographic assumptions that are harder to audit and migrate.",
    action:
      "Replace custom curve checks with audited library functions and flag this component for independent cryptography review before migration.",
    compatibilityNote: "Requires manual specialist verification.",
    needsSpecialistReview: true,
    references: [
      { label: "NIST PQC Project", url: "https://csrc.nist.gov/projects/post-quantum-cryptography" },
    ],
  },
  "QS-KEY-001": {
    priority: "planned",
    title: "Design key-rotation or state-migration path for immutable signers",
    whyItMatters:
      "Immutable/constant signer addresses cannot be rotated if compromised or upgraded to post-quantum smart accounts.",
    action:
      "Where governance is acceptable, support rotatable signers guarded by a timelock/multisig; otherwise document a full contract redeployment & migration runbook.",
    compatibilityNote: "Immutability can be valid for trust-minimized contracts if migration expectations are documented.",
    needsSpecialistReview: false,
    references: [
      { label: "OpenZeppelin Ownable2Step", url: "https://docs.openzeppelin.com/contracts/5.x/api/access#Ownable2Step" },
    ],
  },
  "QS-KEY-003": {
    priority: "planned",
    title: "Schedule specialist review for custom cryptographic verifier logic",
    whyItMatters:
      "Hand-written cryptographic verification carries significantly higher implementation risk than standardized, audited libraries.",
    action:
      "Validate against official test vectors (e.g., NIST KATs), add fuzz tests, and arrange a specialist cryptographic audit.",
    compatibilityNote: "Never deploy custom PQ verification to production without an independent review.",
    needsSpecialistReview: true,
    references: [
      { label: "NIST PQC Project", url: "https://csrc.nist.gov/projects/post-quantum-cryptography" },
    ],
  },
  "QS-UPG-004": {
    priority: "high",
    title: "Plan Solidity compiler upgrade (<0.8.0 detected)",
    whyItMatters:
      "Older Solidity versions lack built-in overflow checks, custom errors, and modern library/tooling compatibility.",
    action:
      "Plan a tested upgrade to Solidity `0.8.20+` targeting `prague`/`osaka`/`cancun` EVM settings on QMS Testnet.",
    compatibilityNote: "Requires full regression test suite and storage-layout review if replacing live contracts.",
    needsSpecialistReview: true,
    references: [
      { label: "Solidity 0.8.0 Breaking Changes", url: "https://docs.soliditylang.org/en/latest/080-breaking-changes.html" },
      { label: "QMS EVM Compatibility", url: "https://docs.qms.finance/for-developers/evm-compatibility/" },
    ],
  },
  "QS-PQ-002": {
    priority: "informational",
    title: "Confirm ML-DSA (FIPS 204) conformance & gas budget",
    whyItMatters:
      "QMS Testnet docs do not currently specify native EVM precompiles for on-chain ML-DSA verification.",
    action:
      "Verify parameter sets (`ML-DSA-44`/`65`/`87`) against final FIPS 204 and benchmark calldata/execution gas carefully.",
    compatibilityNote: "Hybrid ML-DSA-44 + Ed25519 is currently live in QMS *finality*, NOT user EVM precompiles.",
    needsSpecialistReview: true,
    references: [
      { label: "NIST FIPS 204 (Final)", url: "https://csrc.nist.gov/pubs/fips/204/final" },
    ],
  },
  "QS-PQ-003": {
    priority: "informational",
    title: "Verify ML-KEM (FIPS 203) is used for key encapsulation—not signing",
    whyItMatters:
      "ML-KEM establishes shared secrets for encryption; it cannot authenticate blockchain transactions.",
    action:
      "Use ML-KEM for confidential key exchange only, and ML-DSA or SLH-DSA for digital signatures.",
    compatibilityNote: "Standards alignment check.",
    needsSpecialistReview: true,
    references: [
      { label: "NIST FIPS 203 (Final)", url: "https://csrc.nist.gov/pubs/fips/203/final" },
    ],
  },
  "QS-PQ-004": {
    priority: "informational",
    title: "Assess SLH-DSA (FIPS 205) signature size & gas tradeoffs",
    whyItMatters:
      "SLH-DSA offers conservative hash-based assumptions but much larger signatures than ML-DSA.",
    action:
      "Reserve SLH-DSA for low-frequency root/recovery signatures rather than high-throughput user transactions.",
    compatibilityNote: "Requires careful EVM gas benchmarking and specialist review.",
    needsSpecialistReview: true,
    references: [
      { label: "NIST FIPS 205 (Final)", url: "https://csrc.nist.gov/pubs/fips/205/final" },
    ],
  },
  "QS-CRYPTO-005": {
    priority: "informational",
    title: "Maintain EIP-1271 readiness advantage",
    whyItMatters:
      "Supporting `isValidSignature(bytes32, bytes)` is already a strong foundation for future PQ smart-account compatibility.",
    action:
      "Verify callers pass dynamic `bytes` signatures without enforcing fixed 65-byte limits.",
    compatibilityNote: "Positive readiness signal.",
    needsSpecialistReview: false,
    references: [
      { label: "EIP-1271 Specification", url: "https://eips.ethereum.org/EIPS/eip-1271" },
    ],
  },
  "QS-UPG-002": {
    priority: "informational",
    title: "Protect proxy upgrade governance before PQ migration",
    whyItMatters:
      "Upgradeable proxies ease cryptographic migration but concentrate trust in the upgrade admin key.",
    action:
      "Use multisig + timelock governance and verify storage-layout compatibility (e.g., ERC-7201) prior to any future crypto upgrade.",
    compatibilityNote: "Upgradeable ≠ automatically safe; governance key itself may still be ECDSA today.",
    needsSpecialistReview: true,
    references: [
      { label: "OpenZeppelin Proxy Docs", url: "https://docs.openzeppelin.com/contracts/5.x/api/proxy" },
    ],
  },
  "QS-PQ-006": {
    priority: "planned",
    title: "Migrate legacy ripemd160() hashes to 256-bit keccak256/sha256",
    whyItMatters:
      "160-bit hashes carry narrower collision and Grover search margins than 256-bit hashes.",
    action: "Use `keccak256` or `sha256` in new commitments, IDs, and message digests.",
    compatibilityNote: "256-bit hash digests remain strong (~128-bit quantum search resistance) under Grover's algorithm.",
    needsSpecialistReview: false,
    references: [{ label: "Solidity Cryptographic Functions", url: "https://docs.soliditylang.org/en/latest/units-and-global-variables.html#mathematical-and-cryptographic-functions" }],
  },
  "QS-SEC-001": {
    priority: "immediate",
    title: "Eliminate potential reentrancy (Checks-Effects-Interactions)",
    whyItMatters: "State changes after external `.call{value:...}` can enable recursive fund drains today.",
    action: "Update balances BEFORE external calls and apply OpenZeppelin `ReentrancyGuard` (`nonReentrant`).",
    compatibilityNote: "Critical present-day vulnerability class; confirm with Foundry/Hardhat exploit tests.",
    needsSpecialistReview: true,
    references: [{ label: "Solidity Reentrancy Guidance", url: "https://docs.soliditylang.org/en/latest/security-considerations.html#re-entrancy" }],
  },
  "QS-SEC-002": {
    priority: "high",
    title: "Validate low-level .call / .send return values",
    whyItMatters: "Ignored boolean return values allow failed transfers to fail silently and corrupt accounting.",
    action: "Check `(bool ok, )` with `require(ok)` or use OpenZeppelin `Address` / `SafeERC20` helpers.",
    compatibilityNote: "Safe drop-in safety improvement.",
    needsSpecialistReview: false,
    references: [{ label: "Solidity Error Handling", url: "https://docs.soliditylang.org/en/latest/security-considerations.html#errors" }],
  },
  "QS-SEC-003": {
    priority: "high",
    title: "Audit and restrict low-level delegatecall() targets",
    whyItMatters: "Unrestricted `delegatecall` allows external code to overwrite storage slots including owner or verifier addresses.",
    action: "Pin targets to audited, timelock-governed implementations (ERC-1967/UUPS) and run storage-layout checks.",
    compatibilityNote: "Requires manual architecture and governance review.",
    needsSpecialistReview: true,
    references: [{ label: "Solidity delegatecall Docs", url: "https://docs.soliditylang.org/en/latest/security-considerations.html#delegatecall-callcode-and-libraries" }],
  },
  "QS-SEC-005": {
    priority: "immediate",
    title: "Enforce access control on privileged setters / remove selfdestruct",
    whyItMatters: "Missing guards on admin/signer/verifier setters expose full contract control; `selfdestruct` is deprecated under Cancun/Osaka.",
    action: "Protect setters with `onlyOwner` (`Ownable2Step`) or `AccessControl` and replace `selfdestruct` with pause/withdraw flags.",
    compatibilityNote: "Verify whether guards exist in inherited parent contracts.",
    needsSpecialistReview: true,
    references: [{ label: "OpenZeppelin Access Control", url: "https://docs.openzeppelin.com/contracts/5.x/access-control" }],
  },
  "QS-SEC-006": {
    priority: "high",
    title: "Replace push-payment loops with pull withdrawals",
    whyItMatters: "Loops making external transfers can be permanently bricked by a reverting recipient or gas-limit exhaustion.",
    action: "Record owed balances and let users claim individually via a pull `withdraw()` function.",
    compatibilityNote: "Prevents griefing and scaling failures.",
    needsSpecialistReview: false,
    references: [{ label: "Solidity Withdrawal Pattern", url: "https://docs.soliditylang.org/en/latest/common-patterns.html#withdrawal-from-contracts" }],
  },
  "QS-SEC-007": {
    priority: "high",
    title: "Avoid AMM spot reserves as direct price oracles",
    whyItMatters: "`getReserves()` spot prices can be skewed inside a single flash-loan transaction.",
    action: "Switch to manipulation-resistant TWAP or decentralized oracle feeds with staleness checks.",
    compatibilityNote: "Requires runtime economic/simulation testing.",
    needsSpecialistReview: true,
    references: [{ label: "Solidity Security Considerations", url: "https://docs.soliditylang.org/en/latest/security-considerations.html" }],
  },
};

const PRIORITY_ORDER = { immediate: 0, high: 1, planned: 2, informational: 3 } as const;

export function buildMigrationPlan(
  scanId: string,
  targetLabel: string,
  findings: StoredFinding[]
): MigrationPlan {
  const seen = new Set<string>();
  const items: MigrationItem[] = [];

  for (const f of findings) {
    if (f.latestReview?.status === "dismissed") continue;
    if (seen.has(f.ruleId)) continue;
    const template = RULE_GUIDANCE[f.ruleId];
    if (!template) continue;
    seen.add(f.ruleId);
    items.push({
      id: `${scanId}:${f.ruleId}`,
      ruleId: f.ruleId,
      ...template,
    });
  }

  items.sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);

  const immediateCount = items.filter((i) => i.priority === "immediate").length;
  const highCount = items.filter((i) => i.priority === "high").length;
  const plannedCount = items.filter((i) => i.priority === "planned").length;
  const specialistReviewCount = items.filter((i) => i.needsSpecialistReview).length;

  const summary =
    items.length === 0
      ? "No rule-triggered migration tasks were generated for this scan (either no cryptographic dependencies were detected, source was unavailable, or findings were dismissed)."
      : `Generated ${items.length} deterministic migration item(s): ${immediateCount} immediate fix(es), ${highCount} high-priority hardening item(s), and ${plannedCount} planned PQ-readiness step(s).`;

  return {
    scanId,
    targetLabel,
    summary,
    immediateCount,
    highCount,
    plannedCount,
    specialistReviewCount,
    items,
    caveat:
      "Illustrative planning guidance only. QuantaShield never automatically replaces production cryptographic code, and ML-DSA cannot be dropped into existing ECDSA slots without architectural review.",
  };
}
