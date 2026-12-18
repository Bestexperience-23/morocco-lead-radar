import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getLeadById, listOutreachLogs } from "@/lib/db/repository";
import { dispatchLeadOutreach } from "@/lib/outreach/sender";

const SendSchema = z.object({
  channel: z.enum(["whatsapp", "email"]),
  message: z.string().min(5).max(4000),
  subject: z.string().max(200).optional()
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return NextResponse.json({ error: "Invalid lead id" }, { status: 400 });
  }

  try {
    const body = (await request.json()) as unknown;
    const parsed = SendSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "رسالة غير صالحة", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await dispatchLeadOutreach({
      leadId: numericId,
      channel: parsed.data.channel,
      message: parsed.data.message,
      subject: parsed.data.subject
    });

    const lead = getLeadById(numericId);
    const logs = listOutreachLogs(numericId);

    return NextResponse.json(
      {
        ...result,
        lead,
        logs
      },
      { status: result.ok ? 200 : 400 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Outreach dispatch failed" },
      { status: 500 }
    );
  }
}
