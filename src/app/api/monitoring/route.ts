import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createMonitor, deleteMonitor, listMonitors } from "@/lib/db";
import { ETH_ADDRESS_REGEX } from "@/lib/validation";

export const dynamic = "force-dynamic";

const createMonitorSchema = z.object({
  label: z.string().trim().min(1).max(100),
  contractAddress: z.string().trim().regex(ETH_ADDRESS_REGEX, "Enter a valid 0x 40-hex contract address."),
  intervalMinutes: z.number().int().min(15).max(10080).default(60),
});

export async function GET() {
  return NextResponse.json({
    schedulerActive: false,
    schedulerNote:
      "On-demand check pipeline is active via 'Run Check Now' or external cron calling POST /api/monitoring/:id/check. Automatic 24/7 daemon scheduling requires a persistent worker process in production.",
    monitors: await listMonitors(),
  });
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = createMonitorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input." }, { status: 400 });
  }
  const monitor = await createMonitor(parsed.data);
  return NextResponse.json({ monitor }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")?.trim() ?? "";
  if (!id) return NextResponse.json({ error: "Missing id." }, { status: 400 });
  const ok = await deleteMonitor(id);
  if (!ok) return NextResponse.json({ error: "Monitor not found." }, { status: 404 });
  return NextResponse.json({ ok: true, id });
}
