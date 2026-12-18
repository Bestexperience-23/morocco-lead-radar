import { NextRequest, NextResponse } from "next/server";
import { listLeads } from "@/lib/db/repository";
import { buildLeadsExcelBuffer } from "@/lib/export/excel";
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
  const rawWs = sp.get("websiteStatus");
  const websiteStatus =
    rawWs && (WEBSITE_STATUSES as readonly string[]).includes(rawWs)
      ? (rawWs as WebsiteStatus)
      : undefined;
  const rawTier = sp.get("financialTier");
  const financialTier =
    rawTier && (FINANCIAL_TIERS as readonly string[]).includes(rawTier)
      ? (rawTier as FinancialTier)
      : undefined;
  const rawOutreach = sp.get("outreachStatus");
  const outreachStatus =
    rawOutreach && (OUTREACH_STATUSES as readonly string[]).includes(rawOutreach)
      ? (rawOutreach as OutreachStatus)
      : undefined;
  const hasWhatsappOnly = sp.get("hasWhatsappOnly") === "true";
  const hasEmailOnly = sp.get("hasEmailOnly") === "true";
  const hasContactOnly = sp.get("hasContactOnly") === "true";
  const hasAdPixelsOnly = sp.get("hasAdPixelsOnly") === "true";
  const rawAge = sp.get("domainAgeBucket");
  const domainAgeBucket =
    rawAge && (DOMAIN_AGE_BUCKETS as readonly string[]).includes(rawAge)
      ? (rawAge as DomainAgeBucket)
      : undefined;
  const expiringDomainOnly = sp.get("expiringDomainOnly") === "true";
  const abandonedOnly = sp.get("abandonedOnly") === "true";
  const dueFollowUpOnly = sp.get("dueFollowUpOnly") === "true";
  const rawOpp = sp.get("opportunityCode");
  const opportunityCode =
    rawOpp && (SERVICE_OPPORTUNITY_CODES as readonly string[]).includes(rawOpp)
      ? (rawOpp as ServiceOpportunityCode)
      : undefined;
  const rawComp = sp.get("completeness");
  const completeness =
    rawComp && (DATA_COMPLETENESS_LEVELS as readonly string[]).includes(rawComp)
      ? (rawComp as DataCompletenessLevel)
      : undefined;
  const emailProvider = sp.get("emailProvider") ?? undefined;
  const rawSort = sp.get("sortBy");
  const sortBy =
    rawSort && (LEAD_SORT_MODES as readonly string[]).includes(rawSort)
      ? (rawSort as LeadSortMode)
      : undefined;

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
    dueFollowUpOnly,
    opportunityCode,
    completeness,
    emailProvider,
    sortBy,
    limit: 500
  });

  const buffer = await buildLeadsExcelBuffer(leads);
  const dateStamp = new Date().toISOString().slice(0, 10);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="morocco-leads-${dateStamp}.xlsx"`
    }
  });
}
