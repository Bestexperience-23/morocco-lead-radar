import "server-only";
import { analyzeLeadWithAi } from "@/lib/analyzer/ai-analyzer";
import { inspectDomainIntelligence } from "@/lib/analyzer/domain-intel";
import { inspectEmailInfrastructure } from "@/lib/analyzer/email-verifier";
import { enrichMissingLeadContacts } from "@/lib/analyzer/enricher";
import { recommendOfferForLead } from "@/lib/analyzer/offer-recommender";
import { detectServiceOpportunities } from "@/lib/analyzer/opportunity-detector";
import { auditCompanyWebsite } from "@/lib/analyzer/site-auditor";
import { extractAdPixels } from "@/lib/analyzer/tech-detector";
import {
  scrapePublicDirectoryUrls,
  searchGooglePlacesMorocco
} from "@/lib/connectors/directory-scraper";
import { searchMoroccanDirectories } from "@/lib/connectors/morocco-directories";
import { searchOpenStreetMapMorocco } from "@/lib/connectors/overpass";
import {
  computeCompetitorBenchmark,
  createScrapeRun,
  finishScrapeRun,
  getLeadById,
  listLeads,
  setLeadBlacklistState,
  updateLeadAnalysis,
  updateLeadOutreach,
  upsertLead
} from "@/lib/db/repository";
import { autoSaveExcelExport } from "@/lib/export/excel";
import { syncLeadsToGoogleSheets } from "@/lib/export/google-sheets";
import { checkSocialPresence } from "@/lib/extractors/social-checker";
import { generatePersonalizedOutreachMessage } from "@/lib/outreach/message-generator";
import type { CreateLeadInput, LeadRecord, ScrapeRunRecord } from "@/lib/types/lead";

export type ScrapeSourceName =
  | "morocco_directories"
  | "openstreetmap"
  | "google_places"
  | "directory_urls";

export interface RunScrapeJobInput {
  readonly citySlug: string;
  readonly neighborhood?: string;
  readonly categorySlug: string;
  readonly keyword?: string;
  readonly sources: readonly ScrapeSourceName[];
  readonly directoryUrls?: readonly string[];
  readonly targetCount?: number;
  readonly enrichMissingContacts?: boolean;
  readonly verifyEmailMxEnabled?: boolean;
  readonly skipWithoutContact?: boolean;
  readonly autoGenerateOutreach?: boolean;
  readonly autoExportExcel?: boolean;
  readonly autoSyncSheets?: boolean;
}

export interface RunScrapeJobResult {
  readonly run: ScrapeRunRecord;
  readonly exportPath: string | null;
  readonly sheetsMessage: string | null;
}

