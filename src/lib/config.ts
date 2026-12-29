export const APP_INFO = {
  name: "QMS QuantaShield",
  shortName: "QuantaShield",
  tagline: "Static Solidity Security & Post-Quantum Readiness Analyzer",
  scannerVersion: "0.2.0",
  rulesVersion: "1.1.0",
  disclaimer:
    "Independent builder project — not officially developed, approved, audited, or endorsed by QMS Network.",
  reportDisclaimer:
    "Automated static analysis record — NOT an independent security audit, formal certification, or guarantee of safety or quantum resistance.",
} as const;

/**
 * Verified QMS Testnet (v1 / Testnet 2) parameters.
 * Source: https://docs.qms.finance/for-developers/network-and-rpc/
 * Live-verified on 2026-12-24 via eth_chainId (0x4c18) and Blockscout /api/v2/stats.
 */
export const QMS_TESTNET = {
  name: "QMS Testnet",
  chainId: 19480,
  chainIdHex: "0x4c18",
  currencySymbol: "QMS",
  rpcUrl: process.env.QMS_TESTNET_RPC_URL || "https://rpc.testnet.qms.finance",
  explorerUrl: process.env.QMS_TESTNET_EXPLORER_API_URL || "https://testnet.qmsscan.io",
  docsUrl: "https://docs.qms.finance/for-developers/network-and-rpc/",
  targetBlockTimeSeconds: 10,
  lastVerifiedDate: "2026-12-24",
  // Strict host allowlist to prevent SSRF during contract lookups
  allowedHosts: ["rpc.testnet.qms.finance", "testnet.qmsscan.io"] as readonly string[],
} as const;

/** EIP-1967 standard implementation storage slot */
export const EIP1967_IMPLEMENTATION_SLOT =
  "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc" as const;

/** EIP-1967 standard beacon storage slot */
export const EIP1967_BEACON_SLOT =
  "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50" as const;

/** Upload & analysis safety limits */
export const SCAN_LIMITS = {
  maxFileCount: 25,
  maxSingleFileBytes: 512 * 1024, // 512 KB
  maxTotalBytes: 2 * 1024 * 1024, // 2 MB
  maxPasteBytes: 512 * 1024, // 512 KB
  allowedExtensions: [".sol"] as readonly string[],
  analysisTimeoutMs: 10_000, // 10 s
  externalFetchTimeoutMs: 10_000, // 10 s
} as const;

export const DEFAULT_RETAIN_SOURCE =
  (process.env.QUANTASHIELD_DEFAULT_RETAIN_SOURCE ?? "true").toLowerCase() !== "false";

export const DB_PATH = process.env.QUANTASHIELD_DB_PATH || "data/quantashield.db";

export function assertAllowedExternalUrl(rawUrl: string): URL {
  const url = new URL(rawUrl);
  if (url.protocol !== "https:") {
    throw new Error(`Disallowed protocol for external request: ${url.protocol}`);
  }
  const allowed = new Set<string>(QMS_TESTNET.allowedHosts);
  try {
    allowed.add(new URL(QMS_TESTNET.rpcUrl).hostname);
    allowed.add(new URL(QMS_TESTNET.explorerUrl).hostname);
  } catch {
    // ignore invalid env overrides; fail closed below
  }
  if (!allowed.has(url.hostname)) {
    throw new Error(`External host not in allowlist: ${url.hostname}`);
  }
  return url;
}
