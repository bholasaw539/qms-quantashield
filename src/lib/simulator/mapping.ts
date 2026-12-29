/**
 * Maps static analysis rule IDs to matching isolated educational Attack Simulator labs.
 */
export const RULE_TO_SIMULATOR_LAB: Record<string, { scenarioId: string; label: string }> = {
  "QS-SEC-001": { scenarioId: "reentrancy", label: "Simulate Reentrancy" },
  "QS-SEC-002": { scenarioId: "unsafe-external-call", label: "Simulate Unchecked Call" },
  "QS-SEC-007": { scenarioId: "oracle-manipulation", label: "Simulate Oracle Attack" },
  "QS-SIG-001": { scenarioId: "unsafe-ecrecover", label: "Simulate Zero-Addr Bypass" },
  "QS-SIG-003": { scenarioId: "signature-replay", label: "Simulate Replay Attack" },
  "QS-SIG-004": { scenarioId: "tx-origin-phishing", label: "Simulate tx.origin Phishing" },
  "QS-SIG-005": { scenarioId: "signature-replay", label: "Simulate Cross-Chain Replay" },
  "QS-CRYPTO-007": { scenarioId: "pq-length-lockin", label: "Simulate 65B PQ Trap" },
};
