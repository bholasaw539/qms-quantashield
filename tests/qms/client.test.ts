import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assertAllowedExternalUrl } from "@/lib/config";

describe("QMS Integration Security & Failure Handling", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("enforces SSRF allowlist on external URLs", () => {
    expect(() => assertAllowedExternalUrl("https://rpc.testnet.qms.finance")).not.toThrow();
    expect(() => assertAllowedExternalUrl("https://testnet.qmsscan.io/api/v2/stats")).not.toThrow();
    expect(() => assertAllowedExternalUrl("http://rpc.testnet.qms.finance")).toThrow();
    expect(() => assertAllowedExternalUrl("https://169.254.169.254/latest/meta-data")).toThrow();
    expect(() => assertAllowedExternalUrl("https://evil.example.com")).toThrow();
  });

  it("handles unverified contract responses honestly without inventing source", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes("rpc.testnet.qms.finance")) {
          return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x6080604052" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (url.includes("/api/v2/smart-contracts/")) {
          return new Response(
            JSON.stringify({ is_verified: false, name: null, source_code: null, implementations: [] }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(JSON.stringify({ status: "1", result: [{ SourceCode: "" }] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      })
    );

    const { fetchQmsContract } = await import("@/lib/qms/client");
    const res = await fetchQmsContract("0x1111111111111111111111111111111111111111");
    expect(res.sourceVerified).toBe(false);
    expect(res.hasBytecode).toBe(true);
    expect(res.files).toHaveLength(0);
    expect(res.notes.some((n) => n.includes("NOT equivalent to source-code analysis"))).toBe(true);
  });

  it("handles RPC failure gracefully during status check", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("Network down");
      })
    );

    const { getQmsNetworkStatus } = await import("@/lib/qms/client");
    const status = await getQmsNetworkStatus();
    expect(status.rpc.ok).toBe(false);
    expect(status.explorer.ok).toBe(false);
    expect(status.rpc.error).toBeTruthy();
  });
});
