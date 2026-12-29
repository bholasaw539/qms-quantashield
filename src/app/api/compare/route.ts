import { NextRequest, NextResponse } from "next/server";
import { compareScans } from "@/lib/compare";
import { getScanById } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const baseId = req.nextUrl.searchParams.get("base")?.trim() ?? "";
  const targetId = req.nextUrl.searchParams.get("target")?.trim() ?? "";
  if (!baseId || !targetId) {
    return NextResponse.json(
      { error: "Select both a baseline scan (base) and target scan (target)." },
      { status: 400 }
    );
  }
  if (baseId === targetId) {
    return NextResponse.json(
      { error: "Please select two different scans to compare." },
      { status: 400 }
    );
  }

  const [base, target] = await Promise.all([getScanById(baseId), getScanById(targetId)]);
  if (!base || !target) {
    return NextResponse.json({ error: "One or both selected scans were not found." }, { status: 404 });
  }

  const diff = compareScans(base, target);
  return NextResponse.json({ diff });
}
