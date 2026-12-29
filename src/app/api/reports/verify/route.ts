import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getReportBySlug } from "@/lib/db";
import { computeIntegrityHash, type PassportPayload } from "@/lib/reports";

const verifySchema = z.object({
  shareSlug: z.string().trim().min(1).max(60),
  expectedHash: z.string().trim().min(8).max(128).optional(),
  payloadJson: z.string().optional(),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input." }, { status: 400 });
  }

  const record = await getReportBySlug(parsed.data.shareSlug);
  if (!record) {
    return NextResponse.json({ verified: false, reason: "No passport found with that ID." }, { status: 404 });
  }

  const sourceJson = parsed.data.payloadJson?.trim() || record.payloadJson;
  let computedHash: string;
  try {
    const payload = JSON.parse(sourceJson) as PassportPayload;
    computedHash = computeIntegrityHash(payload);
  } catch {
    return NextResponse.json({ verified: false, reason: "Supplied payload JSON is malformed." }, { status: 400 });
  }

  const matchesStored = computedHash === record.integrityHash;
  const matchesProvided = parsed.data.expectedHash
    ? computedHash.toLowerCase() === parsed.data.expectedHash.toLowerCase()
    : true;

  return NextResponse.json({
    verified: matchesStored && matchesProvided,
    shareSlug: record.shareSlug,
    storedIntegrityHash: record.integrityHash,
    computedHash,
    matchesStored,
    matchesProvided,
  });
}
