export type ManifestType =
  | "package.json"
  | "package-lock.json"
  | "yarn.lock"
  | "pnpm-lock.yaml"
  | "foundry.toml"
  | "remappings.txt"
  | "solidity-imports";

export type DepFindingCategory =
  | "confirmed_vulnerability"
  | "outdated_or_compat"
  | "crypto_dependency"
  | "heuristic_warning";

export interface DependencyFinding {
  name: string;
  version: string;
  ecosystem: "npm" | "foundry" | "solidity";
  category: DepFindingCategory;
  severity: "critical" | "high" | "medium" | "low" | "info";
  isCryptoRelated: boolean;
  summary: string;
  compatibilityNote: string | null;
  advisoryId: string | null;
  referenceUrl: string | null;
}

export interface DependencyAnalysisResult {
  manifestType: ManifestType;
  totalPackagesParsed: number;
  cryptoPackagesCount: number;
  confirmedVulnerabilitiesCount: number;
  compatibilityConcernsCount: number;
  osvLookupPerformed: boolean;
  osvLookupNote: string;
  items: DependencyFinding[];
  limitations: string[];
}

const CRYPTO_PACKAGE_RULES: {
  match: RegExp;
  note: string;
  pqRelevance: string;
}[] = [
  {
    match: /^@?openzeppelin\/(contracts|contracts-upgradeable)$/i,
    note: "Core audited smart contract library (MIT license).",
    pqRelevance: "Check v4 vs v5 API changes (ECDSA error signatures, EIP-712, ERC-7201 storage, Ownable2Step).",
  },
  {
    match: /^(ethers|@ethersproject\/.+)$/i,
    note: "Ethereum JS/TS SDK using secp256k1 wallets and EIP-712 signing.",
    pqRelevance: "Classical ECDSA transaction signing today; track upstream PQ smart-account support.",
  },
  {
    match: /^viem$/i,
    note: "Modern TypeScript EVM client using secp256k1 account primitives.",
    pqRelevance: "Supports EIP-7702 and modular custom accounts, useful for future PQ smart-account integration.",
  },
  {
    match: /^(web3|@wagmi\/.+|wagmi)$/i,
    note: "Web3 frontend/wallet stack relying on standard EVM wallet signers.",
    pqRelevance: "Dependent on wallet/RPC adoption of future post-quantum signing standards.",
  },
  {
    match: /^(@noble\/(curves|hashes|secp256k1|ed25519|post-quantum)|elliptic|secp256k1|tweetnacl|crypto-js|node-forge|jose|jsonwebtoken)$/i,
    note: "Cryptographic primitive library.",
    pqRelevance: "Classical ECC (secp256k1/Ed25519) libraries need migration plans; `@noble/post-quantum` explores NIST PQC.",
  },
  {
    match: /^(solady|solmate|forge-std|prb-math)$/i,
    note: "Solidity utility/Foundry library (may include custom ECDSA / SignatureChecker helpers).",
    pqRelevance: "Audit any custom SignatureChecker/ECDSA helpers for hardcoded 65-byte length assumptions.",
  },
];

function stripUnsafeKeys<T extends Record<string, unknown>>(obj: T): T {
  const safe: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    safe[k] = v;
  }
  return safe as T;
}

function cleanVersion(raw: string): string {
  return raw.trim().replace(/^[\^~>=<v\s]+/, "").split(" ")[0] || raw.trim();
}

function majorVersion(ver: string): number | null {
  const m = cleanVersion(ver).match(/^(\d+)/);
  return m ? Number(m[1]) : null;
}

export function detectManifestType(fileName: string, content: string): ManifestType {
  const lower = fileName.toLowerCase();
  if (lower.endsWith("package-lock.json")) return "package-lock.json";
  if (lower.endsWith("package.json")) return "package.json";
  if (lower.endsWith("yarn.lock")) return "yarn.lock";
  if (lower.endsWith("pnpm-lock.yaml") || lower.endsWith("pnpm-lock.yml")) return "pnpm-lock.yaml";
  if (lower.endsWith("foundry.toml")) return "foundry.toml";
  if (lower.endsWith("remappings.txt")) return "remappings.txt";
  if (lower.endsWith(".sol") || /^\s*import\s+/m.test(content)) return "solidity-imports";
  // Fallback heuristics
  if (content.trim().startsWith("{")) {
    return content.includes('"packages"') || content.includes('"lockfileVersion"')
      ? "package-lock.json"
      : "package.json";
  }
  return "solidity-imports";
}

interface ParsedPkg {
  name: string;
  version: string;
  ecosystem: "npm" | "foundry" | "solidity";
}

