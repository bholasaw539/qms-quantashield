import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createReportRecord, getScanById, listReports } from "@/lib/db";
import {
  buildPassportPayload,
  canonicalJson,
  computeIntegrityHash,
  generatePrivateToken,
  generateShareSlug,
  hashAccessToken,
} from "@/lib/reports";

export const dynamic = "force-dynamic";

const createReportSchema = z.object({
  scanId: z.string().min(1).max(80),
  visibility: z.enum(["public", "private"]).default("public"),
});

export async function GET() {
  const reports = await listReports(50);
  return NextResponse.json({
    reports: reports.map((r) => ({
      id: r.id,
      scanId: r.scanId,
      targetLabel: r.targetLabel,
      shareSlug: r.shareSlug,
      visibility: r.visibility,
      integrityHash: r.integrityHash,
      createdAt: r.createdAt,
    })),
  });
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = createReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  }
  const detail = await getScanById(parsed.data.scanId);
  if (!detail) {
    return NextResponse.json({ error: "Scan not found." }, { status: 404 });
  }

  const shareSlug = generateShareSlug();
  const payload = buildPassportPayload(shareSlug, detail);
  const integrityHash = computeIntegrityHash(payload);
  const privateToken = parsed.data.visibility === "private" ? generatePrivateToken() : null;

  const saved = await createReportRecord({
    scanId: detail.scan.id,
    shareSlug,
    visibility: parsed.data.visibility,
    accessTokenHash: privateToken ? hashAccessToken(privateToken) : null,
    integrityHash,
    payloadJson: canonicalJson(payload),
  });

  return NextResponse.json(
    {
      report: {
        id: saved.id,
        shareSlug: saved.shareSlug,
        visibility: saved.visibility,
        integrityHash: saved.integrityHash,
        createdAt: saved.createdAt,
        sharePath: privateToken
          ? `/passport/${saved.shareSlug}?token=${encodeURIComponent(privateToken)}`
          : `/passport/${saved.shareSlug}`,
      },
      privateToken, // returned ONCE upon creation!
    },
    { status: 201 }
  );
}
