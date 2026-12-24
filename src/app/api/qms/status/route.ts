import { NextResponse } from "next/server";
import { getQmsNetworkStatus } from "@/lib/qms/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const status = await getQmsNetworkStatus();
  return NextResponse.json(status);
}
