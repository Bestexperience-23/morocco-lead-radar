import "server-only";
import { z } from "zod";
import { assessFinancialCapacity } from "@/lib/analyzer/financial-scorer";
import { getAppEnv } from "@/lib/config/env";
import { sanitizePublicText } from "@/lib/scraper/privacy";
import {
  FINANCIAL_TIERS,
  type AiAnalysisResult,
  type DomainIntel,
  type TechMatch,
  type WebsiteAuditReport,
  type WebsiteStatus
} from "@/lib/types/lead";

const AiResponsePayloadSchema = z.object({
  summaryAr: z.string().min(5),
  weaknesses: z.array(z.string()).min(1).max(6),
  opportunities: z.array(z.string()).min(1).max(5),
  financialTier: z.enum(FINANCIAL_TIERS),
  financialScore: z.number().int().min(0).max(100),
  financialReasoning: z.string().min(4),
  recommendedPitchAngle: z.string().min(5)
});

export interface AnalyzeLeadInput {
  readonly name: string;
  readonly citySlug: string;
  readonly cityName: string;
  readonly neighborhood?: string | null;
  readonly address?: string | null;
  readonly ratingValue?: number | null;
  readonly ratingCount?: number | null;
  readonly categorySlug: string;
  readonly categoryName: string;
  readonly websiteUrl: string | null;
  readonly domain: string | null;
  readonly domainIntel?: DomainIntel | null;
  readonly websiteStatus: WebsiteStatus;
  readonly email: string | null;
  readonly emailProvider?: string | null;
  readonly whatsappE164: string | null;
  readonly instagramUrl: string | null;
  readonly facebookUrl: string | null;
  readonly techStack: readonly TechMatch[];
  readonly auditReport: WebsiteAuditReport;
  readonly sanitizedPageSnippet: string;
}

function buildRuleBasedAnalysis(input: AnalyzeLeadInput): AiAnalysisResult {
  const financial = assessFinancialCapacity({
    citySlug: input.citySlug,
    neighborhood: input.neighborhood,
    address: input.address,
    ratingValue: input.ratingValue,
    ratingCount: input.ratingCount,
    categorySlug: input.categorySlug,
    websiteStatus: input.websiteStatus,
    domain: input.domain,
    domainIntel: input.domainIntel,
    email: input.email,
    emailProvider: input.emailProvider,
    instagramUrl: input.instagramUrl,
    facebookUrl: input.facebookUrl,
    whatsappE164: input.whatsappE164,
    techStack: input.techStack,
    auditReport: input.auditReport
  });

  const weaknesses = [...input.auditReport.detectedIssues];
  if (!input.instagramUrl) {
    weaknesses.push("غياب رابط Instagram واضح في البيانات المستخرجة.");
  }
  if (!input.facebookUrl) {
    weaknesses.push("غياب صفحة Facebook مرتبطة بالنشاط.");
  }
  if (weaknesses.length === 0) {
    weaknesses.push("الموقع سليم تقنياً ويمكن تحسين معدل التحويل (CRO) وإضافة حجز مباشر.");
  }

  const opportunities: string[] = [];
  if (input.websiteStatus === "none") {
    opportunities.push("تصميم موقع سريع ومتوافق مع الهاتف يظهر في بحث Google المحلي (Google Maps SEO).");
    opportunities.push("ربط مباشر مع الواتساب لتحويل زوار Instagram و Google إلى طلبات فورية.");
  } else if (input.websiteStatus === "weak" || input.websiteStatus === "unreachable") {
    opportunities.push("إعادة بناء أو تسريع الموقع مع تأمين HTTPS وتحسين التصفح عبر الهاتف.");
    opportunities.push("إضافة زر واتساب عائم وتحسين SEO المحلي لاستقطاب زبناء جدد في " + input.cityName + ".");
  } else {
    opportunities.push("إضافة أتمتة حجز المواعيد/الطلبات عبر الواتساب وتحسين تتبع الإعلانات.");
  }

  const summaryAr =
    input.websiteStatus === "none"
      ? `${input.name} (${input.cityName}) نشاط فمجال ${input.categoryName} ما عندوش حالياً موقع إلكتروني، والتركيز على إطلاق حضور رقمي سريع مربوط بالواتساب غادي يجيب لو مبيعات مباشرة.`
      : `${input.name} (${input.cityName}) عندو موقع (${input.techStack.map((t) => t.name).join(", ") || "تقنية غير محددة"}) بدرجة أداء ${input.auditReport.performanceScore}/100 وفيه نقط ضعف تقنية واضحة يمكن تحويلها لعرض تطوير سريع.`;

  const recommendedPitchAngle =
    input.websiteStatus === "none"
      ? "عرض إنشاء موقع سريع متوافق مع الهاتف + تهيئة Google Maps وربط الواتساب لزيادة الزبناء."
      : `عرض إصلاح وتطوير الموقع الحالي (${weaknesses[0] ?? "الأداء وتوافق الهاتف"}) لرفع التحويلات.`;

  return {
    provider: "rule_based",
    summaryAr,
    weaknesses: weaknesses.slice(0, 6),
    opportunities,
    financialTier: financial.tier,
    financialScore: financial.score,
    financialReasoning: financial.reasoning,
    recommendedPitchAngle
  };
}

