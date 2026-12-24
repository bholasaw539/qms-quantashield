import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { analyzeSolidityProject } from "@/lib/analyzer";
import { SCAN_LIMITS } from "@/lib/config";
import { buildSarifReport } from "@/lib/reports";
import { containsBinaryData, sanitizeSolidityPath } from "@/lib/validation";

export const dynamic = "force-dynamic";

// Simple in-memory per-IP rate limiter (30 requests / 60s) for local/MVP protection.
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= 30) return false;
  bucket.count += 1;
  return true;
}

function checkApiKey(req: NextRequest): boolean {
  const configured = process.env.QUANTASHIELD_API_KEY?.trim();
  if (!configured) return true; // Local unauthenticated mode if no key configured
  const headerKey =
    req.headers.get("x-api-key")?.trim() ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
    "";
  const a = Buffer.from(configured, "utf8");
  const b = Buffer.from(headerKey, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

const apiV1ScanSchema = z.object({
  files: z
    .array(z.object({ path: z.string().min(1).max(180), content: z.string().min(1) }))
    .min(1)
    .max(SCAN_LIMITS.maxFileCount),
  format: z.enum(["json", "sarif"]).optional().default("json"),
  failOn: z.enum(["critical", "high", "medium", "low", "none"]).optional().default("none"),
});

const SEV_RANK = { critical: 4, high: 3, medium: 2, low: 1, info: 0 } as const;

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkRateLimit(ip)) {
    return NextResponse.json({ error: "Rate limit exceeded (30 requests/minute)." }, { status: 429 });
  }
  if (!checkApiKey(req)) {
    return NextResponse.json({ error: "Unauthorized: invalid or missing API key." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = apiV1ScanSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Validation error." }, { status: 400 });
  }

  const sanitized = [];
  let totalBytes = 0;
  for (const f of parsed.data.files) {
    const check = sanitizeSolidityPath(f.path);
    if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });
    if (containsBinaryData(f.content)) {
      return NextResponse.json({ error: `Binary content blocked in ${check.path}` }, { status: 400 });
    }
    const sz = Buffer.byteLength(f.content, "utf8");
    totalBytes += sz;
    if (sz > SCAN_LIMITS.maxSingleFileBytes || totalBytes > SCAN_LIMITS.maxTotalBytes) {
      return NextResponse.json({ error: "Upload exceeds size safety limit." }, { status: 413 });
    }
    sanitized.push({ path: check.path, content: f.content });
  }

  const result = analyzeSolidityProject(sanitized);
  const threshold = parsed.data.failOn === "none" ? 99 : SEV_RANK[parsed.data.failOn];
  const thresholdExceeded = result.findings.some((f) => SEV_RANK[f.severity] >= threshold);

  if (parsed.data.format === "sarif") {
    const sarif = buildSarifReport(result.findings, result.scannerVersion, result.rulesVersion);
    return NextResponse.json({ sarif, thresholdExceeded, readiness: result.readiness });
  }

  return NextResponse.json({
    ok: true,
    thresholdExceeded,
    sourceHash: result.sourceHash,
    scannerVersion: result.scannerVersion,
    rulesVersion: result.rulesVersion,
    readiness: result.readiness,
    findings: result.findings,
    limitationNotes: result.limitationNotes,
  });
}