export async function analyzeSingleLeadById(
  leadId: number,
  options?: {
    readonly enrichMissing?: boolean;
    readonly verifyMx?: boolean;
  }
): Promise<LeadRecord | null> {
  const lead = getLeadById(leadId);
  if (!lead) return null;

  let effectiveWebsiteUrl = lead.websiteUrl;
  let enrichedOwnerName: string | null = lead.ownerName;
  let enrichedWhatsapp: string | null = lead.whatsappE164;
  let enrichedEmail: string | null = lead.email;
  let enrichedInstagram: string | null = lead.instagramUrl;
  let enrichedFacebook: string | null = lead.facebookUrl;

  if (
    options?.enrichMissing &&
    (!effectiveWebsiteUrl || !enrichedEmail || !enrichedWhatsapp || !enrichedOwnerName)
  ) {
    const enrichment = await enrichMissingLeadContacts({
      name: lead.name,
      ownerName: enrichedOwnerName,
      citySlug: lead.citySlug,
      cityName: lead.cityName,
      websiteUrl: effectiveWebsiteUrl,
      whatsappE164: enrichedWhatsapp,
      email: enrichedEmail
    });

    enrichedOwnerName = enrichedOwnerName ?? enrichment.ownerName;
    effectiveWebsiteUrl = effectiveWebsiteUrl ?? enrichment.websiteUrl;
    enrichedWhatsapp = enrichedWhatsapp ?? enrichment.whatsappRaw;
    enrichedEmail = enrichedEmail ?? enrichment.email;
    enrichedInstagram = enrichedInstagram ?? enrichment.instagramUrl;
    enrichedFacebook = enrichedFacebook ?? enrichment.facebookUrl;
  }

  const audit = await auditCompanyWebsite(effectiveWebsiteUrl);
  const discoveredOwnerName = enrichedOwnerName ?? audit.ownerName ?? null;
  const discoveredInstagram = enrichedInstagram ?? audit.contacts?.instagramUrl ?? null;
  const discoveredFacebook = enrichedFacebook ?? audit.contacts?.facebookUrl ?? null;
  const discoveredWhatsapp =
    enrichedWhatsapp ?? audit.contacts?.bestWhatsapp?.e164 ?? null;
  const discoveredEmail = enrichedEmail ?? audit.contacts?.emails[0] ?? null;

  const adPixels = extractAdPixels(audit.techStack);

  const [socialPresence, emailInfra, domainIntel] = await Promise.all([
    checkSocialPresence({
      instagramUrl: discoveredInstagram,
      facebookUrl: discoveredFacebook
    }),
    options?.verifyMx === false
      ? Promise.resolve({ valid: null, provider: null })
      : inspectEmailInfrastructure(discoveredEmail),
    inspectDomainIntelligence(
      effectiveWebsiteUrl,
      audit.copyrightYear,
      audit.websiteStatus !== "good"
    )
  ]);
  const emailMxValid = emailInfra.valid;
  const emailProvider = emailInfra.provider;

  // Append actionable domain/SSL/abandoned insights into audit issues
  const mergedIssues = [...audit.auditReport.detectedIssues];
  if (domainIntel?.expiringSoon && domainIntel.daysUntilExpiry !== null) {
    mergedIssues.unshift(
      domainIntel.daysUntilExpiry <= 0
        ? `الدومين (${domainIntel.rootDomain}) منتهي الصلاحية ويحتاج لتجديد فوري.`
        : `الدومين (${domainIntel.rootDomain}) سينتهي خلال ${domainIntel.daysUntilExpiry} يوماً.`
    );
  }
  if (domainIntel?.sslValid === false || domainIntel?.sslExpiringSoon) {
    mergedIssues.unshift(
      domainIntel.sslValid === false
        ? "شهادة الأمان SSL غير صالحة أو منتهية الصلاحية."
        : `شهادة SSL قريبة من الانتهاء (متبقي ${domainIntel.sslDaysRemaining ?? 0} يوم).`
    );
  }
  if (domainIntel?.isAbandonedSite && domainIntel.copyrightYear) {
    mergedIssues.push(
      `الموقع يبدو مهجوراً تقنياً (آخر تحديث ظاهر منذ ${domainIntel.copyrightYear} مع ضعف الأداء).`
    );
  }

  const enrichedAuditReport = {
    ...audit.auditReport,
    detectedIssues: mergedIssues
  };

  const ai = await analyzeLeadWithAi({
    name: lead.name,
    citySlug: lead.citySlug,
    cityName: lead.cityName,
    neighborhood: lead.neighborhood,
    address: lead.address,
    ratingValue: lead.ratingValue,
    ratingCount: lead.ratingCount,
    categorySlug: lead.categorySlug,
    categoryName: lead.categoryName,
    websiteUrl: effectiveWebsiteUrl,
    domain: domainIntel?.rootDomain ?? lead.domain,
    domainIntel,
    websiteStatus: audit.websiteStatus,
    email: discoveredEmail,
    emailProvider,
    whatsappE164: discoveredWhatsapp,
    instagramUrl: discoveredInstagram,
    facebookUrl: discoveredFacebook,
    techStack: audit.techStack,
    auditReport: enrichedAuditReport,
    sanitizedPageSnippet: audit.sanitizedTextSnippet
  });

  const serviceOpportunities = detectServiceOpportunities({
    categorySlug: lead.categorySlug,
    categoryName: lead.categoryName,
    websiteStatus: audit.websiteStatus,
    techStack: audit.techStack,
    adPixels,
    featureSignals: audit.featureSignals
  });

  const competitorBenchmark = computeCompetitorBenchmark(lead);

  const recommendedOffer = recommendOfferForLead({
    financialTier: ai.financialTier,
    websiteStatus: audit.websiteStatus,
    adPixels,
    categoryName: lead.categoryName,
    categorySlug: lead.categorySlug,
    opportunities: serviceOpportunities
  });

  const isHotLead = Boolean(
    domainIntel?.expiringSoon ||
      domainIntel?.sslValid === false ||
      domainIntel?.sslExpiringSoon ||
      domainIntel?.isAbandonedSite ||
      (adPixels.length > 0 && audit.websiteStatus !== "good") ||
      (ai.financialTier === "A" && audit.websiteStatus !== "good") ||
      ((lead.ratingCount ?? 0) >= 15 && audit.websiteStatus === "none")
  );

  return updateLeadAnalysis(lead.id, {
    websiteStatus: audit.websiteStatus,
    techStack: audit.techStack,
    adPixels,
    serviceOpportunities,
    competitorBenchmark,
    domainIntel,
    isHotLead,
    auditReport: enrichedAuditReport,
    aiAnalysis: ai,
    recommendedOffer,
    financialTier: ai.financialTier,
    financialScore: ai.financialScore,
    socialPresence,
    emailMxValid,
    emailProvider,
    openingHours: audit.openingHours,
    priceRange: audit.priceRange,
    discoveredOwnerName,
    discoveredWebsiteUrl: effectiveWebsiteUrl,
    discoveredWhatsappRaw: discoveredWhatsapp,
    discoveredEmail,
    discoveredInstagramUrl: discoveredInstagram,
    discoveredFacebookUrl: discoveredFacebook
  });
}

