import { NextRequest, NextResponse } from "next/server";
import { getScanById } from "@/lib/db";
import { buildMigrationPlan } from "@/lib/migration";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const scanId = req.nextUrl.searchParams.get("scanId")?.trim() ?? "";
  if (!scanId || scanId.length > 80) {
    return NextResponse.json({ error: "Please provide a valid scanId query parameter." }, { status: 400 });
  }
  const detail = await getScanById(scanId);
  if (!detail) {
    return NextResponse.json({ error: "Scan not found." }, { status: 404 });
  }
  const plan = buildMigrationPlan(detail.scan.id, detail.scan.targetLabel, detail.findings);
  return NextResponse.json({ plan });
}
