import fs from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { getLeadScreenshotFilePath } from "@/lib/analyzer/screenshot-capture";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return NextResponse.json({ error: "Invalid lead id" }, { status: 400 });
  }

  const filePath = getLeadScreenshotFilePath(numericId);
  if (!fs.existsSync(filePath)) {
    return NextResponse.json({ error: "Screenshot not found" }, { status: 404 });
  }

  const bytes = fs.readFileSync(filePath);
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store"
    }
  });
}
