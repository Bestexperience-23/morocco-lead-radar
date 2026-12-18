import { z } from "zod";

export const WEBSITE_STATUSES = ["unknown", "none", "weak", "good", "unreachable"] as const;
export type WebsiteStatus = (typeof WEBSITE_STATUSES)[number];

export const FINANCIAL_TIERS = ["A", "B", "C"] as const;
export type FinancialTier = (typeof FINANCIAL_TIERS)[number];

export const OUTREACH_STATUSES = [
  "new",
  "ready",
  "contacted",
  "replied",
  "meeting",
  "won",
  "ignored"
] as const;
export type OutreachStatus = (typeof OUTREACH_STATUSES)[number];

export const LEAD_VIEW_TABS = [
  "all",
  "hot",
  "fresh",
  "duplicates",
  "starred",
  "blacklisted"
] as const;
export type LeadViewTab = (typeof LEAD_VIEW_TABS)[number];

export const DOMAIN_AGE_BUCKETS = ["new", "established", "veteran", "unknown"] as const;
export type DomainAgeBucket = (typeof DOMAIN_AGE_BUCKETS)[number];

export const DATA_COMPLETENESS_LEVELS = [
  "complete",
  "whatsapp_only",
  "social_only",
  "incomplete"
] as const;
export type DataCompletenessLevel = (typeof DATA_COMPLETENESS_LEVELS)[number];

export const LEAD_SORT_MODES = [
  "priority",
  "rating_desc",
  "expiring_asc",
  "financial_desc",
  "newest"
] as const;
export type LeadSortMode = (typeof LEAD_SORT_MODES)[number];

export const SERVICE_OPPORTUNITY_CODES = [
  "website_build",
  "website_redesign",
  "qr_digital_menu",
  "ai_chatbot",
  "confirmation_agent",
  "paid_ads_tracking"
] as const;
export type ServiceOpportunityCode = (typeof SERVICE_OPPORTUNITY_CODES)[number];

export const ServiceOpportunitySchema = z.object({
  code: z.enum(SERVICE_OPPORTUNITY_CODES),
  labelAr: z.string(),
  reasonAr: z.string(),
  priority: z.enum(["high", "medium"])
});
export type ServiceOpportunity = z.infer<typeof ServiceOpportunitySchema>;

export const CompetitorBenchmarkSchema = z.object({
  scopeLabel: z.string(),
  totalPeers: z.number().int().min(0),
  withWebsiteCount: z.number().int().min(0),
  withWebsitePct: z.number().int().min(0).max(100),
  runningAdsCount: z.number().int().min(0),
  sampleCompetitors: z.array(z.string())
});
export type CompetitorBenchmark = z.infer<typeof CompetitorBenchmarkSchema>;

export const DomainIntelSchema = z.object({
  checkedAt: z.string(),
  rootDomain: z.string(),
  createdAt: z.string().nullable(),
  expiresAt: z.string().nullable(),
  ageYears: z.number().nullable(),
  ageBucket: z.enum(DOMAIN_AGE_BUCKETS),
  daysUntilExpiry: z.number().int().nullable(),
  expiringSoon: z.boolean(),
  registrar: z.string().nullable(),
  sslExpiresAt: z.string().nullable(),
  sslDaysRemaining: z.number().int().nullable(),
  sslValid: z.boolean().nullable(),
  sslExpiringSoon: z.boolean(),
  sslIssuer: z.string().nullable(),
  copyrightYear: z.number().int().nullable(),
  isAbandonedSite: z.boolean()
});
export type DomainIntel = z.infer<typeof DomainIntelSchema>;

export const TechMatchSchema = z.object({
  name: z.string(),
  category: z.enum(["cms", "ecommerce", "framework", "builder", "analytics", "cdn", "other"]),
  confidence: z.enum(["high", "medium"]),
  evidence: z.string()
});
export type TechMatch = z.infer<typeof TechMatchSchema>;

export const SocialPresenceSchema = z.object({
  instagramUrl: z.string().nullable(),
  instagramReachable: z.boolean().nullable(),
  instagramTitle: z.string().nullable(),
  facebookUrl: z.string().nullable(),
  facebookReachable: z.boolean().nullable(),
  facebookTitle: z.string().nullable()
});
export type SocialPresence = z.infer<typeof SocialPresenceSchema>;

