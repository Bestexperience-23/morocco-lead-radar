import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createMessageTemplate,
  deleteMessageTemplate,
  listMessageTemplates
} from "@/lib/db/repository";

const CreateTemplateSchema = z.object({
  title: z.string().min(2).max(100),
  language: z.enum(["darija", "french", "arabic"]).default("darija"),
  scenario: z
    .enum(["no_website", "weak_website", "expiring_domain", "abandoned_site", "general"])
    .default("general"),
  body: z.string().min(10).max(3000)
});

export async function GET() {
  return NextResponse.json({ templates: listMessageTemplates() });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as unknown;
    const parsed = CreateTemplateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "بيانات القالب غير صالحة", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const template = createMessageTemplate(parsed.data);
    return NextResponse.json({ template });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save template" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const idParam = Number(request.nextUrl.searchParams.get("id"));
  if (!Number.isInteger(idParam) || idParam <= 0) {
    return NextResponse.json({ error: "Invalid template id" }, { status: 400 });
  }

  const deleted = deleteMessageTemplate(idParam);
  return NextResponse.json({ deleted });
}
