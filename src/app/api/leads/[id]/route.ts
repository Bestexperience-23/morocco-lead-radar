import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { captureLeadMobileScreenshot } from "@/lib/analyzer/screenshot-capture";
import {
  getLeadById,
  listOutreachLogs,
  setLeadBlacklistState,
  updateLeadOutreach
} from "@/lib/db/repository";
import { generatePersonalizedOutreachMessage } from "@/lib/outreach/message-generator";
import { buildWhatsappClickUrl } from "@/lib/outreach/sender";
import { analyzeSingleLeadById } from "@/lib/pipeline/scrape-runner";
import { OUTREACH_STATUSES } from "@/lib/types/lead";

const PatchLeadSchema = z.object({
  ownerName: z.string().max(100).nullable().optional(),
  outreachStatus: z.enum(OUTREACH_STATUSES).optional(),
  notes: z.string().max(4000).nullable().optional(),
  generatedMessage: z.string().max(4000).nullable().optional(),
  isStarred: z.boolean().optional(),
  followUpAt: z.string().max(40).nullable().optional(),
  isBlacklisted: z.boolean().optional()
});

const ActionLeadSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("analyze")
  }),
  z.object({
    action: z.literal("capture_screenshot")
  }),
  z.object({
    action: z.literal("generate_message"),
    language: z.enum(["darija", "french", "arabic"]).default("darija"),
    followUpStep: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional()
  }),
  z.object({
    action: z.literal("quick_whatsapp"),
    language: z.enum(["darija", "french", "arabic"]).default("darija")
  })
]);

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return NextResponse.json({ error: "Invalid lead id" }, { status: 400 });
  }

  const lead = getLeadById(numericId);
  if (!lead) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  const logs = listOutreachLogs(numericId);
  return NextResponse.json({ lead, logs });
}

export async function PATCH(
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
    const parsed = PatchLeadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid update payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (parsed.data.isBlacklisted !== undefined) {
      const updatedBlacklist = setLeadBlacklistState(numericId, parsed.data.isBlacklisted);
      if (!updatedBlacklist) {
        return NextResponse.json({ error: "Lead not found" }, { status: 404 });
      }
      return NextResponse.json({ lead: updatedBlacklist });
    }

    const updated = updateLeadOutreach(numericId, {
      ownerName: parsed.data.ownerName,
      outreachStatus: parsed.data.outreachStatus,
      notes: parsed.data.notes,
      generatedMessage: parsed.data.generatedMessage,
      isStarred: parsed.data.isStarred,
      followUpAt: parsed.data.followUpAt
    });

    if (!updated) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    return NextResponse.json({ lead: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Update failed" },
      { status: 500 }
    );
  }
}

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
    const parsed = ActionLeadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid action", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (parsed.data.action === "analyze") {
      const analyzed = await analyzeSingleLeadById(numericId, {
        enrichMissing: true,
        verifyMx: true
      });
      if (!analyzed) {
        return NextResponse.json({ error: "Lead not found" }, { status: 404 });
      }
      return NextResponse.json({ lead: analyzed });
    }

    const existing = getLeadById(numericId);
    if (!existing) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    if (parsed.data.action === "capture_screenshot") {
      const cap = await captureLeadMobileScreenshot(existing);
      if (!cap.ok) {
        return NextResponse.json({ error: cap.error ?? "فشل التقاط الصورة" }, { status: 400 });
      }
      return NextResponse.json({ lead: cap.lead });
    }

    if (parsed.data.action === "quick_whatsapp") {
      if (!existing.whatsappUrl || !existing.whatsappE164) {
        return NextResponse.json(
          { error: "لا يوجد رقم واتساب جوال (+212 6/7) لهذه الشركة." },
          { status: 400 }
        );
      }

      const message =
        existing.generatedMessage && existing.generatedMessage.trim().length > 10
          ? existing.generatedMessage
          : (await generatePersonalizedOutreachMessage(existing, parsed.data.language))
              .message;

      const launchUrl = buildWhatsappClickUrl(existing.whatsappUrl, message);
      const updated = updateLeadOutreach(numericId, {
        outreachStatus: existing.outreachStatus === "new" || existing.outreachStatus === "ready"
          ? "contacted"
          : existing.outreachStatus,
        generatedMessage: message,
        logEntry: {
          channel: "whatsapp",
          recipient: existing.whatsappE164,
          messagePreview: message.slice(0, 200),
          status: "prepared"
        }
      });

      return NextResponse.json({
        lead: updated,
        launchUrl,
        message
      });
    }

    const generated = await generatePersonalizedOutreachMessage(
      existing,
      parsed.data.language,
      {
        followUpStep: parsed.data.followUpStep ?? 1,
        variationSeed: Date.now()
      }
    );
    const updated = updateLeadOutreach(numericId, {
      generatedMessage: generated.message
    });

    return NextResponse.json({
      lead: updated,
      provider: generated.provider
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Action failed" },
      { status: 500 }
    );
  }
}
