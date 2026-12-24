import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzeDependencies, detectManifestType } from "@/lib/dependencies";

describe("Module E — Cryptography Library Analyzer", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("detects supported manifest formats accurately", () => {
    expect(detectManifestType("package.json", "{}")).toBe("package.json");
    expect(detectManifestType("package-lock.json", "{}")).toBe("package-lock.json");
    expect(detectManifestType("yarn.lock", "")).toBe("yarn.lock");
    expect(detectManifestType("pnpm-lock.yaml", "")).toBe("pnpm-lock.yaml");
    expect(detectManifestType("foundry.toml", "")).toBe("foundry.toml");
    expect(detectManifestType("remappings.txt", "")).toBe("remappings.txt");
  });

  it("parses package.json, flags OZ v4 vs v5 compat, blocks __proto__, and skips OSV by default", async () => {
    const content = JSON.stringify({
      dependencies: {
        "@openzeppelin/contracts": "^4.9.3",
        ethers: "^6.13.0",
        elliptic: "^6.5.5",
        __proto__: "1.0.0",
      },
    });
    const res = await analyzeDependencies({ fileName: "package.json", content });
    expect(res.manifestType).toBe("package.json");
    expect(res.totalPackagesParsed).toBe(3);
    expect(res.osvLookupPerformed).toBe(false);
    expect(res.compatibilityConcernsCount).toBe(1);
    expect(res.confirmedVulnerabilitiesCount).toBe(0);
    expect(res.items.some((i) => i.name === "elliptic" && i.category === "crypto_dependency")).toBe(true);
  });

  it("parses yarn.lock, pnpm-lock.yaml, foundry.toml, and Solidity imports", async () => {
    const yarn = await analyzeDependencies({
      fileName: "yarn.lock",
      content: `viem@^2.21.0:\n  version "2.21.4"\n  resolved "https://registry.yarnpkg.com/viem"`,
    });
    expect(yarn.totalPackagesParsed).toBe(1);
    expect(yarn.cryptoPackagesCount).toBe(1);

    const pnpm = await analyzeDependencies({
      fileName: "pnpm-lock.yaml",
      content: `packages:\n  /@noble/curves@1.6.0:\n    resolution: {}`,
    });
    expect(pnpm.totalPackagesParsed).toBe(1);
    expect(pnpm.cryptoPackagesCount).toBe(1);

    const foundry = await analyzeDependencies({
      fileName: "foundry.toml",
      content: `[profile.default]\nsolc_version = "0.7.6"\nevm_version = "istanbul"`,
    });
    expect(foundry.compatibilityConcernsCount).toBe(1);
    expect(foundry.items.some((i) => i.name === "evm_version")).toBe(true);

    const imports = await analyzeDependencies({
      fileName: "Token.sol",
      content: `import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";`,
    });
    expect(imports.totalPackagesParsed).toBe(1);
  });

  it("records real OSV advisories when enabled and gracefully handles offline failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            results: [{ vulns: [{ id: "GHSA-test-1234", summary: "Example mocked advisory" }] }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )
    );
    const live = await analyzeDependencies({
      fileName: "package.json",
      content: `{"dependencies":{"elliptic":"6.5.5"}}`,
      enableOsvLookup: true,
    });
    expect(live.osvLookupPerformed).toBe(true);
    expect(live.confirmedVulnerabilitiesCount).toBe(1);
    expect(live.items[0].advisoryId).toBe("GHSA-test-1234");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("Offline");
      })
    );
    const offline = await analyzeDependencies({
      fileName: "package.json",
      content: `{"dependencies":{"elliptic":"6.5.5"}}`,
      enableOsvLookup: true,
    });
    expect(offline.osvLookupPerformed).toBe(false);
    expect(offline.confirmedVulnerabilitiesCount).toBe(0);
    expect(offline.osvLookupNote).toContain("zero CVEs fabricated");
  });
});
