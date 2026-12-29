import { NextRequest, NextResponse } from "next/server";
import { DEFAULT_RETAIN_SOURCE, QMS_TESTNET, SCAN_LIMITS } from "@/lib/config";
import { analyzeSolidityProject } from "@/lib/analyzer";
import type { SourceFileInput } from "@/lib/analyzer/types";
import { deleteAllScans, getDashboardSummary, listScans, saveScan } from "@/lib/db";
import { fetchQmsContract } from "@/lib/qms/client";
import { containsBinaryData, createScanSchema, sanitizeSolidityPath } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const summaryOnly = req.nextUrl.searchParams.get("summary") === "1";
    if (summaryOnly) {
      return NextResponse.json(await getDashboardSummary());
    }
    return NextResponse.json({ scans: await listScans(100) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load scans." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = createScanSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Validation failed.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const retainSource = input.retainSource ?? DEFAULT_RETAIN_SOURCE;

  try {
    if (input.mode === "paste") {
      if (Buffer.byteLength(input.sourceCode, "utf8") > SCAN_LIMITS.maxPasteBytes) {
        return NextResponse.json(
          { error: `Pasted source exceeds ${SCAN_LIMITS.maxPasteBytes / 1024} KB limit.` },
          { status: 413 }
        );
      }
      if (containsBinaryData(input.sourceCode)) {
        return NextResponse.json({ error: "Binary/null-byte data is not allowed." }, { status: 400 });
      }
      const pathCheck = sanitizeSolidityPath(input.fileName ?? "Contract.sol");
      if (!pathCheck.ok) {
        return NextResponse.json({ error: pathCheck.error }, { status: 400 });
      }

      const files: SourceFileInput[] = [{ path: pathCheck.path, content: input.sourceCode }];
      const analysis = analyzeSolidityProject(files);
      const saved = await saveScan({
        sourceType: "paste",
        targetLabel: input.targetLabel || pathCheck.path,
        contractAddress: null,
        network: "local",
        chainId: null,
        sourceVerified: null,
        proxyInfo: null,
        retainSource,
        filesContent: new Map([[pathCheck.path, input.sourceCode]]),
        analysis,
      });
      return NextResponse.json({ scan: saved }, { status: 201 });
    }

    if (input.mode === "upload") {
      const files: SourceFileInput[] = [];
      const contentMap = new Map<string, string>();
      let totalBytes = 0;

      for (const f of input.files) {
        const pathCheck = sanitizeSolidityPath(f.path);
        if (!pathCheck.ok) {
          return NextResponse.json({ error: pathCheck.error }, { status: 400 });
        }
        if (containsBinaryData(f.content)) {
          return NextResponse.json({ error: `Binary data rejected in "${pathCheck.path}".` }, { status: 400 });
        }
        const size = Buffer.byteLength(f.content, "utf8");
        if (size > SCAN_LIMITS.maxSingleFileBytes) {
          return NextResponse.json(
            { error: `"${pathCheck.path}" exceeds the ${SCAN_LIMITS.maxSingleFileBytes / 1024} KB per-file limit.` },
            { status: 413 }
          );
        }
        totalBytes += size;
        if (totalBytes > SCAN_LIMITS.maxTotalBytes) {
          return NextResponse.json(
            { error: `Total upload exceeds the ${SCAN_LIMITS.maxTotalBytes / (1024 * 1024)} MB limit.` },
            { status: 413 }
          );
        }
        files.push({ path: pathCheck.path, content: f.content });
        contentMap.set(pathCheck.path, f.content);
      }

      const analysis = analyzeSolidityProject(files);
      const saved = await saveScan({
        sourceType: "upload",
        targetLabel: input.targetLabel || (files.length === 1 ? files[0].path : `${files.length} Solidity files`),
        contractAddress: null,
        network: "local",
        chainId: null,
        sourceVerified: null,
        proxyInfo: null,
        retainSource,
        filesContent: contentMap,
        analysis,
      });
      return NextResponse.json({ scan: saved }, { status: 201 });
    }

    // mode === "address" (QMS Testnet lookup)
    const lookup = await fetchQmsContract(input.contractAddress);
    const contentMap = new Map(lookup.files.map((f) => [f.path, f.content]));
    const analysis = analyzeSolidityProject(lookup.files, {
      compilerVersion: lookup.compilerVersion,
    });
    const extraNotes = [...lookup.notes];
    if (lookup.sourceApiUsed !== "none") {
      extraNotes.unshift(`Verified source retrieved via ${lookup.sourceApiUsed} on ${QMS_TESTNET.explorerUrl}.`);
    }

    const saved = await saveScan({
      sourceType: "address",
      targetLabel: input.targetLabel || lookup.contractName || `${lookup.address.slice(0, 10)}...${lookup.address.slice(-6)}`,
      contractAddress: lookup.address,
      network: "qms-testnet",
      chainId: QMS_TESTNET.chainId,
      sourceVerified: lookup.sourceVerified,
      proxyInfo: lookup.proxyInfo,
      retainSource,
      filesContent: contentMap,
      analysis,
      extraNotes,
      status: lookup.sourceVerified ? undefined : "partial",
    });

    return NextResponse.json({ scan: saved, lookup: { sourceVerified: lookup.sourceVerified, hasBytecode: lookup.hasBytecode } }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Scan failed unexpectedly." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    const deletedCount = await deleteAllScans();
    return NextResponse.json({ deletedCount });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete scans." },
      { status: 500 }
    );
  }
}
