import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { deleteReportBySlug, getReportBySlug } from "@/lib/db";
import { buildSarifReport, hashAccessToken, type PassportPayload } from "@/lib/reports";

export const dynamic = "force-dynamic";

function tokensMatch(expectedHash: string, providedToken: string): boolean {
  const actualHash = hashAccessToken(providedToken);
  const a = Buffer.from(expectedHash, "utf8");
  const b = Buffer.from(actualHash, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const record = await getReportBySlug(slug);
  if (!record) {
    return NextResponse.json({ error: "Security Passport not found." }, { status: 404 });
  }

  if (record.visibility === "private" && record.accessTokenHash) {
    const token =
      req.nextUrl.searchParams.get("token")?.trim() ||
      req.headers.get("x-passport-token")?.trim() ||
      "";
    if (!token || !tokensMatch(record.accessTokenHash, token)) {
      return NextResponse.json(
        { error: "This Security Passport is private. Provide the valid access token.", requiresToken: true },
        { status: 403 }
      );
    }
  }

  const payload = JSON.parse(record.payloadJson) as PassportPayload;
  const format = req.nextUrl.searchParams.get("format")?.toLowerCase();

  if (format === "sarif") {
    const sarif = buildSarifReport(
      payload.findings.map((f) => ({
        ruleId: f.ruleId,
        severity: f.severity,
        title: f.title,
        explanation: f.evidence,
        remediation: f.remediation,
        filePath: f.filePath,
        lineStart: f.lineStart,
        lineEnd: f.lineEnd,
        fingerprint: f.fingerprint,
      })),
      payload.scan.scannerVersion,
      payload.scan.rulesVersion
    );
    return new NextResponse(JSON.stringify(sarif, null, 2), {
      headers: {
        "Content-Type": "application/sarif+json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${record.shareSlug}.sarif.json"`,
      },
    });
  }

  return NextResponse.json({
    report: {
      shareSlug: record.shareSlug,
      visibility: record.visibility,
      integrityHash: record.integrityHash,
      createdAt: record.createdAt,
      payload,
    },
  });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const deleted = await deleteReportBySlug(slug);
  if (!deleted) {
    return NextResponse.json({ error: "Security Passport not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, slug });
}
