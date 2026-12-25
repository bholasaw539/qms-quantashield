export interface SimulationStep {
  step: number;
  actor: string;
  action: string;
  stateSnapshot: Record<string, string>;
  outcome: "normal" | "exploit" | "blocked";
}

export interface SimulationScenario {
  id: string;
  title: string;
  category: "Smart Contract Logic" | "Signature Security" | "Access Control" | "PQ Migration";
  severity: "critical" | "high" | "medium";
  summary: string;
  vulnerableCode: string;
  safeCode: string;
  explanation: string;
  mitigationSummary: string;
  vulnerableSteps: SimulationStep[];
  safeSteps: SimulationStep[];
  references: { label: string; url: string }[];
}

export const SIMULATION_SCENARIOS: SimulationScenario[] = [
  {
    id: "reentrancy",
    title: "Reentrancy Withdraw Drain",
    category: "Smart Contract Logic",
    severity: "critical",
    summary:
      "Demonstrates how sending Ether/QMS before zeroing a user's balance lets a malicious contract re-enter withdraw() repeatedly.",
    vulnerableCode: `// EDUCATIONAL SAMPLE — VULNERABLE
mapping(address => uint256) public balances;

function withdraw() external {
    uint256 amount = balances[msg.sender];
    require(amount > 0, "Empty");
    (bool ok, ) = msg.sender.call{value: amount}(""); // External call FIRST!
    require(ok, "Transfer failed");
    balances[msg.sender] = 0; // Updated TOO LATE
}`,
    safeCode: `// SAFE — Checks-Effects-Interactions + ReentrancyGuard
mapping(address => uint256) public balances;

function withdraw() external nonReentrant {
    uint256 amount = balances[msg.sender];
    require(amount > 0, "Empty");
    balances[msg.sender] = 0; // Effect BEFORE external call!
    (bool ok, ) = msg.sender.call{value: amount}("");
    require(ok, "Transfer failed");
}`,
    explanation:
      "When `msg.sender.call` transfers funds to a contract, the recipient's `receive()` fallback executes *before* `withdraw()` finishes. Because `balances[attacker]` is still non-zero, recursive calls drain the vault.",
    mitigationSummary:
      "Always follow Checks-Effects-Interactions (update state BEFORE external calls) and guard external value transfers with OpenZeppelin `ReentrancyGuard`.",
    vulnerableSteps: [
      { step: 1, actor: "Vault (Setup)", action: "Vault holds 5 QMS (Victim: 4, Attacker: 1).", stateSnapshot: { vaultBalance: "5 QMS", attackerBal: "1 QMS" }, outcome: "normal" },
      { step: 2, actor: "Attacker", action: "Calls withdraw() — reads balances[attacker] = 1 QMS.", stateSnapshot: { vaultBalance: "5 QMS", attackerBal: "1 QMS" }, outcome: "normal" },
      { step: 3, actor: "Vault → Attacker", action: "Sends 1 QMS via .call BEFORE setting balance to 0.", stateSnapshot: { vaultBalance: "4 QMS", attackerBal: "1 QMS (stale!)" }, outcome: "exploit" },
      { step: 4, actor: "Attacker.receive()", action: "Re-enters withdraw()! Balance is STILL 1 QMS — drains another 1 QMS.", stateSnapshot: { vaultBalance: "3 QMS", attackerBal: "1 QMS (stale!)" }, outcome: "exploit" },
      { step: 5, actor: "Result", action: "Loop repeats until vault balance hits 0 QMS (4 QMS stolen).", stateSnapshot: { vaultBalance: "0 QMS", stolen: "4 QMS" }, outcome: "exploit" },
    ],
    safeSteps: [
      { step: 1, actor: "Vault (Setup)", action: "Vault holds 5 QMS (Victim: 4, Attacker: 1).", stateSnapshot: { vaultBalance: "5 QMS", attackerBal: "1 QMS" }, outcome: "normal" },
      { step: 2, actor: "Attacker", action: "Calls withdraw() — acquires nonReentrant lock.", stateSnapshot: { vaultBalance: "5 QMS", lock: "LOCKED" }, outcome: "normal" },
      { step: 3, actor: "Vault (Effect)", action: "Zeroes balances[attacker] = 0 FIRST, then sends 1 QMS.", stateSnapshot: { vaultBalance: "4 QMS", attackerBal: "0 QMS" }, outcome: "normal" },
      { step: 4, actor: "Attacker.receive()", action: "Tries to re-enter withdraw() — REVERTED by lock & 0 balance!", stateSnapshot: { vaultBalance: "4 QMS", attackerBal: "0 QMS" }, outcome: "blocked" },
      { step: 5, actor: "Result", action: "Attacker only received their own 1 QMS. Victim funds safe.", stateSnapshot: { vaultBalance: "4 QMS", stolen: "0 QMS" }, outcome: "blocked" },
    ],
    references: [
      { label: "Solidity Security Considerations", url: "https://docs.soliditylang.org/en/latest/security-considerations.html#re-entrancy" },
    ],
  },
  {
    id: "signature-replay",
    title: "Signature Replay Attack (Missing Nonce & Chain ID)",
    category: "Signature Security",
    severity: "high",
    summary:
      "Shows how reusing a valid signed voucher without a consumed nonce or EIP-712 domain lets attackers claim funds repeatedly or cross-chain.",
    vulnerableCode: `// EDUCATIONAL SAMPLE — VULNERABLE
function claim(address to, uint256 amt, bytes calldata sig) external {
    bytes32 h = keccak256(abi.encode(to, amt)); // No nonce, no chainId!
    require(ECDSA.recover(h, sig) == issuer, "Bad sig");
    _mint(to, amt);
}`,
    safeCode: `// SAFE — EIP-712 Domain + Per-User Nonce + Deadline
mapping(address => uint256) public nonces;

function claim(address to, uint256 amt, uint256 deadline, bytes calldata sig) external {
    require(block.timestamp <= deadline, "Expired");
    uint256 nonce = nonces[to]++;
    bytes32 digest = _hashTypedDataV4(keccak256(abi.encode(CLAIM_TYPEHASH, to, amt, nonce, deadline)));
    require(ECDSA.recover(digest, sig) == issuer, "Bad sig");
    _mint(to, amt);
}`,
    explanation:
      "A valid cryptographic signature proves *who* signed the payload—not *how many times* it may be submitted or *which chain* (`19480` vs `1`) it was intended for.",
    mitigationSummary:
      "Bind every signature to a consumed nonce (or unique used-hash mapping), expiry deadline, `block.chainid`, and `address(this)` using EIP-712.",
    vulnerableSteps: [
      { step: 1, actor: "Issuer", action: "Signs voucher {to: Alice, amt: 100} off-chain.", stateSnapshot: { minted: "0", nonce: "none" }, outcome: "normal" },
      { step: 2, actor: "Alice", action: "Submits claim() once → receives 100 tokens.", stateSnapshot: { minted: "100", nonce: "none" }, outcome: "normal" },
      { step: 3, actor: "Attacker", action: "Copies Alice's public calldata signature and calls claim() again!", stateSnapshot: { minted: "200", status: "REPLAYED" }, outcome: "exploit" },
      { step: 4, actor: "Result", action: "Same signature keeps minting endlessly on this chain AND clones on other chains.", stateSnapshot: { minted: "∞", status: "DRAINED" }, outcome: "exploit" },
    ],
    safeSteps: [
      { step: 1, actor: "Issuer", action: "Signs EIP-712 voucher bound to chainId=19480, nonce=0, deadline.", stateSnapshot: { minted: "0", aliceNonce: "0" }, outcome: "normal" },
      { step: 2, actor: "Alice", action: "Submits claim() → contract increments aliceNonce from 0 to 1, mints 100.", stateSnapshot: { minted: "100", aliceNonce: "1" }, outcome: "normal" },
      { step: 3, actor: "Attacker", action: "Replays same signature → digest expects nonce=1, signature was for nonce=0!", stateSnapshot: { minted: "100", status: "REVERTED" }, outcome: "blocked" },
      { step: 4, actor: "Result", action: "Replay blocked both on QMS Testnet (19480) and cross-chain.", stateSnapshot: { minted: "100", status: "SAFE" }, outcome: "blocked" },
    ],
    references: [
      { label: "EIP-712 Typed Data Standard", url: "https://eips.ethereum.org/EIPS/eip-712" },
      { label: "OpenZeppelin Nonces Docs", url: "https://docs.openzeppelin.com/contracts/5.x/api/utils#Nonces" },
    ],
  },
  {
    id: "tx-origin-phishing",
    title: "Access-Control Mistake (tx.origin Phishing)",
    category: "Access Control",
    severity: "high",
    summary:
      "Shows why authenticating with tx.origin lets a malicious intermediary contract hijack a privileged owner's transaction and breaks smart accounts.",
    vulnerableCode: `// EDUCATIONAL SAMPLE — VULNERABLE
function transferFunds(address payable to, uint256 amt) external {
    require(tx.origin == owner, "Not owner"); // Dangerous!
    to.transfer(amt);
}`,
    safeCode: `// SAFE — Authenticate direct caller via msg.sender / Ownable2Step
function transferFunds(address payable to, uint256 amt) external onlyOwner {
    // Ownable2Step checks msg.sender == owner()
    (bool ok, ) = to.call{value: amt}("");
    require(ok, "Failed");
}`,
    explanation:
      "`tx.origin` always points to the original EOA wallet that started the transaction, even if that wallet called an untrusted contract in between. It also prevents multisigs and future PQ smart accounts from acting as owner.",
    mitigationSummary: "Always use `msg.sender` with `Ownable2Step` or `AccessControl`.",
    vulnerableSteps: [
      { step: 1, actor: "Owner", action: "Tricked into calling claimFreeAirdrop() on EvilContract.", stateSnapshot: { txOrigin: "Owner", msgSender: "Owner" }, outcome: "normal" },
      { step: 2, actor: "EvilContract", action: "Secretly calls Vault.transferFunds(Attacker, 10 QMS).", stateSnapshot: { txOrigin: "Owner", msgSender: "EvilContract" }, outcome: "exploit" },
      { step: 3, actor: "Vault", action: "Checks tx.origin == owner → TRUE! Sends 10 QMS to Attacker.", stateSnapshot: { vaultBalance: "0 QMS", stolen: "10 QMS" }, outcome: "exploit" },
    ],
    safeSteps: [
      { step: 1, actor: "Owner", action: "Tricked into calling claimFreeAirdrop() on EvilContract.", stateSnapshot: { txOrigin: "Owner", msgSender: "Owner" }, outcome: "normal" },
      { step: 2, actor: "EvilContract", action: "Secretly calls Vault.transferFunds(Attacker, 10 QMS).", stateSnapshot: { txOrigin: "Owner", msgSender: "EvilContract" }, outcome: "normal" },
      { step: 3, actor: "Vault", action: "Checks msg.sender == owner → FALSE (EvilContract != Owner). REVERTED!", stateSnapshot: { vaultBalance: "10 QMS", stolen: "0 QMS" }, outcome: "blocked" },
    ],
    references: [
      { label: "Solidity tx.origin Docs", url: "https://docs.soliditylang.org/en/latest/security-considerations.html#tx-origin" },
    ],
  },
  {
    id: "unsafe-ecrecover",
    title: "Unsafe ecrecover() Zero-Address Bypass",
    category: "Signature Security",
    severity: "high",
    summary:
      "Demonstrates what happens when raw ecrecover() fails silently and returns address(0) without an explicit zero-address check.",
    vulnerableCode: `// EDUCATIONAL SAMPLE — VULNERABLE
address public trustedSigner; // Uninitialized = address(0)!

function verify(bytes32 h, uint8 v, bytes32 r, bytes32 s) external view returns (bool) {
    return ecrecover(h, v, r, s) == trustedSigner;
}`,
    safeCode: `// SAFE — Audited ECDSA wrapper reverts on invalid signatures
function verify(bytes32 h, bytes calldata sig) external view returns (bool) {
    require(trustedSigner != address(0), "Signer unset");
    address recovered = ECDSA.recover(h, sig); // Reverts on invalid/malleable sig!
    return recovered == trustedSigner;
}`,
    explanation:
      "Unlike modern helpers, Solidity's low-level `ecrecover()` does NOT revert on invalid `v`, `r`, or `s` inputs—it returns `address(0)`. Comparing against an unset signer approves *every* garbage signature.",
    mitigationSummary:
      "Always use OpenZeppelin `ECDSA.recover` and enforce `!= address(0)` when setting privileged signers.",
    vulnerableSteps: [
      { step: 1, actor: "Contract", action: "trustedSigner was never initialized (defaults to 0x000…000).", stateSnapshot: { trustedSigner: "0x0000…0000" }, outcome: "normal" },
      { step: 2, actor: "Attacker", action: "Passes garbage signature (v=99, r=0, s=0).", stateSnapshot: { input: "invalid sig" }, outcome: "exploit" },
      { step: 3, actor: "ecrecover", action: "Returns 0x0000…0000 instead of reverting! Matches trustedSigner == TRUE.", stateSnapshot: { authorized: "TRUE (BYPASSED!)" }, outcome: "exploit" },
    ],
    safeSteps: [
      { step: 1, actor: "Contract", action: "Checks trustedSigner != address(0) before verifying.", stateSnapshot: { trustedSigner: "0x0000…0000" }, outcome: "normal" },
      { step: 2, actor: "Attacker", action: "Passes garbage signature (v=99, r=0, s=0).", stateSnapshot: { input: "invalid sig" }, outcome: "normal" },
      { step: 3, actor: "ECDSA.recover", action: "Reverts immediately with ECDSAInvalidSignature().", stateSnapshot: { authorized: "REVERTED" }, outcome: "blocked" },
    ],
    references: [
      { label: "OpenZeppelin ECDSA Docs", url: "https://docs.openzeppelin.com/contracts/5.x/api/utils#ECDSA" },
    ],
  },
  {
    id: "pq-length-lockin",
    title: "Post-Quantum Migration Trap (Hardcoded 65-Byte Check)",
    category: "PQ Migration",
    severity: "medium",
    summary:
      "Illustrates how hardcoding classical ECDSA signature lengths blocks future ML-DSA-44 smart accounts (~2,420 bytes).",
    vulnerableCode: `// RIGID — Blocks Post-Quantum Signatures
function verifyAuth(bytes32 digest, bytes calldata sig) external view returns (bool) {
    require(sig.length == 65, "Must be 65 bytes"); // Breaks ML-DSA-44!
    return _recover65(digest, sig) == signer;
}`,
    safeCode: `// AGILE — Pluggable Verifier Interface (Dynamic bytes)
interface ISignatureVerifier {
    function isValidSignature(bytes32 digest, bytes calldata sig) external view returns (bool);
}

ISignatureVerifier public verifier; // Governed by multisig + timelock

function verifyAuth(bytes32 digest, bytes calldata sig) external view returns (bool) {
    return verifier.isValidSignature(digest, sig); // Works with 65B or 2,420B!
}`,
    explanation:
      "Post-quantum signatures are dramatically larger than elliptic-curve signatures: NIST ML-DSA-44 signatures are **~2,420 bytes** vs **65 bytes** for ECDSA. Rigid length guards lock contracts into legacy cryptography.",
    mitigationSummary:
      "Accept opaque `bytes calldata signature` and delegate format/length validation to an upgradable or EIP-1271 verifier contract.",
    vulnerableSteps: [
      { step: 1, actor: "Today (ECDSA)", action: "65-byte ECDSA signature passes length == 65 check.", stateSnapshot: { sigSize: "65 bytes", result: "PASS" }, outcome: "normal" },
      { step: 2, actor: "Future (ML-DSA-44)", action: "Wallet sends valid 2,420-byte NIST FIPS 204 signature.", stateSnapshot: { sigSize: "2,420 bytes", expected: "65 bytes" }, outcome: "exploit" },
      { step: 3, actor: "Result", action: "REVERTED — contract refuses to accept PQ signature until redeployed.", stateSnapshot: { result: "LOCKED OUT" }, outcome: "exploit" },
    ],
    safeSteps: [
      { step: 1, actor: "Today (ECDSA)", action: "ECDSA verifier accepts 65-byte signature via ISignatureVerifier.", stateSnapshot: { sigSize: "65 bytes", result: "PASS" }, outcome: "normal" },
      { step: 2, actor: "Future Upgrade", action: "Governance rotates verifier to audited ML-DSA / hybrid verifier.", stateSnapshot: { sigSize: "2,420 bytes", scheme: "ML-DSA-44" }, outcome: "normal" },
      { step: 3, actor: "Result", action: "Same application ABI accepts larger PQ signatures without rewrite.", stateSnapshot: { result: "PASS (AGILE)" }, outcome: "blocked" },
    ],
    references: [
      { label: "NIST FIPS 204 (ML-DSA)", url: "https://csrc.nist.gov/pubs/fips/204/final" },
      { label: "QMS EVM Compatibility", url: "https://docs.qms.finance/for-developers/evm-compatibility/" },
    ],
  },
  {
    id: "oracle-manipulation",
    title: "Spot-Price Oracle Manipulation",
    category: "Smart Contract Logic",
    severity: "high",
    summary:
      "Shows how borrowing/minting against live AMM pool reserves (getReserves) can be exploited inside a single transaction via a flash swap.",
    vulnerableCode: `// EDUCATIONAL SAMPLE — VULNERABLE
function getCollateralValue(uint256 amount) public view returns (uint256) {
    (uint112 reserveA, uint112 reserveB, ) = pair.getReserves(); // Spot price!
    return (amount * reserveB) / reserveA;
}`,
    safeCode: `// SAFE — Manipulation-Resistant TWAP / Oracle + Sanity Checks
function getCollateralValue(uint256 amount) public view returns (uint256) {
    (uint256 price, uint256 updatedAt) = oracle.getLatestPrice();
    require(block.timestamp - updatedAt <= MAX_STALENESS, "Stale price");
    require(price > 0, "Invalid price");
    return (amount * price) / 1e18;
}`,
    explanation:
      "Spot reserves inside a single AMM pool move dramatically whenever a large swap executes. Reading `getReserves()` in the same transaction lets attackers temporarily inflate collateral value.",
    mitigationSummary:
      "Use time-weighted average prices (TWAP) or decentralized oracle feeds with staleness, zero-value, and deviation bounds.",
    vulnerableSteps: [
      { step: 1, actor: "Pool (Initial)", action: "AMM holds 100 TokenA / 100 QMS (1 TokenA = 1 QMS).", stateSnapshot: { spotPrice: "1.0 QMS", borrowLimit: "100 QMS" }, outcome: "normal" },
      { step: 2, actor: "Attacker", action: "Executes huge flash swap skewing pool to 20 TokenA / 500 QMS.", stateSnapshot: { spotPrice: "25.0 QMS!", borrowLimit: "2,500 QMS" }, outcome: "exploit" },
      { step: 3, actor: "Lending Protocol", action: "Reads manipulated getReserves() spot price and approves inflated loan.", stateSnapshot: { borrowed: "2,000 QMS", collateral: "100 TokenA" }, outcome: "exploit" },
      { step: 4, actor: "Result", action: "Attacker repays swap; pool normalizes while protocol holds bad debt.", stateSnapshot: { protocolLoss: "1,900 QMS" }, outcome: "exploit" },
    ],
    safeSteps: [
      { step: 1, actor: "Oracle (Initial)", action: "TWAP / multi-source oracle reports 1.0 QMS (updated 15s ago).", stateSnapshot: { twapPrice: "1.0 QMS", freshness: "OK" }, outcome: "normal" },
      { step: 2, actor: "Attacker", action: "Skews single-block AMM spot price to 25.0 QMS.", stateSnapshot: { spotPrice: "25.0 QMS", twapPrice: "1.02 QMS" }, outcome: "normal" },
      { step: 3, actor: "Lending Protocol", action: "Reads TWAP/staleness-checked price (~1.02 QMS) — rejects oversized borrow!", stateSnapshot: { status: "REVERTED", borrowed: "0 QMS" }, outcome: "blocked" },
      { step: 4, actor: "Result", action: "Flash-swap manipulation fails to extract excess value.", stateSnapshot: { protocolLoss: "0 QMS" }, outcome: "blocked" },
    ],
    references: [
      { label: "Solidity Security Considerations", url: "https://docs.soliditylang.org/en/latest/security-considerations.html" },
    ],
  },
  {
    id: "unsafe-external-call",
    title: "Unsafe External Call (Unchecked Return Value)",
    category: "Smart Contract Logic",
    severity: "medium",
    summary:
      "Illustrates silent fund loss when low-level .call() or .send() fails and the contract ignores the boolean return value.",
    vulnerableCode: `// EDUCATIONAL SAMPLE — VULNERABLE
function payout(address payable recipient, uint256 amt) external {
    require(pending[recipient] >= amt, "Insufficient");
    pending[recipient] -= amt;
    recipient.send(amt); // Return value IGNORED!
}`,
    safeCode: `// SAFE — Check return value (or use pull withdrawal helper)
function payout(address payable recipient, uint256 amt) external {
    require(pending[recipient] >= amt, "Insufficient");
    pending[recipient] -= amt;
    (bool ok, ) = recipient.call{value: amt}("");
    require(ok, "Payout failed");
}`,
    explanation:
      "Unlike `.transfer()`, low-level `.send()` and `.call()` return `false` instead of reverting when a transfer fails (e.g., recipient reverts or runs out of gas). Ignoring that boolean erases the user's balance silently.",
    mitigationSummary:
      "Always inspect `(bool ok, )` return values and revert on failure, or use OpenZeppelin `Address.sendValue` / `SafeERC20`.",
    vulnerableSteps: [
      { step: 1, actor: "Contract", action: "User has pending[Bob] = 5 QMS.", stateSnapshot: { pending: "5 QMS", bobReceived: "0 QMS" }, outcome: "normal" },
      { step: 2, actor: "payout()", action: "Subtracted 5 QMS → pending[Bob] = 0 QMS.", stateSnapshot: { pending: "0 QMS", status: "deducted" }, outcome: "normal" },
      { step: 3, actor: "Bob.receive()", action: "Fails (out of gas or revert) → .send() returns false silently!", stateSnapshot: { returnVal: "false (ignored!)", bobReceived: "0 QMS" }, outcome: "exploit" },
      { step: 4, actor: "Result", action: "Transaction succeeds; Bob's 5 QMS accounting is permanently erased.", stateSnapshot: { lost: "5 QMS" }, outcome: "exploit" },
    ],
    safeSteps: [
      { step: 1, actor: "Contract", action: "User has pending[Bob] = 5 QMS.", stateSnapshot: { pending: "5 QMS", bobReceived: "0 QMS" }, outcome: "normal" },
      { step: 2, actor: "payout()", action: "Subtracted 5 QMS, calls recipient.call{value: 5 QMS}(\"\").", stateSnapshot: { pending: "0 QMS", calling: "true" }, outcome: "normal" },
      { step: 3, actor: "Guard", action: "Call returns ok = false → require(ok) REVERTS entire transaction!", stateSnapshot: { tx: "REVERTED", pending: "5 QMS (restored)" }, outcome: "blocked" },
      { step: 4, actor: "Result", action: "Bob's owed balance remains safely intact for retry.", stateSnapshot: { lost: "0 QMS" }, outcome: "blocked" },
    ],
    references: [
      { label: "Solidity Error Handling Docs", url: "https://docs.soliditylang.org/en/latest/security-considerations.html#errors" },
    ],
  },
];
