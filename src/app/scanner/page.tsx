"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Code2,
  Globe2,
  Loader2,
  Lock,
  ScanSearch,
  Trash2,
  Upload,
} from "lucide-react";

type Mode = "paste" | "upload" | "address";

const SAMPLE_EDUCATIONAL_CONTRACT = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// EDUCATIONAL SAMPLE ONLY — intentionally illustrates patterns QuantaShield detects.
contract SampleSigVault {
    address public constant TRUSTED_SIGNER = 0x1111111111111111111111111111111111111111;

    function claim(bytes32 digest, uint8 v, bytes32 r, bytes32 s) external view returns (bool) {
        address recovered = ecrecover(digest, v, r, s);
        return recovered == TRUSTED_SIGNER;
    }

    function pseudoRandom() external view returns (uint256) {
        return block.prevrandao; // QMS Testnet returns 0!
    }
}
`;

export default function ScannerPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inFlightRef = useRef(false);

  const [mode, setMode] = useState<Mode>("paste");
  const [targetLabel, setTargetLabel] = useState("");
  const [fileName, setFileName] = useState("Contract.sol");
  const [sourceCode, setSourceCode] = useState("");
  const [uploadedFiles, setUploadedFiles] = useState<{ path: string; content: string; size: number }[]>([]);
  const [contractAddress, setContractAddress] = useState("");
  const [retainSource, setRetainSource] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    const next: { path: string; content: string; size: number }[] = [];
    for (const file of Array.from(fileList)) {
      if (!file.name.toLowerCase().endsWith(".sol")) {
        setError(`Unsupported file "${file.name}". Only .sol Solidity files are accepted in Phase 1.`);
        return;
      }
      if (file.size > 512 * 1024) {
        setError(`"${file.name}" exceeds the 512 KB per-file limit.`);
        return;
      }
      const content = await file.text();
      if (content.includes("\0")) {
        setError(`"${file.name}" appears to contain binary data and was rejected.`);
        return;
      }
      next.push({ path: file.name, content, size: file.size });
    }
    setUploadedFiles((prev) => {
      const merged = [...prev, ...next].slice(0, 25);
      return merged;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current) return; // Prevent duplicate submissions
    inFlightRef.current = true;
    setError(null);
    setSubmitting(true);
    try {
      let payload: Record<string, unknown>;
      if (mode === "paste") {
        if (!sourceCode.trim()) {
          setError("Please paste Solidity source code before scanning.");
          setSubmitting(false);
          inFlightRef.current = false;
          return;
        }
        payload = {
          mode: "paste",
          targetLabel: targetLabel.trim() || undefined,
          fileName: fileName.trim() || "Contract.sol",
          sourceCode,
          retainSource,
        };
      } else if (mode === "upload") {
        if (uploadedFiles.length === 0) {
          setError("Please select at least one .sol file.");
          setSubmitting(false);
          inFlightRef.current = false;
          return;
        }
        payload = {
          mode: "upload",
          targetLabel: targetLabel.trim() || undefined,
          files: uploadedFiles.map((f) => ({ path: f.path, content: f.content })),
          retainSource,
        };
      } else {
        if (!/^0x[a-fA-F0-9]{40}$/.test(contractAddress.trim())) {
          setError("Enter a valid 0x-prefixed 40-hex QMS Testnet contract address.");
          setSubmitting(false);
          inFlightRef.current = false;
          return;
        }
        payload = {
          mode: "address",
          targetLabel: targetLabel.trim() || undefined,
          contractAddress: contractAddress.trim(),
          retainSource,
        };
      }

      const res = await fetch("/api/scans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Scan failed (HTTP ${res.status}).`);
      }
      router.push(`/scans/${data.scan.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run scan.");
      setSubmitting(false);
      inFlightRef.current = false;
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Smart Contract Scanner</h1>
        <p className="text-sm mt-1" style={{ color: "var(--qs-text-secondary)" }}>
          Static AST analysis only — uploaded Solidity code is <strong className="font-semibold">never executed</strong> and never leaves your computer (unless you query a public QMS Testnet address).
        </p>
      </div>

      {/* Mode Tabs */}
      <div className="grid sm:grid-cols-3 gap-2.5">
        <TabButton
          active={mode === "paste"}
          onClick={() => {
            setMode("paste");
            setError(null);
          }}
          icon={Code2}
          label="Paste Solidity"
          sub="Local AST scan"
        />
        <TabButton
          active={mode === "upload"}
          onClick={() => {
            setMode("upload");
            setError(null);
          }}
          icon={Upload}
          label="Upload .sol Files"
          sub="Up to 25 files / 2 MB"
        />
        <TabButton
          active={mode === "address"}
          onClick={() => {
            setMode("address");
            setError(null);
          }}
          icon={Globe2}
          label="QMS Testnet Address"
          sub="Verified source + proxy check"
        />
      </div>

      <form onSubmit={handleSubmit} className="qs-card p-5 sm:p-6 space-y-5">
        {/* Optional label */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="targetLabel" className="text-xs font-medium" style={{ color: "var(--qs-text-secondary)" }}>
              Scan Label (optional)
            </label>
            <input
              id="targetLabel"
              type="text"
              value={targetLabel}
              onChange={(e) => setTargetLabel(e.target.value)}
              placeholder="e.g., Vault v1 review"
              maxLength={120}
              className="w-full px-3 py-2 rounded-lg text-sm border bg-transparent focus:outline-none focus:border-violet-500"
            />
          </div>
          {mode === "paste" && (
            <div className="space-y-1.5">
              <label htmlFor="fileName" className="text-xs font-medium" style={{ color: "var(--qs-text-secondary)" }}>
                File Name
              </label>
              <input
                id="fileName"
                type="text"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                placeholder="Contract.sol"
                maxLength={180}
                className="w-full px-3 py-2 rounded-lg text-sm font-mono border bg-transparent focus:outline-none focus:border-violet-500"
              />
            </div>
          )}
        </div>

        {/* Mode Content */}
        {mode === "paste" && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="soliditySource" className="text-xs font-medium" style={{ color: "var(--qs-text-secondary)" }}>
                Solidity Source Code
              </label>
              <button
                type="button"
                onClick={() => {
                  setSourceCode(SAMPLE_EDUCATIONAL_CONTRACT);
                  setFileName("SampleSigVault.sol");
                  setTargetLabel("SampleSigVault (Educational Example)");
                  setError(null);
                }}
                className="text-xs text-blue-400 hover:underline"
              >
                Load educational sample
              </button>
            </div>
            <textarea
              id="soliditySource"
              value={sourceCode}
              onChange={(e) => setSourceCode(e.target.value)}
              placeholder="// SPDX-License-Identifier: MIT&#10;pragma solidity ^0.8.20;&#10;contract MyContract { ... }"
              rows={13}
              className="w-full px-3.5 py-3 rounded-xl text-xs font-mono leading-relaxed border focus:outline-none focus:border-violet-500 resize-y"
              style={{ backgroundColor: "var(--qs-code-bg)", color: "var(--qs-text)" }}
            />
          </div>
        )}

        {mode === "upload" && (
          <div className="space-y-3">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFilesSelected(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed rounded-xl p-8 text-center cursor-pointer hover:border-violet-500/60 transition space-y-2"
              style={{ backgroundColor: "var(--qs-code-bg)" }}
            >
              <Upload className="w-7 h-7 mx-auto text-blue-400" />
              <div className="text-sm font-medium">Drop Solidity (.sol) files here or click to browse</div>
              <div className="text-xs" style={{ color: "var(--qs-text-muted)" }}>
                Max 25 files · 512 KB per file · 2 MB total · Text only
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".sol"
                multiple
                className="hidden"
                onChange={(e) => handleFilesSelected(e.target.files)}
              />
            </div>

            {uploadedFiles.length > 0 && (
              <div className="qs-card-elevated divide-y">
                {uploadedFiles.map((f, idx) => (
                  <div key={`${f.path}-${idx}`} className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono truncate">{f.path}</span>
                    <div className="flex items-center gap-3 shrink-0">
                      <span style={{ color: "var(--qs-text-muted)" }}>
                        {(f.size / 1024).toFixed(1)} KB
                      </span>
                      <button
                        type="button"
                        onClick={() => setUploadedFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-red-400 hover:opacity-80"
                        aria-label={`Remove ${f.path}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {mode === "address" && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="contractAddress" className="text-xs font-medium" style={{ color: "var(--qs-text-secondary)" }}>
                QMS Testnet Contract Address (Chain ID 19480)
              </label>
              <input
                id="contractAddress"
                type="text"
                value={contractAddress}
                onChange={(e) => setContractAddress(e.target.value)}
                placeholder="0x59ca63b6c1e0b42377edb27d93aa9c1a211f1cb1"
                className="w-full px-3.5 py-2.5 rounded-lg text-sm font-mono border bg-transparent focus:outline-none focus:border-violet-500"
              />
            </div>
            <div
              className="rounded-lg p-3 text-xs leading-relaxed border"
              style={{ backgroundColor: "var(--qs-surface-elevated)", color: "var(--qs-text-secondary)" }}
            >
              <strong>How lookup works:</strong> Reads bytecode & EIP-1967 proxy storage slot from{" "}
              <code>rpc.testnet.qms.finance</code>, then retrieves verified source code from{" "}
              <code>testnet.qmsscan.io</code> (Blockscout V2 API with V1 fallback). If source is unverified, QuantaShield marks readiness as <em>Insufficient Data</em> instead of guessing.
            </div>
          </div>
        )}

        {/* Privacy toggle */}
        <label className="flex items-start gap-2.5 cursor-pointer text-xs pt-1" style={{ color: "var(--qs-text-secondary)" }}>
          <input
            type="checkbox"
            checked={retainSource}
            onChange={(e) => setRetainSource(e.target.checked)}
            className="mt-0.5 rounded accent-violet-600"
          />
          <span>
            <strong className="font-medium" style={{ color: "var(--qs-text)" }}>
              Save source code locally in SQLite
            </strong>{" "}
            so you can inspect full files later. Uncheck to store only hashes, metadata, and finding evidence snippets. You can delete any scan anytime.
          </span>
        </label>

        {error && (
          <div className="rounded-lg px-3.5 py-2.5 text-xs border border-red-500/35 bg-red-500/10 text-red-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="inline-flex items-center gap-1.5 text-[11px]" style={{ color: "var(--qs-text-muted)" }}>
            <Lock className="w-3.5 h-3.5" />
            No wallet, private key, or seed phrase ever required.
          </span>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-90 transition disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                <ScanSearch className="w-4 h-4" />
                Run Security & PQ Scan
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  label,
  sub,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  sub: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left p-3.5 rounded-xl border transition ${
        active
          ? "border-violet-500/50 bg-violet-500/12"
          : "qs-card hover:border-slate-500/40"
      }`}
    >
      <div className="flex items-center gap-2 font-semibold text-sm">
        <Icon className={`w-4 h-4 ${active ? "text-blue-300" : "text-slate-400"}`} />
        <span>{label}</span>
      </div>
      <div className="text-[11px] mt-1" style={{ color: "var(--qs-text-muted)" }}>
        {sub}
      </div>
    </button>
  );
}
