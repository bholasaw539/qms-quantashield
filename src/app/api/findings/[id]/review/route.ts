import { NextRequest, NextResponse } from "next/server";
import { addFindingReview } from "@/lib/db";
import { reviewFindingSchema } from "@/lib/validation";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || id.length > 80) {
    return NextResponse.json({ error: "Invalid finding ID." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = reviewFindingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid review payload." },
      { status: 400 }
    );
  }

  const review = await addFindingReview(id, parsed.data.status, parsed.data.note);
  if (!review) {
    return NextResponse.json({ error: "Finding not found." }, { status: 404 });
  }
  return NextResponse.json({ review }, { status: 201 });
}