function parsePackages(manifestType: ManifestType, content: string): { pkgs: ParsedPkg[]; warnings: string[] } {
  const warnings: string[] = [];
  const seen = new Map<string, ParsedPkg>();

  const addPkg = (name: string, version: string, ecosystem: ParsedPkg["ecosystem"]) => {
    const cleanName = name.trim();
    if (!cleanName || cleanName.length > 120) return;
    if (cleanName === "__proto__" || cleanName === "constructor" || cleanName === "prototype") return;
    const key = `${ecosystem}:${cleanName}@${version}`;
    if (!seen.has(key)) {
      seen.set(key, { name: cleanName, version: version.trim() || "unspecified", ecosystem });
    }
  };

  if (manifestType === "package.json") {
    try {
      const parsed = stripUnsafeKeys(JSON.parse(content) as Record<string, unknown>);
      for (const section of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
        const block = parsed[section];
        if (block && typeof block === "object" && !Array.isArray(block)) {
          const safeBlock = stripUnsafeKeys(block as Record<string, unknown>);
          for (const [pkg, ver] of Object.entries(safeBlock)) {
            if (typeof ver === "string") addPkg(pkg, ver, "npm");
          }
        }
      }
    } catch {
      warnings.push("Failed to parse package.json — check that the JSON syntax is valid.");
    }
  } else if (manifestType === "package-lock.json") {
    try {
      const parsed = stripUnsafeKeys(JSON.parse(content) as Record<string, unknown>);
      if (parsed.packages && typeof parsed.packages === "object" && !Array.isArray(parsed.packages)) {
        const safePackages = stripUnsafeKeys(parsed.packages as Record<string, unknown>);
        for (const [pkgPath, meta] of Object.entries(safePackages)) {
          if (!pkgPath || !pkgPath.includes("node_modules/")) continue;
          if (meta && typeof meta === "object" && !Array.isArray(meta)) {
            const name = pkgPath.split("node_modules/").pop() ?? "";
            const ver = (meta as Record<string, unknown>).version;
            if (name && typeof ver === "string") addPkg(name, ver, "npm");
          }
        }
      } else if (parsed.dependencies && typeof parsed.dependencies === "object") {
        const safeDeps = stripUnsafeKeys(parsed.dependencies as Record<string, unknown>);
        for (const [name, meta] of Object.entries(safeDeps)) {
          if (meta && typeof meta === "object" && typeof (meta as Record<string, unknown>).version === "string") {
            addPkg(name, String((meta as Record<string, unknown>).version), "npm");
          }
        }
      }
    } catch {
      warnings.push("Failed to parse package-lock.json — invalid JSON.");
    }
  } else if (manifestType === "yarn.lock") {
    const lines = content.split(/\r?\n/);
    let currentName: string | null = null;
    for (const line of lines) {
      if (line && !line.startsWith(" ") && !line.startsWith("#") && line.endsWith(":")) {
        const header = line.slice(0, -1).replaceAll('"', "").split(",")[0].trim();
        const atIdx = header.lastIndexOf("@");
        currentName = atIdx > 0 ? header.slice(0, atIdx) : null;
      } else if (currentName && /^\s+version\s+["']?([^"'\s]+)/.test(line)) {
        const m = line.match(/^\s+version\s+["']?([^"'\s]+)/);
        if (m) addPkg(currentName, m[1], "npm");
        currentName = null;
      }
    }
    if (seen.size === 0) warnings.push("No package entries matched yarn.lock format.");
  } else if (manifestType === "pnpm-lock.yaml") {
    const lines = content.split(/\r?\n/);
    for (const line of lines) {
      const m1 = line.match(/^\s+['"]?\/?(@?[^@\s'"]+)@(\d+\.\d+\.\d+[^:\s'"]*)['"]?:/);
      if (m1) addPkg(m1[1], m1[2], "npm");
    }
    if (seen.size === 0) warnings.push("No package entries matched pnpm-lock.yaml format.");
  } else if (manifestType === "foundry.toml") {
    const solcMatch = content.match(/solc(_version)?\s*=\s*["']([^"']+)["']/i);
    if (solcMatch) addPkg("solc", solcMatch[2], "foundry");
    const evmMatch = content.match(/evm_version\s*=\s*["']([^"']+)["']/i);
    if (evmMatch) addPkg("evm_version", evmMatch[1], "foundry");
    for (const m of content.matchAll(/["']([^"'=]+)=lib\/([^"'/]+)/g)) {
      addPkg(m[1].replace(/\/$/, ""), `lib/${m[2]}`, "foundry");
    }
  } else if (manifestType === "remappings.txt") {
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const [prefix, target] = trimmed.split("=");
      if (prefix && target) addPkg(prefix.replace(/\/$/, ""), target.trim(), "foundry");
    }
  } else {
    // solidity-imports
    for (const m of content.matchAll(/^\s*import\s+(?:[^"']+\s+from\s+)?["']([^"']+)["']/gm)) {
      addPkg(m[1], "import", "solidity");
    }
  }

  return { pkgs: Array.from(seen.values()).slice(0, 500), warnings };
}

interface OsvQueryResult {
  vulns?: { id: string; summary?: string; aliases?: string[]; references?: { url?: string }[] }[];
}

async function queryOsvBatch(
  npmPkgs: ParsedPkg[]
): Promise<{ findings: Map<string, OsvQueryResult["vulns"]>; note: string; performed: boolean }> {
  const candidates = npmPkgs
    .map((p) => ({ name: p.name, version: cleanVersion(p.version) }))
    .filter((p) => /^\d+\.\d+\.\d+/.test(p.version))
    .slice(0, 100);

  if (candidates.length === 0) {
    return {
      findings: new Map(),
      performed: false,
      note: "OSV.dev query skipped (no pinned semver npm versions found to query).",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch("https://api.osv.dev/v1/querybatch", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        queries: candidates.map((c) => ({
          package: { name: c.name, ecosystem: "npm" },
          version: c.version,
        })),
      }),
    });
    if (!res.ok) throw new Error(`OSV.dev returned HTTP ${res.status}`);
    const data = (await res.json()) as { results?: OsvQueryResult[] };
    const map = new Map<string, OsvQueryResult["vulns"]>();
    (data.results ?? []).forEach((r, idx) => {
      if (r.vulns && r.vulns.length > 0) {
        const key = `${candidates[idx].name}@${candidates[idx].version}`;
        map.set(key, r.vulns);
      }
    });
    return {
      findings: map,
      performed: true,
      note: `Queried OSV.dev live for ${candidates.length} pinned npm package(s) (only package names & versions transmitted — never source code).`,
    };
  } catch (err) {
    return {
      findings: new Map(),
      performed: false,
      note: `OSV.dev live lookup unavailable (${err instanceof Error ? err.message.slice(0, 120) : "network error"}). Showing deterministic offline analysis only — zero CVEs fabricated.`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function analyzeDependencies(options: {
  fileName: string;
  content: string;
  enableOsvLookup?: boolean;
}): Promise<DependencyAnalysisResult> {
  const manifestType = detectManifestType(options.fileName, options.content);
  const { pkgs, warnings } = parsePackages(manifestType, options.content);
  const items: DependencyFinding[] = [];
  const limitations = [...warnings];

  const osvResp = options.enableOsvLookup
    ? await queryOsvBatch(pkgs.filter((p) => p.ecosystem === "npm"))
    : {
        findings: new Map<string, OsvQueryResult["vulns"]>(),
        performed: false,
        note: "Live OSV.dev vulnerability lookup is OFF by default for privacy. Enable it when you want to check pinned npm versions against public advisories.",
      };

  for (const pkg of pkgs) {
    const cleanVer = cleanVersion(pkg.version);
    const cryptoMatch = CRYPTO_PACKAGE_RULES.find((r) => r.match.test(pkg.name));

    // Confirmed OSV advisory match (real IDs only!)
    const osvKey = `${pkg.name}@${cleanVer}`;
    const vulns = osvResp.findings.get(osvKey);
    if (vulns && vulns.length > 0) {
      for (const v of vulns.slice(0, 3)) {
        items.push({
          name: pkg.name,
          version: pkg.version,
          ecosystem: pkg.ecosystem,
          category: "confirmed_vulnerability",
          severity: "high",
          isCryptoRelated: Boolean(cryptoMatch),
          summary: v.summary || `Public OSV advisory ${v.id} affects ${pkg.name}@${cleanVer}.`,
          compatibilityNote: cryptoMatch?.pqRelevance ?? null,
          advisoryId: v.aliases?.[0] ?? v.id,
          referenceUrl: `https://osv.dev/vulnerability/${encodeURIComponent(v.id)}`,
        });
      }
    }

    // Specific version/compatibility heuristics (never falsely labeled CVEs!)
    if (/^@?openzeppelin\/contracts/i.test(pkg.name)) {
      const maj = majorVersion(pkg.version);
      if (maj !== null && maj < 5) {
        items.push({
          name: pkg.name,
          version: pkg.version,
          ecosystem: pkg.ecosystem,
          category: "outdated_or_compat",
          severity: "low",
          isCryptoRelated: true,
          summary: `OpenZeppelin v${maj} detected (v5.x is current).`,
          compatibilityNote:
            "Upgrading v4 → v5 updates ECDSA custom errors, Ownable initialOwner constructor, and EIP-712/ERC-7201 patterns.",
          advisoryId: null,
          referenceUrl: "https://docs.openzeppelin.com/contracts/5.x/upgrades",
        });
      }
    }

    if (pkg.name === "solc" && pkg.ecosystem === "foundry") {
      const minorMatch = cleanVer.match(/^0\.(\d+)\./);
      if (minorMatch && Number(minorMatch[1]) < 8) {
        items.push({
          name: pkg.name,
          version: pkg.version,
          ecosystem: pkg.ecosystem,
          category: "outdated_or_compat",
          severity: "medium",
          isCryptoRelated: false,
          summary: `Legacy Solidity compiler (${pkg.version}) configured in Foundry.`,
          compatibilityNote: "Modern QMS Testnet targets prague/osaka/cancun with Solidity 0.8.20+.",
          advisoryId: null,
          referenceUrl: "https://docs.qms.finance/for-developers/evm-compatibility/",
        });
      }
    }

    if (pkg.name === "evm_version" && pkg.ecosystem === "foundry" && !/^(prague|osaka|cancun|shanghai)$/i.test(cleanVer)) {
      items.push({
        name: pkg.name,
        version: pkg.version,
        ecosystem: pkg.ecosystem,
        category: "heuristic_warning",
        severity: "low",
        isCryptoRelated: false,
        summary: `EVM target "${pkg.version}" is older than QMS Testnet's Osaka hard fork.`,
        compatibilityNote: "QMS docs recommend compiling for `prague` or `osaka` (`cancun` also works).",
        advisoryId: null,
        referenceUrl: "https://docs.qms.finance/for-developers/evm-compatibility/",
      });
    }

    if (/^(elliptic|crypto-js|tweetnacl)$/i.test(pkg.name)) {
      items.push({
        name: pkg.name,
        version: pkg.version,
        ecosystem: pkg.ecosystem,
        category: "crypto_dependency",
        severity: "medium",
        isCryptoRelated: true,
        summary: `${pkg.name}: ${cryptoMatch?.note ?? "Classical cryptographic library."}`,
        compatibilityNote: "Evaluate modern maintained alternatives (e.g. @noble/*) and track PQ migration roadmap.",
        advisoryId: null,
        referenceUrl: "https://csrc.nist.gov/projects/post-quantum-cryptography",
      });
    } else if (cryptoMatch) {
      items.push({
        name: pkg.name,
        version: pkg.version,
        ecosystem: pkg.ecosystem,
        category: "crypto_dependency",
        severity: "info",
        isCryptoRelated: true,
        summary: cryptoMatch.note,
        compatibilityNote: cryptoMatch.pqRelevance,
        advisoryId: null,
        referenceUrl: pkg.name.includes("openzeppelin")
          ? "https://docs.openzeppelin.com/contracts/5.x/"
          : "https://csrc.nist.gov/projects/post-quantum-cryptography",
      });
    }
  }

  // Flag Slither AGPL awareness if someone lists it
  if (pkgs.some((p) => /slither/i.test(p.name))) {
    items.push({
      name: "slither",
      version: "detected",
      ecosystem: "npm",
      category: "heuristic_warning",
      severity: "low",
      isCryptoRelated: false,
      summary: "Reference to Slither detected — review AGPL-3.0 licensing obligations before SaaS redistribution.",
      compatibilityNote: "AGPL-3.0 requires source disclosure for modified network services.",
      advisoryId: null,
      referenceUrl: "https://github.com/crytic/slither",
    });
  }

  const order = { critical: 0, high: 1, medium: 2, low: 3, info: 4 } as const;
  items.sort((a, b) => order[a.severity] - order[b.severity] || a.name.localeCompare(b.name));

  limitations.push(
    "This analyzer parses dependency text statically and never runs `npm install` or executes scripts."
  );

  return {
    manifestType,
    totalPackagesParsed: pkgs.length,
    cryptoPackagesCount: items.filter((i) => i.category === "crypto_dependency").length,
    confirmedVulnerabilitiesCount: items.filter((i) => i.category === "confirmed_vulnerability").length,
    compatibilityConcernsCount: items.filter((i) => i.category === "outdated_or_compat").length,
    osvLookupPerformed: osvResp.performed,
    osvLookupNote: osvResp.note,
    items,
    limitations,
  };
}
