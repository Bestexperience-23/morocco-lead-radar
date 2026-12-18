import {
  formatCompetitorFomoSentence,
  humanizeAuditWeakness,
  summarizeExecutivePitchSolutions
} from "@/lib/analyzer/opportunity-detector";
import { applyWhatsappSpintax, polishOutreachMessage } from "@/lib/outreach/spintax";
import type { LeadRecord } from "@/lib/types/lead";

export function renderMessageTemplate(
  templateBody: string,
  lead: LeadRecord,
  options?: { readonly spinSeed?: number | string }
): string {
  const rawWeakness =
    lead.aiAnalysis?.weaknesses[0] ?? lead.auditReport?.detectedIssues[0];
  const firstWeakness = humanizeAuditWeakness(rawWeakness, "darija");

  const expiryDays =
    lead.domainIntel?.daysUntilExpiry !== null &&
    lead.domainIntel?.daysUntilExpiry !== undefined
      ? String(lead.domainIntel.daysUntilExpiry)
      : "قريباً";

  const domainText = lead.domain ?? lead.websiteUrl ?? "موقعكم";
  const locationCity = lead.neighborhood
    ? `${lead.neighborhood} - ${lead.cityName}`
    : lead.cityName;

  const ownerFallback =
    lead.ownerName ??
    (lead.categorySlug === "dentists" ||
    lead.categorySlug === "clinics" ||
    lead.categorySlug === "veterinary"
      ? `دكتور، فريق ${lead.name}`
      : `فريق ${lead.name}`);

  const competitorsStat = formatCompetitorFomoSentence(lead.competitorBenchmark, "darija");
  const missingTools = summarizeExecutivePitchSolutions({
    categorySlug: lead.categorySlug,
    websiteStatus: lead.websiteStatus,
    opportunities: lead.serviceOpportunities,
    lang: "darija"
  });

  const interpolated = templateBody
    .replaceAll("{{owner}}", ownerFallback)
    .replaceAll("{{name}}", lead.name)
    .replaceAll("{{city}}", locationCity)
    .replaceAll("{{neighborhood}}", lead.neighborhood ?? lead.cityName)
    .replaceAll("{{category}}", lead.categoryName)
    .replaceAll("{{domain}}", domainText)
    .replaceAll("{{weakness}}", firstWeakness)
    .replaceAll("{{expiry_days}}", expiryDays)
    .replaceAll("{{competitors_stat}}", competitorsStat)
    .replaceAll("{{missing_tools}}", missingTools);

  return polishOutreachMessage(applyWhatsappSpintax(interpolated, options?.spinSeed ?? lead.id));
}
