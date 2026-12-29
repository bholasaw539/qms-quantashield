import { NextResponse } from "next/server";
import { APP_INFO } from "@/lib/config";
import { RULE_CATALOG } from "@/lib/analyzer/catalog";
import { runLiveBenchmarkSuite } from "@/lib/benchmark";

export const dynamic = "force-dynamic";

export async function GET() {
  const report = runLiveBenchmarkSuite();
  return NextResponse.json({
    scannerVersion: APP_INFO.scannerVersion,
    rulesVersion: APP_INFO.rulesVersion,
    activeRuleCount: RULE_CATALOG.length,
    report,
  });
}
