import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getDashboardMetrics,
  getMarketAnalytics,
  getOutreachPaceStats,
  listLeads,
  upsertLead
} from "@/lib/db/repository";
import { findBusinessCategory, findMoroccanCity } from "@/lib/morocco/catalog";
import { analyzeSingleLeadById } from "@/lib/pipeline/scrape-runner";
import {
  DATA_COMPLETENESS_LEVELS,
  DOMAIN_AGE_BUCKETS,
  FINANCIAL_TIERS,
  LEAD_SORT_MODES,
  LEAD_VIEW_TABS,
  OUTREACH_STATUSES,
  SERVICE_OPPORTUNITY_CODES,
  WEBSITE_STATUSES,
  type DataCompletenessLevel,
  type DomainAgeBucket,
  type FinancialTier,
  type LeadSortMode,
  type LeadViewTab,
  type OutreachStatus,
  type ServiceOpportunityCode,
  type WebsiteStatus
} from "@/lib/types/lead";

const CreateManualLeadSchema = z.object({
  name: z.string().min(2).max(140),
  citySlug: z.string().min(1),
  categorySlug: z.string().min(1),
  phoneRaw: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  websiteUrl: z.string().optional(),
  instagramUrl: z.string().optional(),
  facebookUrl: z.string().optional(),
  analyzeNow: z.boolean().optional().default(true)
});

function parseEnumParam<T extends readonly string[]>(
  value: string | null,
  allowed: T
): T[number] | undefined {
  if (!value || value === "all") return undefined;
  return (allowed as readonly string[]).includes(value) ? (value as T[number]) : undefined;
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const rawViewTab = sp.get("viewTab");
  const viewTab: LeadViewTab =
    rawViewTab && (LEAD_VIEW_TABS as readonly string[]).includes(rawViewTab)
      ? (rawViewTab as LeadViewTab)
      : "all";
  const rawRunId = sp.get("runId");
  const runId =
    rawRunId && Number.isInteger(Number(rawRunId)) && Number(rawRunId) > 0
      ? Number(rawRunId)
      : undefined;
  const citySlug = sp.get("citySlug") ?? undefined;
  const neighborhood = sp.get("neighborhood") ?? undefined;
  const categorySlug = sp.get("categorySlug") ?? undefined;
  const websiteStatus = parseEnumParam<typeof WEBSITE_STATUSES>(
    sp.get("websiteStatus"),
    WEBSITE_STATUSES
  ) as WebsiteStatus | undefined;
  const financialTier = parseEnumParam<typeof FINANCIAL_TIERS>(
    sp.get("financialTier"),
    FINANCIAL_TIERS
  ) as FinancialTier | undefined;
  const outreachStatus = parseEnumParam<typeof OUTREACH_STATUSES>(
    sp.get("outreachStatus"),
    OUTREACH_STATUSES
  ) as OutreachStatus | undefined;
  const hasWhatsappOnly = sp.get("hasWhatsappOnly") === "true";
  const hasEmailOnly = sp.get("hasEmailOnly") === "true";
  const hasContactOnly = sp.get("hasContactOnly") === "true";
  const hasAdPixelsOnly = sp.get("hasAdPixelsOnly") === "true";
  const mxValidOnly = sp.get("mxValidOnly") === "true";
  const domainAgeBucket = parseEnumParam<typeof DOMAIN_AGE_BUCKETS>(
    sp.get("domainAgeBucket"),
    DOMAIN_AGE_BUCKETS
  ) as DomainAgeBucket | undefined;
  const expiringDomainOnly = sp.get("expiringDomainOnly") === "true";
  const abandonedOnly = sp.get("abandonedOnly") === "true";
  const dueFollowUpOnly = sp.get("dueFollowUpOnly") === "true";
  const opportunityCode = parseEnumParam<typeof SERVICE_OPPORTUNITY_CODES>(
    sp.get("opportunityCode"),
    SERVICE_OPPORTUNITY_CODES
  ) as ServiceOpportunityCode | undefined;
  const completeness = parseEnumParam<typeof DATA_COMPLETENESS_LEVELS>(
    sp.get("completeness"),
    DATA_COMPLETENESS_LEVELS
  ) as DataCompletenessLevel | undefined;
  const emailProvider = sp.get("emailProvider") ?? undefined;
  const sortBy = parseEnumParam<typeof LEAD_SORT_MODES>(
    sp.get("sortBy"),
    LEAD_SORT_MODES
  ) as LeadSortMode | undefined;
  const search = sp.get("search") ?? undefined;
  const limit = Number(sp.get("limit") ?? 300);

  const leads = listLeads({
    viewTab,
    runId,
    citySlug,
    neighborhood,
    categorySlug,
    websiteStatus,
    financialTier,
    outreachStatus,
    domainAgeBucket,
    expiringDomainOnly,
    abandonedOnly,
    hasWhatsappOnly,
    hasEmailOnly,
    hasContactOnly,
    hasAdPixelsOnly,
    mxValidOnly,
    dueFollowUpOnly,
    opportunityCode,
    completeness,
    emailProvider,
    sortBy,
    search,
    limit: Number.isFinite(limit) ? limit : 300
  });

  const metrics = getDashboardMetrics();
  const analytics = getMarketAnalytics();
  const paceStats = getOutreachPaceStats();

  return NextResponse.json({
    leads,
    metrics,
    analytics,
    paceStats
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as unknown;
    const parsed = CreateManualLeadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "بيانات غير صالحة", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const city = findMoroccanCity(parsed.data.citySlug);
    const category = findBusinessCategory(parsed.data.categorySlug);

    const upsertRes = upsertLead({
      name: parsed.data.name,
      citySlug: city?.slug ?? parsed.data.citySlug,
      cityName: city?.nameFr ?? parsed.data.citySlug,
      categorySlug: category?.slug ?? parsed.data.categorySlug,
      categoryName: category?.nameFr ?? parsed.data.categorySlug,
      phoneRaw: parsed.data.phoneRaw || null,
      email: parsed.data.email || null,
      websiteUrl: parsed.data.websiteUrl || null,
      instagramUrl: parsed.data.instagramUrl || null,
      facebookUrl: parsed.data.facebookUrl || null,
      source: "manual"
    });

    if (upsertRes.blacklisted) {
      return NextResponse.json(
        { error: "هذه الشركة موجودة في قائمة الاستبعاد الدائمة (Blacklist)." },
        { status: 409 }
      );
    }

    let finalLead = upsertRes.lead;
    if (parsed.data.analyzeNow) {
      finalLead =
        (await analyzeSingleLeadById(upsertRes.lead.id, {
          enrichMissing: true,
          verifyMx: true
        })) ?? upsertRes.lead;
    }

    return NextResponse.json({
      lead: finalLead,
      deduplicated: upsertRes.deduplicated
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save lead" },
      { status: 500 }
    );
  }
}
