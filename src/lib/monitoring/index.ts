import { createPublicClient, defineChain, http, type Address, type Hex } from "viem";
import { createHash } from "node:crypto";
import {
  EIP1967_BEACON_SLOT,
  EIP1967_IMPLEMENTATION_SLOT,
  QMS_TESTNET,
  SCAN_LIMITS,
  assertAllowedExternalUrl,
} from "@/lib/config";
import { isValidContractAddress } from "@/lib/validation";
import type { StoredMonitor } from "@/lib/db";

const qmsChain = defineChain({
  id: QMS_TESTNET.chainId,
  name: QMS_TESTNET.name,
  nativeCurrency: { name: "QMS", symbol: "QMS", decimals: 18 },
  rpcUrls: { default: { http: [QMS_TESTNET.rpcUrl] } },
});

function slotToAddr(val: Hex | undefined): string | null {
  if (!val || val.length < 42) return null;
  const addr = `0x${val.slice(-40)}`.toLowerCase();
  if (addr === "0x0000000000000000000000000000000000000000") return null;
  return isValidContractAddress(addr) ? addr : null;
}

export async function runOnChainMonitorCheck(monitor: StoredMonitor): Promise<{
  status: "unchanged" | "changed" | "baseline_recorded" | "error";
  changes: string[];
  bytecodeHash: string | null;
  implementations: string[];
  sourceVerified: boolean | null;
  error: string | null;
}> {
  try {
    assertAllowedExternalUrl(QMS_TESTNET.rpcUrl);
    const client = createPublicClient({
      chain: qmsChain,
      transport: http(QMS_TESTNET.rpcUrl, { timeout: SCAN_LIMITS.externalFetchTimeoutMs, retryCount: 1 }),
    });
    const addr = monitor.contractAddress as Address;
    const [bytecode, rawImpl, rawBeacon] = await Promise.all([
      client.getCode({ address: addr }),
      client.getStorageAt({ address: addr, slot: EIP1967_IMPLEMENTATION_SLOT }).catch(() => undefined),
      client.getStorageAt({ address: addr, slot: EIP1967_BEACON_SLOT }).catch(() => undefined),
    ]);
    const bytecodeHash =
      bytecode && bytecode !== "0x"
        ? createHash("sha256").update(bytecode, "utf8").digest("hex")
        : null;

    const impls = new Set<string>();
    const sImpl = slotToAddr(rawImpl);
    const sBeacon = slotToAddr(rawBeacon);
    if (sImpl) impls.add(sImpl);
    if (sBeacon) impls.add(sBeacon);

    let sourceVerified: boolean | null = null;
    try {
      const expUrl = assertAllowedExternalUrl(
        `${QMS_TESTNET.explorerUrl}/api/v2/smart-contracts/${monitor.contractAddress}`
      );
      const res = await fetch(expUrl.toString(), { signal: AbortSignal.timeout(8000), cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { is_verified?: boolean; implementations?: unknown[] };
        sourceVerified = data.is_verified === true;
        if (Array.isArray(data.implementations)) {
          for (const imp of data.implementations) {
            const candidate =
              typeof imp === "string"
                ? imp
                : imp && typeof imp === "object" && typeof (imp as { address?: unknown }).address === "string"
                  ? (imp as { address: string }).address
                  : null;
            if (candidate && isValidContractAddress(candidate)) impls.add(candidate.toLowerCase());
          }
        }
      }
    } catch {
      // Explorer optional; keep RPC check data
    }

    const implementations = Array.from(impls).sort();
    const prevImpls = [...monitor.lastImplementations].sort();

    if (!monitor.lastCheckedAt) {
      return {
        status: "baseline_recorded",
        changes: ["Initial on-chain baseline snapshot recorded."],
        bytecodeHash,
        implementations,
        sourceVerified,
        error: null,
      };
    }

    const changes: string[] = [];
    if (monitor.lastBytecodeHash !== bytecodeHash) {
      changes.push(
        `Bytecode changed (${monitor.lastBytecodeHash?.slice(0, 10) ?? "none"} → ${bytecodeHash?.slice(0, 10) ?? "none"}).`
      );
    }
    if (JSON.stringify(prevImpls) !== JSON.stringify(implementations)) {
      changes.push(
        `Proxy implementation(s) changed (${prevImpls.join(", ") || "none"} → ${implementations.join(", ") || "none"}).`
      );
    }
    if (sourceVerified !== null && monitor.lastVerified !== null && monitor.lastVerified !== sourceVerified) {
      changes.push(`Verification status changed (${monitor.lastVerified} → ${sourceVerified}).`);
    }

    return {
      status: changes.length > 0 ? "changed" : "unchanged",
      changes,
      bytecodeHash,
      implementations,
      sourceVerified,
      error: null,
    };
  } catch (err) {
    return {
      status: "error",
      changes: [],
      bytecodeHash: null,
      implementations: [],
      sourceVerified: null,
      error: err instanceof Error ? err.message.slice(0, 200) : "Monitor check failed.",
    };
  }
}
