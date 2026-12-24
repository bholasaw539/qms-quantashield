export interface KnowledgeArticle {
  id: string;
  title: string;
  category: "PQC Standards" | "QMS Architecture" | "Smart Contract Security" | "Migration";
  statusTag: "Live Verified" | "Standard Finalized" | "Mixed: Live + Roadmap" | "Guidance";
  summary: string;
  lastVerified: string;
  sections: {
    heading: string;
    body: string[];
  }[];
  references: { label: string; url: string }[];
}

export const KNOWLEDGE_ARTICLES: KnowledgeArticle[] = [
  {
    id: "qms-finality-vs-evm",
    title: "QMS Hybrid Finality Signatures vs EVM Transaction Signatures",
    category: "QMS Architecture",
    statusTag: "Mixed: Live + Roadmap",
    summary:
      "The single most important distinction for QMS developers: block finality already uses hybrid ML-DSA-44 + Ed25519, while ordinary user EVM transactions still use traditional ECDSA.",
    lastVerified: "2026-12-24",
    sections: [
      {
        heading: "What IS live on QMS Testnet (v1) today",
        body: [
          "QMS separates consensus/finality from EVM execution. Block production uses Proof-of-Useful-Work (Casimir), and explicit block **finality** is signed with a hybrid signature combining **ML-DSA-44 (NIST FIPS 204)** and **Ed25519**.",
          "Both signature components must verify for a block to be finalized, so finality remains secure as long as either scheme holds. Currently, finality is operated by a known, permissioned finalizer set without staking.",
        ],
      },
      {
        heading: "What ordinary EVM user transactions use today",
        body: [
          "Per official QMS EVM Compatibility documentation: **\"Accounts use standard Ethereum signatures. The post-quantum account options described in Why QMS are not part of the current release; there is no way to upgrade an account to post-quantum signatures on QMS Testnet.\"**",
          "Therefore, never claim that every transaction on QMS is already quantum-safe.",
        ],
      },
      {
        heading: "What is announced roadmap (not yet deployed)",
        body: [
          "Open stake-based permissionless finalizers, the QMS v2 useful-work marketplace for client-submitted QUBO problems, post-quantum smart-account upgrades, and freezing/ZK-proof recovery of non-upgraded accounts are documented **roadmap targets**, not live Testnet features.",
        ],
      },
    ],
    references: [
      { label: "QMS How It Works at a Glance", url: "https://docs.qms.finance/overview/how-qms-works-at-a-glance/" },
      { label: "QMS EVM Compatibility", url: "https://docs.qms.finance/for-developers/evm-compatibility/" },
      { label: "QMS Releases", url: "https://docs.qms.finance/overview/releases/" },
    ],
  },
  {
    id: "pqc-fundamentals",
    title: "Post-Quantum Cryptography Fundamentals for Web3 Developers",
    category: "PQC Standards",
    statusTag: "Guidance",
    summary:
      "Why quantum computers threaten ECDSA and Ed25519 (Shor's algorithm), why hashes like SHA-256/keccak256 are much stronger, and how NIST standardized replacements.",
    lastVerified: "2026-12-24",
    sections: [
      {
        heading: "Shor's algorithm vs Grover's algorithm",
        body: [
          "Public-key cryptography relying on elliptic curves (`secp256k1`, `Ed25519`) or integer factoring (`RSA`) is broken in polynomial time by a sufficiently powerful quantum computer running **Shor's algorithm**.",
          "By contrast, symmetric ciphers and hash functions (`keccak256`, `SHA-256`) face only a quadratic speedup from **Grover's algorithm**, which is mitigated by keeping output sizes sufficiently large (e.g., 256-bit hashes).",
        ],
      },
      {
        heading: "Present-day bugs vs future quantum risk",
        body: [
          "Using `ECDSA` today is **not** an immediate present-day exploit on QMS Testnet or Ethereum. Developers should fix **current** defects first (unchecked `ecrecover`, missing replay protection, `tx.origin`, `block.prevrandao` on QMS) while designing upgradeable/agile interfaces for the future transition.",
        ],
      },
    ],
    references: [
      { label: "NIST Post-Quantum Cryptography Project", url: "https://csrc.nist.gov/projects/post-quantum-cryptography" },
      { label: "QMS Docs Overview", url: "https://docs.qms.finance/" },
    ],
  },
  {
    id: "ecdsa-vs-mldsa",
    title: "ECDSA (secp256k1) vs ML-DSA (FIPS 204)",
    category: "PQC Standards",
    statusTag: "Standard Finalized",
    summary:
      "Compare classical Ethereum signatures against NIST's primary lattice-based post-quantum signature standard finalized on August 13, 2024.",
    lastVerified: "2026-12-24",
    sections: [
      {
        heading: "Why ML-DSA is NOT a simple drop-in replacement",
        body: [
          "A classical `secp256k1` signature is only **65 bytes** (`r`, `s`, `v`). **ML-DSA-44** (FIPS 204, security category 2) uses approximately **2,420-byte signatures** and **1,312-byte public keys**.",
          "Smart contracts with hardcoded `signature.length == 65` checks or rigid `(uint8 v, bytes32 r, bytes32 s)` ABIs will reject ML-DSA signatures and require breaking interface updates.",
        ],
      },
      {
        heading: "Key developer takeaways",
        body: [
          "Favor opaque `bytes calldata signature` parameters, EIP-1271 `isValidSignature(bytes32, bytes)` support, and pluggable verifier interfaces when building long-lived protocols.",
          "Note: QMS Testnet does **not** currently document native EVM precompiles for on-chain ML-DSA verification.",
        ],
      },
    ],
    references: [
      { label: "NIST FIPS 204 (ML-DSA Final, Aug 13 2024)", url: "https://csrc.nist.gov/pubs/fips/204/final" },
      { label: "EIP-1271 Specification", url: "https://eips.ethereum.org/EIPS/eip-1271" },
    ],
  },
  {
    id: "ed25519-vs-mldsa44-hybrid",
    title: "Ed25519 vs ML-DSA-44 & Hybrid Signature Architecture",
    category: "QMS Architecture",
    statusTag: "Live Verified",
    summary:
      "How pairing a battle-tested classical signature (Ed25519) with a lattice-based PQ signature (ML-DSA-44) provides defense-in-depth.",
    lastVerified: "2026-12-24",
    sections: [
      {
        heading: "Defense-in-depth via AND verification",
        body: [
          "In a **hybrid signature scheme**, a message is valid **only if both signatures verify**. If a quantum adversary breaks `Ed25519`, `ML-DSA-44` still protects the block. Conversely, if an unforeseen classical weakness were discovered in the newer lattice algorithm, `Ed25519` still protects it.",
        ],
      },
      {
        heading: "Why QMS runs hybrid finality asynchronously",
        body: [
          "Because PQ signatures are larger and slower to verify than classical curves, QMS runs finality asynchronously alongside block production—so PQ overhead affects finalization latency rather than raw block-time cadence.",
        ],
      },
    ],
    references: [
      { label: "QMS How It Works (Finality Layer)", url: "https://docs.qms.finance/overview/how-qms-works-at-a-glance/" },
      { label: "NIST FIPS 204 (ML-DSA)", url: "https://csrc.nist.gov/pubs/fips/204/final" },
    ],
  },
  {
    id: "ml-kem-fips-203",
    title: "ML-KEM (FIPS 203): Key Encapsulation, Not Signatures",
    category: "PQC Standards",
    statusTag: "Standard Finalized",
    summary:
      "Understand where ML-KEM (derived from CRYSTALS-Kyber) fits in Web3 security — and why it cannot sign blockchain transactions.",
    lastVerified: "2026-12-24",
    sections: [
      {
        heading: "What ML-KEM does",
        body: [
          "ML-KEM is a **Key-Encapsulation Mechanism (KEM)** finalized by NIST on August 13, 2024. It lets two parties securely establish a shared symmetric secret over an untrusted network (for TLS, RPC encryption, encrypted messaging, or confidential node transport).",
        ],
      },
      {
        heading: "Common mistake to avoid",
        body: [
          "Do **not** confuse ML-KEM with ML-DSA. ML-KEM cannot authenticate transactions, sign EIP-712 permits, or replace `ecrecover` inside smart contracts.",
        ],
      },
    ],
    references: [
      { label: "NIST FIPS 203 (ML-KEM Final, Aug 13 2024)", url: "https://csrc.nist.gov/pubs/fips/203/final" },
    ],
  },
  {
    id: "slh-dsa-fips-205",
    title: "SLH-DSA (FIPS 205): Stateless Hash-Based Fallback Signatures",
    category: "PQC Standards",
    statusTag: "Standard Finalized",
    summary:
      "Derived from SPHINCS+, SLH-DSA relies purely on cryptographic hash assumptions—ideal for low-frequency, high-assurance anchors.",
    lastVerified: "2026-12-24",
    sections: [
      {
        heading: "Why teams care about SLH-DSA",
        body: [
          "Unlike lattice-based ML-DSA, SLH-DSA's security relies strictly on well-studied hash functions (`SHA-2` / `SHAKE`) and is **stateless** (no fragile one-time key index tracking).",
        ],
      },
      {
        heading: "Trade-offs on EVM blockchains",
        body: [
          "SLH-DSA signatures are substantially larger (~7.8 KB to ~49 KB depending on parameter set) and slower to generate than ML-DSA. It is typically reserved for rare operations like root keys, recovery anchors, or firmware signing.",
        ],
      },
    ],
    references: [
      { label: "NIST FIPS 205 (SLH-DSA Final, Aug 13 2024)", url: "https://csrc.nist.gov/pubs/fips/205/final" },
    ],
  },
  {
    id: "qms-evm-differences",
    title: "QMS Testnet EVM Differences Developers Must Know",
    category: "QMS Architecture",
    statusTag: "Live Verified",
    summary:
      "Verified differences on QMS Testnet (Chain ID 19480) including PREVRANDAO returning 0, rejected blob transactions, and finality block tags.",
    lastVerified: "2026-12-24",
    sections: [
      {
        heading: "Verified network parameters (live-probed 2026-12-24)",
        body: [
          "Chain ID: `19480` (`0x4c18`). HTTPS RPC: `https://rpc.testnet.qms.finance` (serves `eth`, `net`, `web3` only — no `debug` or `trace`). Explorer: `https://testnet.qmsscan.io` (modified Blockscout). Native gas token: `QMS`. Hard fork: **Osaka** from genesis (`prague`, `osaka`, and `cancun` bytecode supported).",
        ],
      },
      {
        heading: "Critical contract pitfalls on QMS Testnet",
        body: [
          "**`block.prevrandao` / `block.difficulty` returns `0`:** Never use it as randomness (`QS-QMS-001`).",
          "**Type-3 (EIP-4844 blob) transactions are rejected** (`-32003 transaction type not supported`); `BLOBBASEFEE` returns `1 wei` and `BLOBHASH` returns `0` (`QS-QMS-002`).",
          "**`safe` and `finalized` RPC tags** both return the last finalized block. **`eth_gasPrice`** returns priority fee + `2×` base fee.",
        ],
      },
    ],
    references: [
      { label: "QMS Network & RPC", url: "https://docs.qms.finance/for-developers/network-and-rpc/" },
      { label: "QMS EVM Compatibility", url: "https://docs.qms.finance/for-developers/evm-compatibility/" },
    ],
  },
  {
    id: "smart-contract-migration-guide",
    title: "Practical Smart Contract Migration Readiness Checklist",
    category: "Migration",
    statusTag: "Guidance",
    summary:
      "How Web3 teams can prepare Solidity codebases for future cryptographic transitions without breaking production today.",
    lastVerified: "2026-12-24",
    sections: [
      {
        heading: "4 steps you can take right now",
        body: [
          "1. **Fix classical security issues first:** eliminate unchecked `ecrecover`, missing nonces, missing EIP-712 `chainId`/`verifyingContract`, and `tx.origin`.",
          "2. **Accept dynamic `bytes` signatures** and support `EIP-1271` so smart-account signatures work cleanly.",
          "3. **Keep signer/verifier addresses rotatable** via `Ownable2Step` or `AccessControl` multisig + timelock governance.",
          "4. **Inventory every dependency** using QuantaShield's Smart Contract Scanner and Crypto Library Analyzer.",
        ],
      },
    ],
    references: [
      { label: "OpenZeppelin Contracts Docs", url: "https://docs.openzeppelin.com/contracts/5.x/" },
      { label: "Solidity Documentation", url: "https://docs.soliditylang.org/" },
    ],
  },
];
