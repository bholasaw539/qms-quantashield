import { createPublicClient, defineChain, http, type Address, type Hex } from "viem";
import {
  EIP1967_BEACON_SLOT,
  EIP1967_IMPLEMENTATION_SLOT,
  QMS_TESTNET,
  SCAN_LIMITS,
  assertAllowedExternalUrl,
} from "@/lib/config";
import type { SourceFileInput } from "@/lib/analyzer/types";
import { isValidContractAddress, sanitizeSolidityPath } from "@/lib/validation";

const qmsTestnetChain = defineChain({
  id: QMS_TESTNET.chainId,
  name: QMS_TESTNET.name,
  nativeCurrency: { name: "QMS", symbol: "QMS", decimals: 18 },
  rpcUrls: {
    default: { http: [QMS_TESTNET.rpcUrl] },
  },
  blockExplorers: {
    default: { name: "QMSScan", url: QMS_TESTNET.explorerUrl },
  },
});

function makeRpcClient() {
  assertAllowedExternalUrl(QMS_TESTNET.rpcUrl);
  return createPublicClient({
    chain: qmsTestnetChain,
    transport: http(QMS_TESTNET.rpcUrl, {
      timeout: SCAN_LIMITS.externalFetchTimeoutMs,
      retryCount: 1,
    }),
  });
}

async function safeFetchJson(rawUrl: string): Promise<Record<string, unknown>> {
  const url = assertAllowedExternalUrl(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SCAN_LIMITS.externalFetchTimeoutMs);
  try {
    const res = await fetch(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`Explorer API returned HTTP ${res.status}`);
    }
    const data = await res.json();
    if (!data || typeof data !== "object") {
      throw new Error("Explorer API returned non-object JSON.");
    }
    return data as Record<string, unknown>;
  } finally {
    clearTimeout(timer);
  }
}

export interface QmsNetworkStatus {
  checkedAt: string;
  chainName: string;
  expectedChainId: number;
  rpc: {
    ok: boolean;
    url: string;
    chainId: number | null;
    chainIdMatches: boolean;
    blockNumber: number | null;
    safeBlockNumber: number | null;
    finalizedTagBlockNumber: number | null;
    safeMatchesFinalized: boolean | null;
    gasPriceGwei: string | null;
    clientVersion: string | null;
    latencyMs: number | null;
    error: string | null;
  };
  explorer: {
    ok: boolean;
    url: string;
    finalizedBlockNumber: number | null;
    averageBlockTimeMs: number | null;
    totalTransactions: string | null;
    totalAddresses: string | null;
    error: string | null;
  };
}

