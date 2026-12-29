"use client";

import React, { useEffect, useState } from "react";
import { Calculator } from "lucide-react";

interface SchemeSpec {
  id: string;
  name: string;
  standard: string;
  sigBytes: number;
  pubKeyBytes: number;
  notes: string;
}

/**
 * Exact byte sizes from NIST FIPS 204 (ML-DSA, finalized Aug 2024),
 * NIST FIPS 205 (SLH-DSA, finalized Aug 2024), and standard secp256k1 / Ed25519.
 */
const SCHEMES: SchemeSpec[] = [
  { id: "ecdsa", name: "ECDSA (secp256k1)", standard: "Ethereum / QMS EOA today", sigBytes: 65, pubKeyBytes: 64, notes: "Classical curve; broken by Shor's algorithm." },
  { id: "ed25519", name: "Ed25519", standard: "RFC 8032 (QMS finality pair)", sigBytes: 64, pubKeyBytes: 32, notes: "Classical curve; paired with ML-DSA-44 in QMS finality." },
  { id: "mldsa44", name: "ML-DSA-44", standard: "NIST FIPS 204 (Cat. 2)", sigBytes: 2420, pubKeyBytes: 1312, notes: "Used in QMS hybrid finality layer." },
  { id: "mldsa65", name: "ML-DSA-65", standard: "NIST FIPS 204 (Cat. 3)", sigBytes: 3309, pubKeyBytes: 1952, notes: "Higher lattice security margin." },
  { id: "mldsa87", name: "ML-DSA-87", standard: "NIST FIPS 204 (Cat. 5)", sigBytes: 4627, pubKeyBytes: 2592, notes: "Highest ML-DSA security level." },
  { id: "slh128s", name: "SLH-DSA-SHA2-128s", standard: "NIST FIPS 205 (small)", sigBytes: 7856, pubKeyBytes: 32, notes: "Hash-based fallback; compact key, large sig." },
  { id: "slh128f", name: "SLH-DSA-SHA2-128f", standard: "NIST FIPS 205 (fast)", sigBytes: 17088, pubKeyBytes: 32, notes: "Faster signing, very large calldata footprint." },
];

export function SignatureGasCalculator() {
  const [includePubKey, setIncludePubKey] = useState(true);
  const [zeroBytePct, setZeroBytePct] = useState(5);
  const [gasPriceGwei, setGasPriceGwei] = useState(0.1);
  const [liveGasLoaded, setLiveGasLoaded] = useState(false);

  useEffect(() => {
    fetch("/api/qms/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const gp = Number(d?.rpc?.gasPriceGwei);
        if (Number.isFinite(gp) && gp > 0) {
          setGasPriceGwei(gp);
          setLiveGasLoaded(true);
        }
      })
      .catch(() => {});
  }, []);

  const calcCalldataGas = (bytes: number) => {
    const zeroBytes = Math.round((bytes * zeroBytePct) / 100);
    const nonZeroBytes = Math.max(0, bytes - zeroBytes);
    // Standard EVM intrinsic calldata cost: 4 gas per zero byte, 16 gas per non-zero byte.
    return nonZeroBytes * 16 + zeroBytes * 4;
  };

  const baseEcdsaGas = calcCalldataGas(65 + (includePubKey ? 64 : 0));

  return (
    <section className="qs-card p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Calculator className="w-4 h-4" style={{ color: "var(--qs-accent-text)" }} />
            PQ Signature Size & EVM Calldata Gas Estimator
          </h2>
          <p className="text-xs mt-0.5" style={{ color: "var(--qs-text-secondary)" }}>
            Real NIST FIPS 204/205 byte sizes × standard EVM calldata gas (<code>16</code> gas/non-zero byte, <code>4</code> gas/zero byte). Calldata only — excludes signature verification compute gas.
          </p>
        </div>
        {liveGasLoaded && (
          <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
            Live QMS gasPrice: {gasPriceGwei.toFixed(3)} Gwei
          </span>
        )}
      </div>

      {/* Controls */}
      <div className="grid sm:grid-cols-3 gap-4 text-xs qs-card-elevated p-3.5">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={includePubKey}
            onChange={(e) => setIncludePubKey(e.target.checked)}
            className="accent-blue-600"
          />
          <span>Include public key in calldata</span>
        </label>
        <div className="space-y-1">
          <div className="flex justify-between">
            <span style={{ color: "var(--qs-text-muted)" }}>Assumed zero bytes</span>
            <span className="font-mono">{zeroBytePct}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={30}
            value={zeroBytePct}
            onChange={(e) => setZeroBytePct(Number(e.target.value))}
            className="w-full accent-blue-600"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="calcGasPrice" style={{ color: "var(--qs-text-muted)" }}>
            Gas Price (Gwei)
          </label>
          <input
            id="calcGasPrice"
            type="number"
            step="0.01"
            min="0.01"
            value={gasPriceGwei}
            onChange={(e) => setGasPriceGwei(Math.max(0.001, Number(e.target.value) || 0.1))}
            className="w-full px-2.5 py-1 rounded border bg-transparent font-mono"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b" style={{ color: "var(--qs-text-muted)" }}>
              <th className="py-2 pr-3 font-medium">Scheme</th>
              <th className="py-2 pr-3 font-medium">Standard</th>
              <th className="py-2 pr-3 font-medium text-right">Sig Size</th>
              <th className="py-2 pr-3 font-medium text-right">PubKey</th>
              <th className="py-2 pr-3 font-medium text-right">Total Bytes</th>
              <th className="py-2 pr-3 font-medium text-right">Calldata Gas</th>
              <th className="py-2 pr-3 font-medium text-right">vs ECDSA</th>
              <th className="py-2 font-medium text-right">Est. Fee (QMS)</th>
            </tr>
          </thead>
          <tbody className="divide-y font-mono">
            {SCHEMES.map((s) => {
              const totalBytes = s.sigBytes + (includePubKey ? s.pubKeyBytes : 0);
              const gas = calcCalldataGas(totalBytes);
              const ratio = baseEcdsaGas > 0 ? (gas / baseEcdsaGas).toFixed(1) : "—";
              const feeQms = (gas * gasPriceGwei) / 1e9;
              return (
                <tr key={s.id} className="hover:bg-slate-500/[0.03]">
                  <td className="py-2.5 pr-3 font-sans font-semibold">{s.name}</td>
                  <td className="py-2.5 pr-3 font-sans text-[11px]" style={{ color: "var(--qs-text-muted)" }}>{s.standard}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{s.sigBytes.toLocaleString()} B</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{s.pubKeyBytes.toLocaleString()} B</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{totalBytes.toLocaleString()} B</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{gas.toLocaleString()}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums" style={{ color: Number(ratio) > 10 ? "#fb923c" : "var(--qs-text-secondary)" }}>
                    {ratio}×
                  </td>
                  <td className="py-2.5 text-right tabular-nums">{feeQms.toFixed(6)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
        Note: Actual transaction cost also includes base tx gas (21,000), execution logic, and signature verification gas (which varies dramatically between a native precompile and pure Solidity).
      </p>
    </section>
  );
}
