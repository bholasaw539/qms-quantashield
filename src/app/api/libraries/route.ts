import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { analyzeDependencies } from "@/lib/dependencies";
import { deleteDependencyScan, listDependencyScans, saveDependencyScan } from "@/lib/db";
import { containsBinaryData } from "@/lib/validation";

export const dynamic = "force-dynamic";

const libraryScanSchema = z.object({
  fileName: z.string().trim().min(1).max(160).default("package.json"),
  content: z.string().min(1, "Please paste or upload dependency manifest content."),
  enableOsvLookup: z.boolean().optional().default(false),
});

export async function GET() {
  return NextResponse.json({ scans: await listDependencyScans(25) });
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = libraryScanSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Validation failed." },
      { status: 400 }
    );
  }

  const { fileName, content, enableOsvLookup } = parsed.data;
  if (Buffer.byteLength(content, "utf8") > 2 * 1024 * 1024) {
    return NextResponse.json({ error: "Manifest exceeds the 2 MB safety limit." }, { status: 413 });
  }
  if (containsBinaryData(content)) {
    return NextResponse.json({ error: "Binary/null-byte content is rejected." }, { status: 400 });
  }
  const safeName = fileName.replace(/[\\/]/g, "_").replace(/\.\./g, "_");

  try {
    const result = await analyzeDependencies({
      fileName: safeName,
      content,
      enableOsvLookup,
    });
    const saved = await saveDependencyScan({
      fileName: safeName,
      ...result,
    });
    return NextResponse.json({ scan: saved }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Dependency analysis failed." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")?.trim() ?? "";
  if (!id) return NextResponse.json({ error: "Missing id query parameter." }, { status: 400 });
  const deleted = await deleteDependencyScan(id);
  if (!deleted) return NextResponse.json({ error: "Dependency scan not found." }, { status: 404 });
  return NextResponse.json({ ok: true, id });
}