export async function getQmsNetworkStatus(): Promise<QmsNetworkStatus> {
  const checkedAt = new Date().toISOString();
  const rpcStart = Date.now();

  const rpcPromise = (async (): Promise<QmsNetworkStatus["rpc"]> => {
    try {
      const client = makeRpcClient();
      const [chainId, blockNum, clientVersion, gasPriceWei, safeBlock, finalizedBlock] = await Promise.all([
        client.getChainId(),
        client.getBlockNumber(),
        client.request({ method: "web3_clientVersion" }).catch(() => null),
        client.getGasPrice().catch(() => null),
        client.getBlock({ blockTag: "safe" }).catch(() => null),
        client.getBlock({ blockTag: "finalized" }).catch(() => null),
      ]);
      const safeNum = safeBlock?.number !== undefined ? Number(safeBlock.number) : null;
      const finNum = finalizedBlock?.number !== undefined ? Number(finalizedBlock.number) : null;
      return {
        ok: true,
        url: QMS_TESTNET.rpcUrl,
        chainId,
        chainIdMatches: chainId === QMS_TESTNET.chainId,
        blockNumber: Number(blockNum),
        safeBlockNumber: safeNum,
        finalizedTagBlockNumber: finNum,
        safeMatchesFinalized: safeNum !== null && finNum !== null ? safeNum === finNum : null,
        gasPriceGwei: gasPriceWei !== null ? (Number(gasPriceWei) / 1e9).toFixed(3) : null,
        clientVersion: typeof clientVersion === "string" ? clientVersion : null,
        latencyMs: Date.now() - rpcStart,
        error: null,
      };
    } catch (err) {
      return {
        ok: false,
        url: QMS_TESTNET.rpcUrl,
        chainId: null,
        chainIdMatches: false,
        blockNumber: null,
        safeBlockNumber: null,
        finalizedTagBlockNumber: null,
        safeMatchesFinalized: null,
        gasPriceGwei: null,
        clientVersion: null,
        latencyMs: null,
        error: err instanceof Error ? err.message.slice(0, 220) : "RPC request failed.",
      };
    }
  })();

  const explorerPromise = (async (): Promise<QmsNetworkStatus["explorer"]> => {
    try {
      const stats = await safeFetchJson(`${QMS_TESTNET.explorerUrl}/api/v2/stats`);
      return {
        ok: true,
        url: QMS_TESTNET.explorerUrl,
        finalizedBlockNumber:
          typeof stats.finalized_block_number === "number" ? stats.finalized_block_number : null,
        averageBlockTimeMs:
          typeof stats.average_block_time === "number" ? Math.round(stats.average_block_time) : null,
        totalTransactions:
          typeof stats.total_transactions === "string" || typeof stats.total_transactions === "number"
            ? String(stats.total_transactions)
            : null,
        totalAddresses:
          typeof stats.total_addresses === "string" || typeof stats.total_addresses === "number"
            ? String(stats.total_addresses)
            : null,
        error: null,
      };
    } catch (err) {
      return {
        ok: false,
        url: QMS_TESTNET.explorerUrl,
        finalizedBlockNumber: null,
        averageBlockTimeMs: null,
        totalTransactions: null,
        totalAddresses: null,
        error: err instanceof Error ? err.message.slice(0, 220) : "Explorer API request failed.",
      };
    }
  })();

  const [rpc, explorer] = await Promise.all([rpcPromise, explorerPromise]);

  return {
    checkedAt,
    chainName: QMS_TESTNET.name,
    expectedChainId: QMS_TESTNET.chainId,
    rpc,
    explorer,
  };
}

function slotToAddress(slotValue: Hex | undefined): string | null {
  if (!slotValue || slotValue.length < 42) return null;
  const candidate = `0x${slotValue.slice(-40)}`.toLowerCase();
  if (candidate === "0x0000000000000000000000000000000000000000") return null;
  return isValidContractAddress(candidate) ? candidate : null;
}

function safeSourcePath(raw: string, fallback: string): string {
  const res = sanitizeSolidityPath(raw);
  if (res.ok) return res.path;
  const fb = sanitizeSolidityPath(fallback);
  return fb.ok ? fb.path : "Contract.sol";
}

function parseStandardJsonSources(sourceCode: string): SourceFileInput[] | null {
  const trimmed = sourceCode.trim();
  let jsonCandidate = trimmed;
  if (trimmed.startsWith("{{") && trimmed.endsWith("}}")) {
    jsonCandidate = trimmed.slice(1, -1);
  }
  if (!jsonCandidate.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(jsonCandidate) as { sources?: Record<string, { content?: string }> };
    if (!parsed.sources || typeof parsed.sources !== "object") return null;
    const files: SourceFileInput[] = [];
    let idx = 0;
    for (const [rawPath, entry] of Object.entries(parsed.sources)) {
      if (typeof entry?.content !== "string") continue;
      idx += 1;
      files.push({
        path: safeSourcePath(rawPath, `Source_${idx}.sol`),
        content: entry.content,
      });
      if (files.length >= SCAN_LIMITS.maxFileCount) break;
    }
    return files.length > 0 ? files : null;
  } catch {
    return null;
  }
}

export interface QmsContractLookupResult {
  address: string;
  hasBytecode: boolean;
  bytecodeLength: number;
  contractName: string | null;
  sourceVerified: boolean;
  compilerVersion: string | null;
  evmVersion: string | null;
  licenseType: string | null;
  sourceApiUsed: "blockscout-v2" | "blockscout-v1" | "none";
  files: SourceFileInput[];
  proxyInfo: {
    isProxy: boolean;
    proxyType: string | null;
    implementations: string[];
  };
  notes: string[];
}

