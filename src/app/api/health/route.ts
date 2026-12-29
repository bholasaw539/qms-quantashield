import { NextResponse } from "next/server";
import { APP_INFO } from "@/lib/config";
import { RULE_CATALOG } from "@/lib/analyzer/catalog";
import { checkDbHealth, getDbBackendLabel } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await checkDbHealth();
    return NextResponse.json({
      ok: true,
      name: APP_INFO.name,
      scannerVersion: APP_INFO.scannerVersion,
      rulesVersion: APP_INFO.rulesVersion,
      activeRuleCount: RULE_CATALOG.length,
      database: getDbBackendLabel(),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Health check failed." },
      { status: 500 }
    );
  }
}