function buildAnalysisPrompt(
  input: AnalyzeLeadInput,
  baseline: AiAnalysisResult
): string {
  const payload = {
    company: input.name,
    city: input.cityName,
    category: input.categoryName,
    websiteStatus: input.websiteStatus,
    websiteUrl: input.websiteUrl,
    hasInstagram: Boolean(input.instagramUrl),
    hasFacebook: Boolean(input.facebookUrl),
    hasWhatsapp: Boolean(input.whatsappE164),
    detectedTech: input.techStack.map((t) => t.name),
    auditMetrics: {
      performanceScore: input.auditReport.performanceScore,
      isHttps: input.auditReport.isHttps,
      ttfbMs: input.auditReport.ttfbMs,
      totalLoadMs: input.auditReport.totalLoadMs,
      hasViewportMeta: input.auditReport.hasViewportMeta,
      mobileOverflowDetected: input.auditReport.mobileOverflowDetected,
      hasWhatsappWidget: input.auditReport.hasWhatsappWidget,
      detectedIssues: input.auditReport.detectedIssues
    },
    baselineFinancialAssessment: {
      tier: baseline.financialTier,
      score: baseline.financialScore,
      reasoning: baseline.financialReasoning
    },
    publicHomepageSnippet: sanitizePublicText(input.sanitizedPageSnippet, 1200)
  };

  return `You are a Moroccan digital agency B2B strategist analyzing a local Moroccan business prospect.
Analyze ONLY the observed telemetry below and return strict JSON matching this schema:
{
  "summaryAr": "Short 1-2 sentence summary in clear Arabic/Moroccan business style",
  "weaknesses": ["Concrete weakness 1 in Arabic", "Concrete weakness 2 in Arabic"],
  "opportunities": ["High-ROI improvement 1 in Arabic", "Improvement 2 in Arabic"],
  "financialTier": "A" | "B" | "C",
  "financialScore": integer 0-100,
  "financialReasoning": "Brief explanation in Arabic",
  "recommendedPitchAngle": "Specific outreach angle in Arabic"
}

Business telemetry:
${JSON.stringify(payload, null, 2)}`;
}

function extractJsonBlock(rawText: string): string {
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = rawText.indexOf("{");
  const lastBrace = rawText.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return rawText.slice(firstBrace, lastBrace + 1);
  }
  return rawText.trim();
}

export async function analyzeLeadWithAi(input: AnalyzeLeadInput): Promise<AiAnalysisResult> {
  const env = getAppEnv();
  const baseline = buildRuleBasedAnalysis(input);

  if (env.activeAiProvider === "rule_based") {
    return baseline;
  }

  const prompt = buildAnalysisPrompt(input, baseline);

  try {
    if (env.activeAiProvider === "gemini" && env.GEMINI_API_KEY) {
      const { GoogleGenAI } = await import("@google/genai");
      const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          temperature: 0.3
        }
      });

      const raw = response.text ?? "";
      const parsed = AiResponsePayloadSchema.safeParse(
        JSON.parse(extractJsonBlock(raw)) as unknown
      );
      if (parsed.success) {
        return {
          provider: "gemini",
          ...parsed.data
        };
      }
      return baseline;
    }

    if (env.activeAiProvider === "openai" && (env.OPENAI_API_KEY || env.OPENAI_BASE_URL)) {
      const { default: OpenAI } = await import("openai");
      const client = new OpenAI({
        apiKey: env.OPENAI_API_KEY || "ollama",
        baseURL: env.OPENAI_BASE_URL || undefined
      });

      const completion = await client.chat.completions.create({
        model: env.OPENAI_MODEL,
        temperature: 0.3,
        messages: [
          {
            role: "system",
            content:
              "You output only valid JSON. Never fabricate metrics not present in the input telemetry."
          },
          { role: "user", content: prompt }
        ]
      });

      const raw = completion.choices[0]?.message?.content ?? "";
      const parsed = AiResponsePayloadSchema.safeParse(
        JSON.parse(extractJsonBlock(raw)) as unknown
      );
      if (parsed.success) {
        return {
          provider: "openai",
          ...parsed.data
        };
      }
    }
  } catch {
    // Graceful degradation: AI outage or quota limit never interrupts the pipeline
    return baseline;
  }

  return baseline;
}
