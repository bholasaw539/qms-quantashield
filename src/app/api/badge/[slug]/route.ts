import { NextRequest, NextResponse } from "next/server";
import { getReportBySlug } from "@/lib/db";
import type { PassportPayload } from "@/lib/reports";

export const dynamic = "force-dynamic";

function esc(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Generates an embeddable SVG status badge for PUBLIC Security Passports.
 * Private passports refuse access (HTTP 403).
 * Explicitly labels automated analysis — not a formal security audit.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const record = await getReportBySlug(slug);
  if (!record) {
    return new NextResponse("Not Found", { status: 404 });
  }
  if (record.visibility === "private") {
    return new NextResponse("Private passport — badge disabled", { status: 403 });
  }

  const payload = JSON.parse(record.payloadJson) as PassportPayload;
  const score = payload.readiness.overallScore;
  const rightText =
    score === null ? `N/A · rules v${payload.scan.rulesVersion}` : `${score}/100 · rules v${payload.scan.rulesVersion}`;
  const rightColor =
    score === null ? "#64748b" : score >= 85 ? "#16a34a" : score >= 65 ? "#2563eb" : score >= 40 ? "#d97706" : "#dc2626";

  const leftText = "QuantaShield PQ";
  const leftW = 108;
  const rightW = Math.max(116, rightText.length * 6.8 + 18);
  const totalW = Math.round(leftW + rightW);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="22" role="img" aria-label="${esc(leftText)}: ${esc(rightText)}">
  <title>${esc(leftText)} automated score: ${esc(rightText)} (not an audit)</title>
  <rect width="${leftW}" height="22" rx="4" fill="#11161f"/>
  <rect x="${leftW - 4}" width="4" height="22" fill="#11161f"/>
  <rect x="${leftW}" width="${rightW}" height="22" rx="4" fill="${rightColor}"/>
  <rect x="${leftW}" width="4" height="22" fill="${rightColor}"/>
  <g fill="#ffffff" font-family="-apple-system,Segoe UI,Helvetica,Arial,sans-serif" font-size="11" font-weight="600" text-anchor="middle">
    <text x="${leftW / 2}" y="15">${esc(leftText)}</text>
    <text x="${leftW + rightW / 2}" y="15">${esc(rightText)}</text>
  </g>
</svg>`;

  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