export async function fetchQmsContract(rawAddress: string): Promise<QmsContractLookupResult> {
  const address = rawAddress.trim().toLowerCase();
  if (!isValidContractAddress(address)) {
    throw new Error("Invalid EVM contract address format.");
  }

  const notes: string[] = [];
  let hasBytecode = false;
  let bytecodeLength = 0;
  let slotImpl: string | null = null;
  let slotBeacon: string | null = null;

  // Step 1: Read-only RPC metadata check
  try {
    const client = makeRpcClient();
    const [bytecode, rawImplSlot, rawBeaconSlot] = await Promise.all([
      client.getCode({ address: address as Address }),
      client.getStorageAt({ address: address as Address, slot: EIP1967_IMPLEMENTATION_SLOT }).catch(() => undefined),
      client.getStorageAt({ address: address as Address, slot: EIP1967_BEACON_SLOT }).catch(() => undefined),
    ]);
    if (bytecode && bytecode !== "0x") {
      hasBytecode = true;
      bytecodeLength = Math.floor((bytecode.length - 2) / 2);
    }
    slotImpl = slotToAddress(rawImplSlot);
    slotBeacon = slotToAddress(rawBeaconSlot);
  } catch (err) {
    notes.push(
      `QMS RPC metadata check failed: ${err instanceof Error ? err.message.slice(0, 160) : "Unknown error"}.`
    );
  }

  let contractName: string | null = null;
  let sourceVerified = false;
  let compilerVersion: string | null = null;
  let evmVersion: string | null = null;
  let licenseType: string | null = null;
  let sourceApiUsed: QmsContractLookupResult["sourceApiUsed"] = "none";
  let files: SourceFileInput[] = [];
  let proxyType: string | null = null;
  const implementations = new Set<string>();
  if (slotImpl) implementations.add(slotImpl);
  if (slotBeacon) implementations.add(slotBeacon);

  // Step 2: Primary verified source lookup via Blockscout V2
  try {
    const v2 = await safeFetchJson(`${QMS_TESTNET.explorerUrl}/api/v2/smart-contracts/${address}`);
    contractName = typeof v2.name === "string" ? v2.name : null;
    compilerVersion = typeof v2.compiler_version === "string" ? v2.compiler_version : null;
    evmVersion = typeof v2.evm_version === "string" ? v2.evm_version : null;
    licenseType = typeof v2.license_type === "string" ? v2.license_type : null;
    proxyType = typeof v2.proxy_type === "string" ? v2.proxy_type : null;

    if (Array.isArray(v2.implementations)) {
      for (const imp of v2.implementations) {
        const addr =
          typeof imp === "string"
            ? imp
            : imp && typeof imp === "object" && typeof (imp as Record<string, unknown>).address === "string"
              ? String((imp as Record<string, unknown>).address)
              : null;
        if (addr && isValidContractAddress(addr)) implementations.add(addr.toLowerCase());
      }
    }

    if (v2.is_verified === true && typeof v2.source_code === "string" && v2.source_code.trim().length > 0) {
      sourceVerified = true;
      sourceApiUsed = "blockscout-v2";
      const stdFiles = parseStandardJsonSources(v2.source_code);
      if (stdFiles) {
        files = stdFiles;
      } else {
        const mainPath = safeSourcePath(
          typeof v2.file_path === "string" && v2.file_path ? v2.file_path : `${contractName ?? "Contract"}.sol`,
          `${contractName ?? "Contract"}.sol`
        );
        files.push({ path: mainPath, content: v2.source_code });
        if (Array.isArray(v2.additional_sources)) {
          let extraIdx = 0;
          for (const extra of v2.additional_sources) {
            if (files.length >= SCAN_LIMITS.maxFileCount) {
              notes.push(`Contract contains more than ${SCAN_LIMITS.maxFileCount} files; extra files were skipped.`);
              break;
            }
            if (extra && typeof extra === "object") {
              const ex = extra as Record<string, unknown>;
              if (typeof ex.source_code === "string" && ex.source_code.trim().length > 0) {
                extraIdx += 1;
                files.push({
                  path: safeSourcePath(
                    typeof ex.file_path === "string" ? ex.file_path : `Additional_${extraIdx}.sol`,
                    `Additional_${extraIdx}.sol`
                  ),
                  content: ex.source_code,
                });
              }
            }
          }
        }
      }
    }
  } catch (err) {
    notes.push(
      `Blockscout V2 API lookup note: ${err instanceof Error ? err.message.slice(0, 140) : "Unavailable"}. Falling back to V1 API.`
    );
  }

  // Step 3: Fallback via Blockscout V1 Etherscan-compatible API
  if (!sourceVerified) {
    try {
      const v1 = await safeFetchJson(
        `${QMS_TESTNET.explorerUrl}/api?module=contract&action=getsourcecode&address=${address}`
      );
      if (Array.isArray(v1.result) && v1.result.length > 0) {
        const row = v1.result[0] as Record<string, unknown>;
        const rawSrc = typeof row.SourceCode === "string" ? row.SourceCode : "";
        if (rawSrc.trim().length > 0) {
          sourceVerified = true;
          sourceApiUsed = "blockscout-v1";
          contractName = contractName ?? (typeof row.ContractName === "string" && row.ContractName ? row.ContractName : null);
          compilerVersion = compilerVersion ?? (typeof row.CompilerVersion === "string" && row.CompilerVersion ? row.CompilerVersion : null);
          if (typeof row.Implementation === "string" && isValidContractAddress(row.Implementation)) {
            implementations.add(row.Implementation.toLowerCase());
          }
          const stdFiles = parseStandardJsonSources(rawSrc);
          if (stdFiles) {
            files = stdFiles;
          } else {
            files.push({
              path: safeSourcePath(`${contractName ?? "Contract"}.sol`, "Contract.sol"),
              content: rawSrc,
            });
            if (Array.isArray(row.AdditionalSources)) {
              let idx = 0;
              for (const extra of row.AdditionalSources) {
                if (files.length >= SCAN_LIMITS.maxFileCount) break;
                if (extra && typeof extra === "object") {
                  const ex = extra as Record<string, unknown>;
                  if (typeof ex.SourceCode === "string" && ex.SourceCode.trim().length > 0) {
                    idx += 1;
                    files.push({
                      path: safeSourcePath(
                        typeof ex.Filename === "string" ? ex.Filename : `Additional_${idx}.sol`,
                        `Additional_${idx}.sol`
                      ),
                      content: ex.SourceCode,
                    });
                  }
                }
              }
            }
          }
        }
      }
    } catch (err) {
      notes.push(
        `Blockscout V1 fallback API lookup failed: ${err instanceof Error ? err.message.slice(0, 140) : "Unavailable"}.`
      );
    }
  }

  const isProxy = Boolean(proxyType) || implementations.size > 0;
  if (slotImpl && !proxyType) {
    proxyType = "eip1967_implementation_slot";
  } else if (slotBeacon && !proxyType) {
    proxyType = "eip1967_beacon_slot";
  }

  if (!hasBytecode && !sourceVerified) {
    notes.push(
      "No contract bytecode was found at this address on QMS Testnet (it may be an EOA wallet, undeployed address, or RPC was unreachable)."
    );
  } else if (hasBytecode && !sourceVerified) {
    notes.push(
      `Verified Solidity source code is NOT available on QMS Explorer (${bytecodeLength.toLocaleString()} bytes of bytecode exist on-chain). Bytecode-only checks are NOT equivalent to source-code analysis, so PQ readiness score is marked Insufficient Data.`
    );
  }
  if (isProxy && implementations.size > 0) {
    notes.push(
      `Proxy pattern detected (${proxyType ?? "proxy"}). Implementation address(es): ${Array.from(implementations).join(", ")}. Scan the implementation address directly to inspect its logic.`
    );
  }

  return {
    address,
    hasBytecode,
    bytecodeLength,
    contractName,
    sourceVerified,
    compilerVersion,
    evmVersion,
    licenseType,
    sourceApiUsed,
    files,
    proxyInfo: {
      isProxy,
      proxyType,
      implementations: Array.from(implementations),
    },
    notes,
  };
}