export const WebsiteAuditReportSchema = z.object({
  checkedAt: z.string(),
  finalUrl: z.string().nullable(),
  httpStatus: z.number().int().nullable(),
  isHttps: z.boolean(),
  ttfbMs: z.number().nullable(),
  totalLoadMs: z.number().nullable(),
  htmlBytes: z.number().int().nullable(),
  hasViewportMeta: z.boolean(),
  mobileOverflowDetected: z.boolean().nullable(),
  title: z.string().nullable(),
  metaDescription: z.string().nullable(),
  hasH1: z.boolean(),
  hasFavicon: z.boolean(),
  hasWhatsappWidget: z.boolean(),
  hasContactForm: z.boolean(),
  detectedIssues: z.array(z.string()),
  performanceScore: z.number().int().min(0).max(100),
  auditMethod: z.enum(["http", "playwright", "none"])
});
export type WebsiteAuditReport = z.infer<typeof WebsiteAuditReportSchema>;

export const AiAnalysisResultSchema = z.object({
  provider: z.enum(["gemini", "openai", "rule_based"]),
  summaryAr: z.string(),
  weaknesses: z.array(z.string()),
  opportunities: z.array(z.string()),
  financialTier: z.enum(FINANCIAL_TIERS),
  financialScore: z.number().int().min(0).max(100),
  financialReasoning: z.string(),
  recommendedPitchAngle: z.string()
});
export type AiAnalysisResult = z.infer<typeof AiAnalysisResultSchema>;

export const RecommendedOfferSchema = z.object({
  budgetSegment: z.enum(["high", "medium", "low"]),
  packageName: z.string(),
  priceRangeMad: z.string(),
  deliverables: z.array(z.string())
});
export type RecommendedOffer = z.infer<typeof RecommendedOfferSchema>;

