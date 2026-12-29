import { NextRequest, NextResponse } from "next/server";
import { getMonitorById, recordMonitorRun } from "@/lib/db";
import { runOnChainMonitorCheck } from "@/lib/monitoring";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const monitor = await getMonitorById(id);
  if (!monitor) {
    return NextResponse.json({ error: "Monitor not found." }, { status: 404 });
  }

  const check = await runOnChainMonitorCheck(monitor);
  const run = await recordMonitorRun({
    monitorId: monitor.id,
    ...check,
  });

  return NextResponse.json({ run });
}