function ingestCandidates(
  candidates: readonly CreateLeadInput[],
  runId: number,
  leadsToAnalyzeIds: Set<number>
): { created: number; deduplicated: number; blacklisted: number } {
  let created = 0;
  let deduplicated = 0;
  let blacklisted = 0;

  for (const candidate of candidates) {
    const res = upsertLead(candidate, undefined, runId);
    if (res.blacklisted) {
      blacklisted += 1;
      continue;
    }
    if (res.deduplicated) {
      deduplicated += 1;
      if (!res.lead.auditReport) {
        leadsToAnalyzeIds.add(res.lead.id);
      }
    } else {
      created += 1;
      leadsToAnalyzeIds.add(res.lead.id);
    }
  }

  return { created, deduplicated, blacklisted };
}

export async function runScrapeAndAnalyzeJob(
  input: RunScrapeJobInput
): Promise<RunScrapeJobResult> {
  const targetCount = Math.min(Math.max(input.targetCount ?? 30, 1), 500);
  const run = createScrapeRun({
    citySlug: input.citySlug,
    neighborhood: input.neighborhood ?? null,
    categorySlug: input.categorySlug,
    keywords: input.keyword ?? null,
    sourcesUsed: input.sources
  });

  const logs: string[] = [];
  let discoveredCount = 0;
  let createdCount = 0;
  let deduplicatedCount = 0;
  let blacklistedSkipped = 0;
  let analyzedCount = 0;
  let errorCount = 0;

  const leadsToAnalyzeIds = new Set<number>();

  try {
    if (input.sources.includes("morocco_directories")) {
      const dirRes = await searchMoroccanDirectories({
        citySlug: input.citySlug,
        neighborhood: input.neighborhood,
        categorySlug: input.categorySlug,
        keyword: input.keyword,
        targetCount
      });
      logs.push(...dirRes.logs);
      errorCount += dirRes.errors;

      const slice = dirRes.leads.slice(0, targetCount);
      discoveredCount += slice.length;
      const counts = ingestCandidates(slice, run.id, leadsToAnalyzeIds);
      createdCount += counts.created;
      deduplicatedCount += counts.deduplicated;
      blacklistedSkipped += counts.blacklisted;
    }

    if (input.sources.includes("openstreetmap") && discoveredCount < targetCount) {
      const remaining = Math.max(targetCount - discoveredCount, 15);
      const osmResult = await searchOpenStreetMapMorocco({
        citySlug: input.citySlug,
        neighborhood: input.neighborhood,
        categorySlug: input.categorySlug,
        keyword: input.keyword,
        maxResultsPerCity: remaining
      });
      logs.push(...osmResult.logs);
      errorCount += osmResult.errors;

      const slice = osmResult.leads.slice(0, Math.max(targetCount - discoveredCount, remaining));
      discoveredCount += slice.length;
      const counts = ingestCandidates(slice, run.id, leadsToAnalyzeIds);
      createdCount += counts.created;
      deduplicatedCount += counts.deduplicated;
      blacklistedSkipped += counts.blacklisted;
    }

    if (input.sources.includes("google_places") && discoveredCount < targetCount) {
      const gpResult = await searchGooglePlacesMorocco({
        citySlug: input.citySlug,
        categorySlug: input.categorySlug,
        keyword: input.keyword
      });
      logs.push(...gpResult.logs);
      errorCount += gpResult.errors;
      discoveredCount += gpResult.leads.length;

      const counts = ingestCandidates(gpResult.leads, run.id, leadsToAnalyzeIds);
      createdCount += counts.created;
      deduplicatedCount += counts.deduplicated;
      blacklistedSkipped += counts.blacklisted;
    }

    if (
      input.sources.includes("directory_urls") &&
      input.directoryUrls &&
      input.directoryUrls.length > 0
    ) {
      const customDirResult = await scrapePublicDirectoryUrls({
        urls: input.directoryUrls,
        citySlug: input.citySlug === "all" ? "casablanca" : input.citySlug,
        categorySlug: input.categorySlug === "all" ? "restaurants" : input.categorySlug
      });
      logs.push(...customDirResult.logs);
      errorCount += customDirResult.errors;
      discoveredCount += customDirResult.leads.length;

      const counts = ingestCandidates(customDirResult.leads, run.id, leadsToAnalyzeIds);
      createdCount += counts.created;
      deduplicatedCount += counts.deduplicated;
      blacklistedSkipped += counts.blacklisted;
    }

    if (blacklistedSkipped > 0) {
      logs.push(`Skipped ${blacklistedSkipped} blacklisted company record(s)`);
    }

    const analyzeCap = Math.min(Math.max(targetCount, 1), 150);
    const candidateLeads = Array.from(leadsToAnalyzeIds)
      .map((id) => getLeadById(id))
      .filter((l): l is LeadRecord => l !== null)
      .sort((a, b) => {
        const scoreA = (a.websiteUrl ? 4 : 0) + (a.whatsappE164 ? 2 : 0) + (a.phoneE164 ? 1 : 0);
        const scoreB = (b.websiteUrl ? 4 : 0) + (b.whatsappE164 ? 2 : 0) + (b.phoneE164 ? 1 : 0);
        return scoreB - scoreA;
      })
      .slice(0, analyzeCap);

    for (const candidate of candidateLeads) {
      try {
        const analyzed = await analyzeSingleLeadById(candidate.id, {
          enrichMissing: input.enrichMissingContacts !== false,
          verifyMx: input.verifyEmailMxEnabled !== false
        });
        if (analyzed) {
          analyzedCount += 1;
          if (input.skipWithoutContact && !analyzed.whatsappE164 && !analyzed.email) {
            setLeadBlacklistState(analyzed.id, false);
            updateLeadOutreach(analyzed.id, { outreachStatus: "ignored" });
            continue;
          }
          if (input.autoGenerateOutreach && (analyzed.whatsappE164 || analyzed.email)) {
            const draft = await generatePersonalizedOutreachMessage(analyzed, "darija");
            updateLeadOutreach(analyzed.id, { generatedMessage: draft.message });
          }
        }
      } catch (err) {
        errorCount += 1;
        logs.push(
          `Analysis error on lead #${candidate.id}: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }

    let exportPath: string | null = null;
    let sheetsMessage: string | null = null;

    const allLeads = listLeads({ limit: 500 });
    if (input.autoExportExcel !== false && allLeads.length > 0) {
      exportPath = await autoSaveExcelExport(allLeads);
      logs.push(`Auto-exported ${allLeads.length} leads to ${exportPath}`);
    }

    if (input.autoSyncSheets && allLeads.length > 0) {
      const sheetsResult = await syncLeadsToGoogleSheets(allLeads);
      sheetsMessage = sheetsResult.message;
      logs.push(sheetsResult.message);
    }

    const finished = finishScrapeRun(run.id, {
      status: discoveredCount === 0 && errorCount > 0 ? "failed" : "completed",
      discoveredCount,
      createdCount,
      deduplicatedCount,
      analyzedCount,
      errorCount,
      logMessages: logs
    });

    return {
      run: finished,
      exportPath,
      sheetsMessage
    };
  } catch (err) {
    errorCount += 1;
    logs.push(`Fatal job error: ${err instanceof Error ? err.message : String(err)}`);
    const failed = finishScrapeRun(run.id, {
      status: "failed",
      discoveredCount,
      createdCount,
      deduplicatedCount,
      analyzedCount,
      errorCount,
      logMessages: logs
    });
    return {
      run: failed,
      exportPath: null,
      sheetsMessage: null
    };
  }
}