export interface LeadRecord {
  readonly id: number;
  readonly dedupeKey: string;
  readonly name: string;
  readonly ownerName: string | null;
  readonly citySlug: string;
  readonly cityName: string;
  readonly neighborhood: string | null;
  readonly categorySlug: string;
  readonly categoryName: string;
  readonly address: string | null;
  readonly ratingValue: number | null;
  readonly ratingCount: number | null;
  readonly phoneRaw: string | null;
  readonly phoneE164: string | null;
  readonly whatsappE164: string | null;
  readonly whatsappUrl: string | null;
  readonly email: string | null;
  readonly emailMxValid: boolean | null;
  readonly emailProvider: string | null;
  readonly openingHours: string | null;
  readonly priceRange: string | null;
  readonly completenessLevel: DataCompletenessLevel;
  readonly websiteUrl: string | null;
  readonly domain: string | null;
  readonly domainIntel: DomainIntel | null;
  readonly domainAgeBucket: DomainAgeBucket;
  readonly domainDaysToExpiry: number | null;
  readonly isAbandonedSite: boolean;
  readonly isHotLead: boolean;
  readonly instagramUrl: string | null;
  readonly facebookUrl: string | null;
  readonly socialPresence: SocialPresence | null;
  readonly websiteStatus: WebsiteStatus;
  readonly techStack: readonly TechMatch[];
  readonly adPixels: readonly string[];
  readonly serviceOpportunities: readonly ServiceOpportunity[];
  readonly competitorBenchmark: CompetitorBenchmark | null;
  readonly screenshotPath: string | null;
  readonly auditReport: WebsiteAuditReport | null;
  readonly aiAnalysis: AiAnalysisResult | null;
  readonly recommendedOffer: RecommendedOffer | null;
  readonly financialTier: FinancialTier;
  readonly financialScore: number;
  readonly outreachStatus: OutreachStatus;
  readonly isStarred: boolean;
  readonly followUpAt: string | null;
  readonly isBlacklisted: boolean;
  readonly duplicateHits: number;
  readonly firstSeenRunId: number | null;
  readonly lastSeenRunId: number | null;
  readonly generatedMessage: string | null;
  readonly notes: string | null;
  readonly source: string;
  readonly sourceUrl: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly contactedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateLeadInput {
  readonly name: string;
  readonly ownerName?: string | null;
  readonly citySlug: string;
  readonly cityName: string;
  readonly neighborhood?: string | null;
  readonly categorySlug: string;
  readonly categoryName: string;
  readonly address?: string | null;
  readonly openingHours?: string | null;
  readonly priceRange?: string | null;
  readonly ratingValue?: number | null;
  readonly ratingCount?: number | null;
  readonly phoneRaw?: string | null;
  readonly whatsappRaw?: string | null;
  readonly email?: string | null;
  readonly websiteUrl?: string | null;
  readonly instagramUrl?: string | null;
  readonly facebookUrl?: string | null;
  readonly source: string;
  readonly sourceUrl?: string | null;
  readonly latitude?: number | null;
  readonly longitude?: number | null;
}

export interface LeadFilterQuery {
  readonly viewTab?: LeadViewTab;
  readonly runId?: number;
  readonly citySlug?: string;
  readonly neighborhood?: string;
  readonly categorySlug?: string;
  readonly websiteStatus?: WebsiteStatus;
  readonly financialTier?: FinancialTier;
  readonly outreachStatus?: OutreachStatus;
  readonly domainAgeBucket?: DomainAgeBucket;
  readonly expiringDomainOnly?: boolean;
  readonly abandonedOnly?: boolean;
  readonly hasWhatsappOnly?: boolean;
  readonly hasEmailOnly?: boolean;
  readonly hasContactOnly?: boolean;
  readonly hasAdPixelsOnly?: boolean;
  readonly mxValidOnly?: boolean;
  readonly dueFollowUpOnly?: boolean;
  readonly opportunityCode?: ServiceOpportunityCode;
  readonly completeness?: DataCompletenessLevel;
  readonly emailProvider?: string;
  readonly sortBy?: LeadSortMode;
  readonly search?: string;
  readonly limit?: number;
  readonly offset?: number;
}

export interface SavedFilterPresetRecord {
  readonly id: number;
  readonly name: string;
  readonly filtersJson: string;
  readonly createdAt: string;
}

export interface DashboardMetrics {
  readonly totalLeads: number;
  readonly hotLeadsCount: number;
  readonly freshLeadsCount: number;
  readonly duplicateLeadsCount: number;
  readonly starredCount: number;
  readonly dueFollowUpCount: number;
  readonly blacklistedCount: number;
  readonly noWebsiteCount: number;
  readonly weakWebsiteCount: number;
  readonly withWhatsappCount: number;
  readonly withEmailCount: number;
  readonly tierACount: number;
  readonly adPixelsCount: number;
  readonly expiringDomainsCount: number;
  readonly abandonedSitesCount: number;
  readonly contactedCount: number;
  readonly repliedOrWonCount: number;
}

export interface OutreachPaceStats {
  readonly sentLastHour: number;
  readonly sentToday: number;
  readonly recommendedMaxPerHour: number;
  readonly safetyLevel: "safe" | "caution" | "slow_down";
}

export interface MarketSegmentStat {
  readonly slug: string;
  readonly label: string;
  readonly total: number;
  readonly noWebsite: number;
  readonly weakWebsite: number;
  readonly expiringDomains: number;
  readonly tierA: number;
  readonly withWhatsapp: number;
  readonly withEmail: number;
}

export interface MarketAnalyticsSummary {
  readonly byCity: readonly MarketSegmentStat[];
  readonly byCategory: readonly MarketSegmentStat[];
}

export interface ScrapeRunRecord {
  readonly id: number;
  readonly citySlug: string;
  readonly neighborhood: string | null;
  readonly categorySlug: string;
  readonly keywords: string | null;
  readonly sourcesUsed: readonly string[];
  readonly status: "running" | "completed" | "failed";
  readonly discoveredCount: number;
  readonly createdCount: number;
  readonly deduplicatedCount: number;
  readonly analyzedCount: number;
  readonly errorCount: number;
  readonly logMessages: readonly string[];
  readonly startedAt: string;
  readonly finishedAt: string | null;
}

export interface MessageTemplateRecord {
  readonly id: number;
  readonly title: string;
  readonly language: "darija" | "french" | "arabic";
  readonly scenario: "no_website" | "weak_website" | "expiring_domain" | "abandoned_site" | "general";
  readonly body: string;
  readonly createdAt: string;
}

export interface OutreachLogRecord {
  readonly id: number;
  readonly leadId: number;
  readonly channel: "whatsapp" | "email" | "manual";
  readonly recipient: string | null;
  readonly messagePreview: string;
  readonly status: "prepared" | "sent" | "failed";
  readonly createdAt: string;
}
