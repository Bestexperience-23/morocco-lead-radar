import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createSavedFilterPreset,
  deleteSavedFilterPreset,
  listSavedFilterPresets
} from "@/lib/db/repository";

const CreatePresetSchema = z.object({
  name: z.string().min(2).max(80),
  filtersJson: z.string().min(2).max(4000)
});

export async function GET() {
  return NextResponse.json({ presets: listSavedFilterPresets() });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as unknown;
    const parsed = CreatePresetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "اسم أو فلتر غير صالح", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const preset = createSavedFilterPreset(parsed.data);
    return NextResponse.json({ preset }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save preset" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const idParam = request.nextUrl.searchParams.get("id");
  const numericId = Number(idParam);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return NextResponse.json({ error: "Invalid preset id" }, { status: 400 });
  }
  const deleted = deleteSavedFilterPreset(numericId);
  return NextResponse.json({ deleted });
}
