import { NextResponse } from "next/server";
import { APP_INFO } from "@/lib/config";
import { RULE_CATALOG } from "@/lib/analyzer/catalog";
import { getDb } from "@/lib/db";

export async function GET() {
  try {
    const db = getDb();
    db.prepare("SELECT 1 AS ok").get();
    return NextResponse.json({
      ok: true,
      name: APP_INFO.name,
      scannerVersion: APP_INFO.scannerVersion,
      rulesVersion: APP_INFO.rulesVersion,
      activeRuleCount: RULE_CATALOG.length,
      database: process.env.VERCEL && !process.env.QUANTASHIELD_DB_PATH
        ? "sqlite (ephemeral /tmp on Vercel)"
        : "sqlite (node:sqlite)",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Health check failed." },
      { status: 500 }
    );
  }
}
