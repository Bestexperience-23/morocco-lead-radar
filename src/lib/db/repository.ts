import "server-only";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { extractDedupeIdentities } from "@/lib/dedup/normalize";
import {
  AiAnalysisResultSchema,
  CompetitorBenchmarkSchema,
  DATA_COMPLETENESS_LEVELS,
  DOMAIN_AGE_BUCKETS,
  DomainIntelSchema,
  FINANCIAL_TIERS,
  OUTREACH_STATUSES,
  RecommendedOfferSchema,
  ServiceOpportunitySchema,
  SocialPresenceSchema,
  TechMatchSchema,
  WEBSITE_STATUSES,
  WebsiteAuditReportSchema,
  type AiAnalysisResult,
  type CompetitorBenchmark,
  type CreateLeadInput,
  type DashboardMetrics,
  type DataCompletenessLevel,
  type DomainAgeBucket,
  type DomainIntel,
  type FinancialTier,
  type LeadFilterQuery,
  type LeadRecord,
  type LeadSortMode,
  type MarketAnalyticsSummary,
  type MarketSegmentStat,
  type MessageTemplateRecord,
  type OutreachLogRecord,
  type OutreachPaceStats,
  type OutreachStatus,
  type RecommendedOffer,
  type SavedFilterPresetRecord,
  type ScrapeRunRecord,
  type ServiceOpportunity,
  type SocialPresence,
  type TechMatch,
  type WebsiteAuditReport,
  type WebsiteStatus
} from "@/lib/types/lead";

const RawLeadRowSchema = z.object({
  id: z.number().int(),
  dedupe_key: z.string(),
  name: z.string(),
  owner_name: z.string().nullable(),
  city_slug: z.string(),
  city_name: z.string(),
  neighborhood: z.string().nullable(),
  category_slug: z.string(),
  category_name: z.string(),
  address: z.string().nullable(),
  rating_value: z.number().nullable(),
  rating_count: z.number().int().nullable(),
  phone_raw: z.string().nullable(),
  phone_e164: z.string().nullable(),
  whatsapp_e164: z.string().nullable(),
  whatsapp_url: z.string().nullable(),
  email: z.string().nullable(),
  email_mx_valid: z.number().int().nullable(),
  email_provider: z.string().nullable(),
  opening_hours: z.string().nullable(),
  price_range: z.string().nullable(),
  completeness_level: z.enum(DATA_COMPLETENESS_LEVELS),
  website_url: z.string().nullable(),
  domain: z.string().nullable(),
  domain_intel_json: z.string().nullable(),
  domain_age_bucket: z.enum(DOMAIN_AGE_BUCKETS),
  domain_days_to_expiry: z.number().int().nullable(),
  is_abandoned_site: z.number().int(),
  is_hot_lead: z.number().int(),
  instagram_url: z.string().nullable(),
  facebook_url: z.string().nullable(),
  social_presence_json: z.string().nullable(),
  website_status: z.enum(WEBSITE_STATUSES),
  tech_stack_json: z.string(),
  ad_pixels_json: z.string(),
  service_opportunities_json: z.string(),
  competitor_benchmark_json: z.string().nullable(),
  screenshot_path: z.string().nullable(),
  audit_report_json: z.string().nullable(),
  ai_analysis_json: z.string().nullable(),
  recommended_offer_json: z.string().nullable(),
  financial_tier: z.enum(FINANCIAL_TIERS),
  financial_score: z.number().int(),
  outreach_status: z.enum(OUTREACH_STATUSES),
  is_starred: z.number().int(),
  follow_up_at: z.string().nullable(),
  is_blacklisted: z.number().int(),
  duplicate_hits: z.number().int(),
  first_seen_run_id: z.number().int().nullable(),
  last_seen_run_id: z.number().int().nullable(),
  generated_message: z.string().nullable(),
  notes: z.string().nullable(),
  source: z.string(),
  source_url: z.string().nullable(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  contacted_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string()
});

const RawScrapeRunRowSchema = z.object({
  id: z.number().int(),
  city_slug: z.string(),
  neighborhood: z.string().nullable(),
  category_slug: z.string(),
  keywords: z.string().nullable(),
  sources_used_json: z.string(),
  status: z.enum(["running", "completed", "failed"]),
  discovered_count: z.number().int(),
  created_count: z.number().int(),
  deduplicated_count: z.number().int(),
  analyzed_count: z.number().int(),
  error_count: z.number().int(),
  log_messages_json: z.string(),
  started_at: z.string(),
  finished_at: z.string().nullable()
});

const RawOutreachLogRowSchema = z.object({
  id: z.number().int(),
  lead_id: z.number().int(),
  channel: z.enum(["whatsapp", "email", "manual"]),
  recipient: z.string().nullable(),
  message_preview: z.string(),
  status: z.enum(["prepared", "sent", "failed"]),
  created_at: z.string()
});

const RawMessageTemplateRowSchema = z.object({
  id: z.number().int(),
  title: z.string(),
  language: z.enum(["darija", "french", "arabic"]),
  scenario: z.enum([
    "no_website",
    "weak_website",
    "expiring_domain",
    "abandoned_site",
    "general"
  ]),
  body: z.string(),
  created_at: z.string()
});

const RawSavedPresetRowSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  filters_json: z.string(),
  created_at: z.string()
});

export function computeDataCompletenessLevel(input: {
  readonly whatsappE164: string | null;
  readonly phoneE164: string | null;
  readonly email: string | null;
  readonly neighborhood: string | null;
  readonly websiteUrl: string | null;
  readonly instagramUrl: string | null;
  readonly facebookUrl: string | null;
}): DataCompletenessLevel {
  const hasPhoneOrWa = Boolean(input.whatsappE164 || input.phoneE164);
  const hasSocial = Boolean(input.instagramUrl || input.facebookUrl);
  const hasWebOrSocial = Boolean(input.websiteUrl || hasSocial);

  if (input.whatsappE164 && input.email && input.neighborhood && hasWebOrSocial) {
    return "complete";
  }
  if (input.whatsappE164) {
    return "whatsapp_only";
  }
  if (hasSocial && !hasPhoneOrWa && !input.email) {
    return "social_only";
  }
  if (hasPhoneOrWa && input.email) {
    return "complete";
  }
  return "incomplete";
}

function safeParseJson<T>(raw: string | null, schema: z.ZodType<T>, fallback: T): T {
  if (!raw) {
    return fallback;
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    const result = schema.safeParse(parsed);
    return result.success ? result.data : fallback;
  } catch {
    return fallback;
  }
}

function mapLeadRow(rowUnknown: unknown): LeadRecord {
  const row = RawLeadRowSchema.parse(rowUnknown);
  return {
    id: row.id,
    dedupeKey: row.dedupe_key,
    name: row.name,
    ownerName: row.owner_name,
    citySlug: row.city_slug,
    cityName: row.city_name,
    neighborhood: row.neighborhood,
    categorySlug: row.category_slug,
    categoryName: row.category_name,
    address: row.address,
    ratingValue: row.rating_value,
    ratingCount: row.rating_count,
    phoneRaw: row.phone_raw,
    phoneE164: row.phone_e164,
    whatsappE164: row.whatsapp_e164,
    whatsappUrl: row.whatsapp_url,
    email: row.email,
    emailMxValid:
      row.email_mx_valid === null ? null : row.email_mx_valid === 1,
    emailProvider: row.email_provider,
    openingHours: row.opening_hours,
    priceRange: row.price_range,
    completenessLevel: row.completeness_level,
    websiteUrl: row.website_url,
    domain: row.domain,
    domainIntel: safeParseJson<DomainIntel | null>(
      row.domain_intel_json,
      DomainIntelSchema.nullable(),
      null
    ),
    domainAgeBucket: row.domain_age_bucket,
    domainDaysToExpiry: row.domain_days_to_expiry,
    isAbandonedSite: row.is_abandoned_site === 1,
    isHotLead: row.is_hot_lead === 1,
    instagramUrl: row.instagram_url,
    facebookUrl: row.facebook_url,
    socialPresence: safeParseJson<SocialPresence | null>(
      row.social_presence_json,
      SocialPresenceSchema.nullable(),
      null
    ),
    websiteStatus: row.website_status,
    techStack: safeParseJson<TechMatch[]>(
      row.tech_stack_json,
      z.array(TechMatchSchema),
      []
    ),
    adPixels: safeParseJson<string[]>(row.ad_pixels_json, z.array(z.string()), []),
    serviceOpportunities: safeParseJson<ServiceOpportunity[]>(
      row.service_opportunities_json,
      z.array(ServiceOpportunitySchema),
      []
    ),
    competitorBenchmark: safeParseJson<CompetitorBenchmark | null>(
      row.competitor_benchmark_json,
      CompetitorBenchmarkSchema.nullable(),
      null
    ),
    screenshotPath: row.screenshot_path,
    auditReport: safeParseJson<WebsiteAuditReport | null>(
      row.audit_report_json,
      WebsiteAuditReportSchema.nullable(),
      null
    ),
    aiAnalysis: safeParseJson<AiAnalysisResult | null>(
      row.ai_analysis_json,
      AiAnalysisResultSchema.nullable(),
      null
    ),
    recommendedOffer: safeParseJson<RecommendedOffer | null>(
      row.recommended_offer_json,
      RecommendedOfferSchema.nullable(),
      null
    ),
    financialTier: row.financial_tier,
    financialScore: row.financial_score,
    outreachStatus: row.outreach_status,
    isStarred: row.is_starred === 1,
    followUpAt: row.follow_up_at,
    isBlacklisted: row.is_blacklisted === 1,
    duplicateHits: row.duplicate_hits,
    firstSeenRunId: row.first_seen_run_id,
    lastSeenRunId: row.last_seen_run_id,
    generatedMessage: row.generated_message,
    notes: row.notes,
    source: row.source,
    sourceUrl: row.source_url,
    latitude: row.latitude,
    longitude: row.longitude,
    contactedAt: row.contacted_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export type UpsertLeadResult =
  | { readonly lead: LeadRecord; readonly deduplicated: boolean; readonly blacklisted: false }
  | { readonly lead: null; readonly deduplicated: false; readonly blacklisted: true };

export function upsertLead(
  input: CreateLeadInput,
  dbOverride?: DatabaseSync,
  runId?: number
): UpsertLeadResult {
  const db = dbOverride ?? getDb();
  const now = new Date().toISOString();

  const normalized = extractDedupeIdentities({
    name: input.name,
    citySlug: input.citySlug,
    phone: input.phoneRaw,
    whatsapp: input.whatsappRaw,
    websiteUrl: input.websiteUrl,
    instagramUrl: input.instagramUrl,
    facebookUrl: input.facebookUrl
  });

  const cleanEmail = input.email?.trim().toLowerCase() || null;

  return withTransaction(db, () => {
    const findBlacklistStmt = db.prepare(
      "SELECT id FROM blacklist_identities WHERE identity_type = ? AND identity_value = ? LIMIT 1"
    );
    for (const identity of normalized.identities) {
      const blocked = findBlacklistStmt.get(identity.type, identity.value) as
        | { id?: number }
        | undefined;
      if (typeof blocked?.id === "number") {
        return {
          lead: null,
          deduplicated: false,
          blacklisted: true
        };
      }
    }

    let existingLeadId: number | null = null;
    const findIdentityStmt = db.prepare(
      "SELECT lead_id FROM lead_identities WHERE identity_type = ? AND identity_value = ? LIMIT 1"
    );

    for (const identity of normalized.identities) {
      const found = findIdentityStmt.get(identity.type, identity.value) as
        | { lead_id?: number }
        | undefined;
      if (typeof found?.lead_id === "number") {
        existingLeadId = found.lead_id;
        break;
      }
    }

    const insertIdentityStmt = db.prepare(
      "INSERT OR IGNORE INTO lead_identities (lead_id, identity_type, identity_value, created_at) VALUES (?, ?, ?, ?)"
    );

    if (existingLeadId !== null) {
      const existingRow = db.prepare("SELECT * FROM leads WHERE id = ?").get(existingLeadId);
      const existing = mapLeadRow(existingRow);

      if (existing.isBlacklisted) {
        return {
          lead: null,
          deduplicated: false,
          blacklisted: true
        };
      }

      const mergedPhoneRaw = existing.phoneRaw ?? input.phoneRaw?.trim() ?? null;
      const mergedPhoneE164 = existing.phoneE164 ?? normalized.normalizedPhone?.e164 ?? null;
      const mergedWhatsappE164 =
        existing.whatsappE164 ?? normalized.normalizedWhatsapp?.e164 ?? null;
      const mergedWhatsappUrl =
        existing.whatsappUrl ?? normalized.normalizedWhatsapp?.whatsappUrl ?? null;
      const mergedEmail = existing.email ?? cleanEmail;
      const mergedWebsiteUrl = existing.websiteUrl ?? normalized.normalizedWebsite?.url ?? null;
      const mergedDomain = existing.domain ?? normalized.normalizedWebsite?.domain ?? null;
      const mergedInstagram = existing.instagramUrl ?? normalized.normalizedInstagram?.url ?? null;
      const mergedFacebook = existing.facebookUrl ?? normalized.normalizedFacebook?.url ?? null;
      const mergedAddress = existing.address ?? input.address?.trim() ?? null;
      const mergedNeighborhood = existing.neighborhood ?? input.neighborhood?.trim() ?? null;
      const mergedRatingValue = existing.ratingValue ?? input.ratingValue ?? null;
      const mergedRatingCount = existing.ratingCount ?? input.ratingCount ?? null;
      const mergedLat = existing.latitude ?? input.latitude ?? null;
      const mergedLon = existing.longitude ?? input.longitude ?? null;
      const mergedOwnerName = existing.ownerName ?? input.ownerName?.trim() ?? null;
      const mergedHours = existing.openingHours ?? input.openingHours?.trim() ?? null;
      const mergedPriceRange = existing.priceRange ?? input.priceRange?.trim() ?? null;
      const mergedCompleteness = computeDataCompletenessLevel({
        whatsappE164: mergedWhatsappE164,
        phoneE164: mergedPhoneE164,
        email: mergedEmail,
        neighborhood: mergedNeighborhood,
        websiteUrl: mergedWebsiteUrl,
        instagramUrl: mergedInstagram,
        facebookUrl: mergedFacebook
      });

      db.prepare(
        `UPDATE leads SET
          owner_name = ?,
          address = ?,
          opening_hours = ?,
          price_range = ?,
          neighborhood = ?,
          rating_value = ?,
          rating_count = ?,
          phone_raw = ?,
          phone_e164 = ?,
          whatsapp_e164 = ?,
          whatsapp_url = ?,
          email = ?,
          completeness_level = ?,
          website_url = ?,
          domain = ?,
          instagram_url = ?,
          facebook_url = ?,
          latitude = ?,
          longitude = ?,
          duplicate_hits = duplicate_hits + 1,
          last_seen_run_id = COALESCE(?, last_seen_run_id),
          updated_at = ?
         WHERE id = ?`
      ).run(
        mergedOwnerName,
        mergedAddress,
        mergedHours,
        mergedPriceRange,
        mergedNeighborhood,
        mergedRatingValue,
        mergedRatingCount,
        mergedPhoneRaw,
        mergedPhoneE164,
        mergedWhatsappE164,
        mergedWhatsappUrl,
        mergedEmail,
        mergedCompleteness,
        mergedWebsiteUrl,
        mergedDomain,
        mergedInstagram,
        mergedFacebook,
        mergedLat,
        mergedLon,
        runId ?? null,
        now,
        existingLeadId
      );

      for (const identity of normalized.identities) {
        insertIdentityStmt.run(existingLeadId, identity.type, identity.value, now);
      }

      if (runId) {
        db.prepare(
          "INSERT OR IGNORE INTO scrape_run_leads (run_id, lead_id, is_duplicate, source, seen_at) VALUES (?, ?, 1, ?, ?)"
        ).run(runId, existingLeadId, input.source, now);
      }

      const updated = db.prepare("SELECT * FROM leads WHERE id = ?").get(existingLeadId);
      return {
        lead: mapLeadRow(updated),
        deduplicated: true,
        blacklisted: false
      };
    }

    const initialWebsiteStatus: WebsiteStatus = normalized.normalizedWebsite ? "unknown" : "none";
    const initialCompleteness = computeDataCompletenessLevel({
      whatsappE164: normalized.normalizedWhatsapp?.e164 ?? null,
      phoneE164: normalized.normalizedPhone?.e164 ?? null,
      email: cleanEmail,
      neighborhood: input.neighborhood?.trim() ?? null,
      websiteUrl: normalized.normalizedWebsite?.url ?? null,
      instagramUrl: normalized.normalizedInstagram?.url ?? null,
      facebookUrl: normalized.normalizedFacebook?.url ?? null
    });

    const insertResult = db
      .prepare(
        `INSERT INTO leads (
          dedupe_key, name, owner_name, city_slug, city_name, neighborhood, category_slug, category_name,
          address, opening_hours, price_range, rating_value, rating_count, phone_raw, phone_e164, whatsapp_e164, whatsapp_url,
          email, completeness_level, website_url, domain, instagram_url, facebook_url,
          website_status, first_seen_run_id, last_seen_run_id,
          source, source_url, latitude, longitude, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        normalized.primaryKey,
        input.name.trim(),
        input.ownerName?.trim() ?? null,
        input.citySlug.trim(),
        input.cityName.trim(),
        input.neighborhood?.trim() ?? null,
        input.categorySlug.trim(),
        input.categoryName.trim(),
        input.address?.trim() ?? null,
        input.openingHours?.trim() ?? null,
        input.priceRange?.trim() ?? null,
        input.ratingValue ?? null,
        input.ratingCount ?? null,
        input.phoneRaw?.trim() ?? null,
        normalized.normalizedPhone?.e164 ?? null,
        normalized.normalizedWhatsapp?.e164 ?? null,
        normalized.normalizedWhatsapp?.whatsappUrl ?? null,
        cleanEmail,
        initialCompleteness,
        normalized.normalizedWebsite?.url ?? null,
        normalized.normalizedWebsite?.domain ?? null,
        normalized.normalizedInstagram?.url ?? null,
        normalized.normalizedFacebook?.url ?? null,
        initialWebsiteStatus,
        runId ?? null,
        runId ?? null,
        input.source,
        input.sourceUrl ?? null,
        input.latitude ?? null,
        input.longitude ?? null,
        now,
        now
      );

    const leadId = Number(insertResult.lastInsertRowid);
    for (const identity of normalized.identities) {
      insertIdentityStmt.run(leadId, identity.type, identity.value, now);
    }

    if (runId) {
      db.prepare(
        "INSERT OR IGNORE INTO scrape_run_leads (run_id, lead_id, is_duplicate, source, seen_at) VALUES (?, ?, 0, ?, ?)"
      ).run(runId, leadId, input.source, now);
    }

    const created = db.prepare("SELECT * FROM leads WHERE id = ?").get(leadId);
    return {
      lead: mapLeadRow(created),
      deduplicated: false,
      blacklisted: false
    };
  });
}

export function getLeadById(id: number, dbOverride?: DatabaseSync): LeadRecord | null {
  const db = dbOverride ?? getDb();
  const row = db.prepare("SELECT * FROM leads WHERE id = ?").get(id);
  return row ? mapLeadRow(row) : null;
}

export function listLeads(
  filter: LeadFilterQuery = {},
  dbOverride?: DatabaseSync
): readonly LeadRecord[] {
  const db = dbOverride ?? getDb();
  const conditions: string[] = [];
  const params: SQLInputValue[] = [];

  const tab = filter.viewTab ?? "all";
  if (tab === "blacklisted") {
    conditions.push("is_blacklisted = 1");
  } else {
    conditions.push("is_blacklisted = 0");
    if (tab === "hot") {
      conditions.push("is_hot_lead = 1");
    } else if (tab === "fresh") {
      conditions.push("duplicate_hits = 0");
    } else if (tab === "duplicates") {
      conditions.push("duplicate_hits > 0");
    } else if (tab === "starred") {
      conditions.push("is_starred = 1");
    }
  }

  if (filter.runId !== undefined && Number.isInteger(filter.runId)) {
    conditions.push(
      "EXISTS (SELECT 1 FROM scrape_run_leads srl WHERE srl.lead_id = leads.id AND srl.run_id = ?)"
    );
    params.push(filter.runId);
  }
  if (filter.citySlug && filter.citySlug !== "all") {
    conditions.push("city_slug = ?");
    params.push(filter.citySlug);
  }
  if (filter.neighborhood && filter.neighborhood.trim().length > 0) {
    const nPattern = `%${filter.neighborhood.trim()}%`;
    conditions.push("(neighborhood LIKE ? OR address LIKE ?)");
    params.push(nPattern, nPattern);
  }
  if (filter.categorySlug && filter.categorySlug !== "all") {
    conditions.push("category_slug = ?");
    params.push(filter.categorySlug);
  }
  if (filter.websiteStatus) {
    conditions.push("website_status = ?");
    params.push(filter.websiteStatus);
  }
  if (filter.financialTier) {
    conditions.push("financial_tier = ?");
    params.push(filter.financialTier);
  }
  if (filter.outreachStatus) {
    conditions.push("outreach_status = ?");
    params.push(filter.outreachStatus);
  }
  if (filter.domainAgeBucket) {
    conditions.push("domain_age_bucket = ?");
    params.push(filter.domainAgeBucket);
  }
  if (filter.expiringDomainOnly) {
    conditions.push("domain_days_to_expiry IS NOT NULL AND domain_days_to_expiry <= 60");
  }
  if (filter.abandonedOnly) {
    conditions.push("is_abandoned_site = 1");
  }
  if (filter.hasWhatsappOnly) {
    conditions.push("whatsapp_e164 IS NOT NULL");
  }
  if (filter.hasEmailOnly) {
    conditions.push("email IS NOT NULL");
  }
  if (filter.hasContactOnly) {
    conditions.push("(whatsapp_e164 IS NOT NULL OR email IS NOT NULL)");
  }
  if (filter.hasAdPixelsOnly) {
    conditions.push("ad_pixels_json != '[]'");
  }
  if (filter.mxValidOnly) {
    conditions.push("email_mx_valid = 1");
  }
  if (filter.dueFollowUpOnly) {
    const today = new Date().toISOString().slice(0, 10);
    conditions.push(
      "follow_up_at IS NOT NULL AND follow_up_at <= ? AND outreach_status NOT IN ('won', 'ignored')"
    );
    params.push(today);
  }
  if (filter.opportunityCode) {
    conditions.push("service_opportunities_json LIKE ?");
    params.push(`%"${filter.opportunityCode}"%`);
  }
  if (filter.completeness) {
    conditions.push("completeness_level = ?");
    params.push(filter.completeness);
  }
  if (filter.emailProvider && filter.emailProvider !== "all") {
    conditions.push("email_provider = ?");
    params.push(filter.emailProvider);
  }
  if (filter.search && filter.search.trim().length > 0) {
    const pattern = `%${filter.search.trim()}%`;
    conditions.push(
      "(name LIKE ? OR owner_name LIKE ? OR city_name LIKE ? OR neighborhood LIKE ? OR category_name LIKE ? OR domain LIKE ? OR whatsapp_e164 LIKE ? OR email LIKE ?)"
    );
    params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const limit = Math.min(Math.max(filter.limit ?? 200, 1), 1000);
  const offset = Math.max(filter.offset ?? 0, 0);

  const sortMode: LeadSortMode = filter.sortBy ?? "priority";
  const orderBySql = (() => {
    switch (sortMode) {
      case "rating_desc":
        return "CASE WHEN rating_value IS NULL THEN 1 ELSE 0 END ASC, rating_value DESC, rating_count DESC, financial_score DESC, id DESC";
      case "expiring_asc":
        return "CASE WHEN domain_days_to_expiry IS NULL THEN 1 ELSE 0 END ASC, domain_days_to_expiry ASC, is_hot_lead DESC, id DESC";
      case "financial_desc":
        return "financial_score DESC, is_hot_lead DESC, id DESC";
      case "newest":
        return "id DESC";
      case "priority":
        return "is_hot_lead DESC, is_starred DESC, financial_score DESC, id DESC";
    }
  })();

  const sql = `SELECT * FROM leads ${whereClause} ORDER BY ${orderBySql} LIMIT ? OFFSET ?`;
  const rows = db.prepare(sql).all(...params, limit, offset);
  return rows.map(mapLeadRow);
}

export function getDashboardMetrics(dbOverride?: DatabaseSync): DashboardMetrics {
  const db = dbOverride ?? getDb();
  const today = new Date().toISOString().slice(0, 10);
  const row = db
    .prepare(
      `SELECT
        SUM(CASE WHEN is_blacklisted = 0 THEN 1 ELSE 0 END) as totalLeads,
        SUM(CASE WHEN is_blacklisted = 0 AND is_hot_lead = 1 THEN 1 ELSE 0 END) as hotLeadsCount,
        SUM(CASE WHEN is_blacklisted = 0 AND duplicate_hits = 0 THEN 1 ELSE 0 END) as freshLeadsCount,
        SUM(CASE WHEN is_blacklisted = 0 AND duplicate_hits > 0 THEN 1 ELSE 0 END) as duplicateLeadsCount,
        SUM(CASE WHEN is_blacklisted = 0 AND is_starred = 1 THEN 1 ELSE 0 END) as starredCount,
        SUM(CASE WHEN is_blacklisted = 0 AND follow_up_at IS NOT NULL AND follow_up_at <= ? AND outreach_status NOT IN ('won', 'ignored') THEN 1 ELSE 0 END) as dueFollowUpCount,
        SUM(CASE WHEN is_blacklisted = 1 THEN 1 ELSE 0 END) as blacklistedCount,
        SUM(CASE WHEN is_blacklisted = 0 AND website_status = 'none' THEN 1 ELSE 0 END) as noWebsiteCount,
        SUM(CASE WHEN is_blacklisted = 0 AND (website_status = 'weak' OR website_status = 'unreachable') THEN 1 ELSE 0 END) as weakWebsiteCount,
        SUM(CASE WHEN is_blacklisted = 0 AND whatsapp_e164 IS NOT NULL THEN 1 ELSE 0 END) as withWhatsappCount,
        SUM(CASE WHEN is_blacklisted = 0 AND email IS NOT NULL THEN 1 ELSE 0 END) as withEmailCount,
        SUM(CASE WHEN is_blacklisted = 0 AND financial_tier = 'A' THEN 1 ELSE 0 END) as tierACount,
        SUM(CASE WHEN is_blacklisted = 0 AND ad_pixels_json != '[]' THEN 1 ELSE 0 END) as adPixelsCount,
        SUM(CASE WHEN is_blacklisted = 0 AND domain_days_to_expiry IS NOT NULL AND domain_days_to_expiry <= 60 THEN 1 ELSE 0 END) as expiringDomainsCount,
        SUM(CASE WHEN is_blacklisted = 0 AND is_abandoned_site = 1 THEN 1 ELSE 0 END) as abandonedSitesCount,
        SUM(CASE WHEN is_blacklisted = 0 AND outreach_status IN ('contacted', 'replied', 'meeting', 'won') THEN 1 ELSE 0 END) as contactedCount,
        SUM(CASE WHEN is_blacklisted = 0 AND outreach_status IN ('replied', 'meeting', 'won') THEN 1 ELSE 0 END) as repliedOrWonCount
      FROM leads`
    )
    .get(today) as Record<string, number | null>;

  return {
    totalLeads: Number(row.totalLeads ?? 0),
    hotLeadsCount: Number(row.hotLeadsCount ?? 0),
    freshLeadsCount: Number(row.freshLeadsCount ?? 0),
    duplicateLeadsCount: Number(row.duplicateLeadsCount ?? 0),
    starredCount: Number(row.starredCount ?? 0),
    dueFollowUpCount: Number(row.dueFollowUpCount ?? 0),
    blacklistedCount: Number(row.blacklistedCount ?? 0),
    noWebsiteCount: Number(row.noWebsiteCount ?? 0),
    weakWebsiteCount: Number(row.weakWebsiteCount ?? 0),
    withWhatsappCount: Number(row.withWhatsappCount ?? 0),
    withEmailCount: Number(row.withEmailCount ?? 0),
    tierACount: Number(row.tierACount ?? 0),
    adPixelsCount: Number(row.adPixelsCount ?? 0),
    expiringDomainsCount: Number(row.expiringDomainsCount ?? 0),
    abandonedSitesCount: Number(row.abandonedSitesCount ?? 0),
    contactedCount: Number(row.contactedCount ?? 0),
    repliedOrWonCount: Number(row.repliedOrWonCount ?? 0)
  };
}

export function getMarketAnalytics(dbOverride?: DatabaseSync): MarketAnalyticsSummary {
  const db = dbOverride ?? getDb();

  const mapStats = (rows: unknown[]): MarketSegmentStat[] =>
    rows.map((rUnknown) => {
      const r = rUnknown as Record<string, unknown>;
      return {
        slug: String(r.slug ?? ""),
        label: String(r.label ?? ""),
        total: Number(r.total ?? 0),
        noWebsite: Number(r.noWebsite ?? 0),
        weakWebsite: Number(r.weakWebsite ?? 0),
        expiringDomains: Number(r.expiringDomains ?? 0),
        tierA: Number(r.tierA ?? 0),
        withWhatsapp: Number(r.withWhatsapp ?? 0),
        withEmail: Number(r.withEmail ?? 0)
      };
    });

  const cityRows = db
    .prepare(
      `SELECT
        city_slug as slug,
        city_name as label,
        COUNT(*) as total,
        SUM(CASE WHEN website_status = 'none' THEN 1 ELSE 0 END) as noWebsite,
        SUM(CASE WHEN website_status IN ('weak', 'unreachable') THEN 1 ELSE 0 END) as weakWebsite,
        SUM(CASE WHEN domain_days_to_expiry IS NOT NULL AND domain_days_to_expiry <= 60 THEN 1 ELSE 0 END) as expiringDomains,
        SUM(CASE WHEN financial_tier = 'A' THEN 1 ELSE 0 END) as tierA,
        SUM(CASE WHEN whatsapp_e164 IS NOT NULL THEN 1 ELSE 0 END) as withWhatsapp,
        SUM(CASE WHEN email IS NOT NULL THEN 1 ELSE 0 END) as withEmail
      FROM leads
      WHERE is_blacklisted = 0
      GROUP BY city_slug, city_name
      ORDER BY total DESC
      LIMIT 12`
    )
    .all();

  const categoryRows = db
    .prepare(
      `SELECT
        category_slug as slug,
        category_name as label,
        COUNT(*) as total,
        SUM(CASE WHEN website_status = 'none' THEN 1 ELSE 0 END) as noWebsite,
        SUM(CASE WHEN website_status IN ('weak', 'unreachable') THEN 1 ELSE 0 END) as weakWebsite,
        SUM(CASE WHEN domain_days_to_expiry IS NOT NULL AND domain_days_to_expiry <= 60 THEN 1 ELSE 0 END) as expiringDomains,
        SUM(CASE WHEN financial_tier = 'A' THEN 1 ELSE 0 END) as tierA,
        SUM(CASE WHEN whatsapp_e164 IS NOT NULL THEN 1 ELSE 0 END) as withWhatsapp,
        SUM(CASE WHEN email IS NOT NULL THEN 1 ELSE 0 END) as withEmail
      FROM leads
      WHERE is_blacklisted = 0
      GROUP BY category_slug, category_name
      ORDER BY total DESC
      LIMIT 15`
    )
    .all();

  return {
    byCity: mapStats(cityRows),
    byCategory: mapStats(categoryRows)
  };
}

export function updateLeadAnalysis(
  leadId: number,
  payload: {
    websiteStatus: WebsiteStatus;
    techStack: readonly TechMatch[];
    adPixels?: readonly string[];
    serviceOpportunities?: readonly ServiceOpportunity[];
    competitorBenchmark?: CompetitorBenchmark | null;
    domainIntel?: DomainIntel | null;
    isHotLead?: boolean;
    auditReport: WebsiteAuditReport | null;
    aiAnalysis: AiAnalysisResult | null;
    recommendedOffer?: RecommendedOffer | null;
    financialTier: FinancialTier;
    financialScore: number;
    socialPresence?: SocialPresence | null;
    emailMxValid?: boolean | null;
    emailProvider?: string | null;
    openingHours?: string | null;
    priceRange?: string | null;
    discoveredOwnerName?: string | null;
    discoveredWebsiteUrl?: string | null;
    discoveredWhatsappRaw?: string | null;
    discoveredEmail?: string | null;
    discoveredInstagramUrl?: string | null;
    discoveredFacebookUrl?: string | null;
  },
  dbOverride?: DatabaseSync
): LeadRecord | null {
  const db = dbOverride ?? getDb();
  const existing = getLeadById(leadId, db);
  if (!existing) {
    return null;
  }

  const now = new Date().toISOString();
  const extraIdentities = extractDedupeIdentities({
    name: existing.name,
    citySlug: existing.citySlug,
    whatsapp: payload.discoveredWhatsappRaw ?? existing.whatsappE164,
    websiteUrl: payload.discoveredWebsiteUrl ?? existing.websiteUrl,
    instagramUrl: payload.discoveredInstagramUrl ?? existing.instagramUrl,
    facebookUrl: payload.discoveredFacebookUrl ?? existing.facebookUrl
  });

  return withTransaction(db, () => {
    const nextWhatsappE164 =
      existing.whatsappE164 ?? extraIdentities.normalizedWhatsapp?.e164 ?? null;
    const nextWhatsappUrl =
      existing.whatsappUrl ?? extraIdentities.normalizedWhatsapp?.whatsappUrl ?? null;
    const nextEmail = existing.email ?? payload.discoveredEmail?.trim().toLowerCase() ?? null;
    const nextWebsiteUrl =
      existing.websiteUrl ?? extraIdentities.normalizedWebsite?.url ?? null;
    const nextDomain =
      existing.domain ?? extraIdentities.normalizedWebsite?.domain ?? null;
    const nextInstagram =
      existing.instagramUrl ?? extraIdentities.normalizedInstagram?.url ?? null;
    const nextFacebook =
      existing.facebookUrl ?? extraIdentities.normalizedFacebook?.url ?? null;
    const nextOwnerName =
      existing.ownerName ?? payload.discoveredOwnerName?.trim() ?? null;
    const nextEmailProvider =
      payload.emailProvider !== undefined ? payload.emailProvider : existing.emailProvider;
    const nextOpeningHours = existing.openingHours ?? payload.openingHours?.trim() ?? null;
    const nextPriceRange = existing.priceRange ?? payload.priceRange?.trim() ?? null;
    const nextCompleteness = computeDataCompletenessLevel({
      whatsappE164: nextWhatsappE164,
      phoneE164: existing.phoneE164,
      email: nextEmail,
      neighborhood: existing.neighborhood,
      websiteUrl: nextWebsiteUrl,
      instagramUrl: nextInstagram,
      facebookUrl: nextFacebook
    });

    const nextOutreachStatus: OutreachStatus =
      existing.outreachStatus === "new" ? "ready" : existing.outreachStatus;

    const nextMxValid =
      payload.emailMxValid === undefined
        ? existing.emailMxValid === null
          ? null
          : existing.emailMxValid
            ? 1
            : 0
        : payload.emailMxValid === null
          ? null
          : payload.emailMxValid
            ? 1
            : 0;

    const domainIntel = payload.domainIntel ?? existing.domainIntel;
    const ageBucket: DomainAgeBucket = domainIntel?.ageBucket ?? "unknown";
    const daysToExpiry = domainIntel?.daysUntilExpiry ?? null;
    const isAbandoned = domainIntel?.isAbandonedSite ? 1 : 0;
    const isHot = payload.isHotLead ? 1 : 0;

    db.prepare(
      `UPDATE leads SET
        owner_name = ?,
        opening_hours = ?,
        price_range = ?,
        whatsapp_e164 = ?,
        whatsapp_url = ?,
        email = ?,
        email_mx_valid = ?,
        email_provider = ?,
        completeness_level = ?,
        website_url = ?,
        domain = ?,
        domain_intel_json = ?,
        domain_age_bucket = ?,
        domain_days_to_expiry = ?,
        is_abandoned_site = ?,
        is_hot_lead = ?,
        instagram_url = ?,
        facebook_url = ?,
        social_presence_json = ?,
        website_status = ?,
        tech_stack_json = ?,
        ad_pixels_json = ?,
        service_opportunities_json = ?,
        competitor_benchmark_json = ?,
        audit_report_json = ?,
        ai_analysis_json = ?,
        recommended_offer_json = ?,
        financial_tier = ?,
        financial_score = ?,
        outreach_status = ?,
        updated_at = ?
       WHERE id = ?`
    ).run(
      nextOwnerName,
      nextOpeningHours,
      nextPriceRange,
      nextWhatsappE164,
      nextWhatsappUrl,
      nextEmail,
      nextMxValid,
      nextEmailProvider,
      nextCompleteness,
      nextWebsiteUrl,
      nextDomain,
      domainIntel ? JSON.stringify(domainIntel) : null,
      ageBucket,
      daysToExpiry,
      isAbandoned,
      isHot,
      nextInstagram,
      nextFacebook,
      payload.socialPresence ? JSON.stringify(payload.socialPresence) : null,
      payload.websiteStatus,
      JSON.stringify(payload.techStack),
      JSON.stringify(payload.adPixels ?? []),
      JSON.stringify(payload.serviceOpportunities ?? existing.serviceOpportunities),
      payload.competitorBenchmark !== undefined
        ? payload.competitorBenchmark
          ? JSON.stringify(payload.competitorBenchmark)
          : null
        : existing.competitorBenchmark
          ? JSON.stringify(existing.competitorBenchmark)
          : null,
      payload.auditReport ? JSON.stringify(payload.auditReport) : null,
      payload.aiAnalysis ? JSON.stringify(payload.aiAnalysis) : null,
      payload.recommendedOffer ? JSON.stringify(payload.recommendedOffer) : null,
      payload.financialTier,
      payload.financialScore,
      nextOutreachStatus,
      now,
      leadId
    );

    const insertIdentityStmt = db.prepare(
      "INSERT OR IGNORE INTO lead_identities (lead_id, identity_type, identity_value, created_at) VALUES (?, ?, ?, ?)"
    );
    for (const idItem of extraIdentities.identities) {
      insertIdentityStmt.run(leadId, idItem.type, idItem.value, now);
    }

    return getLeadById(leadId, db);
  });
}

export function updateLeadOutreach(
  leadId: number,
  payload: {
    ownerName?: string | null;
    outreachStatus?: OutreachStatus;
    notes?: string | null;
    generatedMessage?: string | null;
    isStarred?: boolean;
    followUpAt?: string | null;
    logEntry?: {
      channel: "whatsapp" | "email" | "manual";
      recipient: string | null;
      messagePreview: string;
      status: "prepared" | "sent" | "failed";
    };
  },
  dbOverride?: DatabaseSync
): LeadRecord | null {
  const db = dbOverride ?? getDb();
  const existing = getLeadById(leadId, db);
  if (!existing) {
    return null;
  }

  const now = new Date().toISOString();
  const nextOwnerName =
    payload.ownerName !== undefined
      ? payload.ownerName?.trim() || null
      : existing.ownerName;
  const nextStatus = payload.outreachStatus ?? existing.outreachStatus;
  const nextNotes = payload.notes !== undefined ? payload.notes : existing.notes;
  const nextMessage =
    payload.generatedMessage !== undefined ? payload.generatedMessage : existing.generatedMessage;
  const nextStarred =
    payload.isStarred !== undefined ? (payload.isStarred ? 1 : 0) : existing.isStarred ? 1 : 0;
  const autoFollowUpDate =
    nextStatus === "contacted" && !existing.followUpAt && payload.followUpAt === undefined
      ? new Date(Date.now() + 3 * 86400 * 1000).toISOString().slice(0, 10)
      : undefined;
  const nextFollowUp =
    payload.followUpAt !== undefined
      ? payload.followUpAt
      : autoFollowUpDate ?? existing.followUpAt;
  const nextContactedAt =
    nextStatus === "contacted" && !existing.contactedAt ? now : existing.contactedAt;

  return withTransaction(db, () => {
    db.prepare(
      `UPDATE leads SET
        owner_name = ?,
        outreach_status = ?,
        notes = ?,
        generated_message = ?,
        is_starred = ?,
        follow_up_at = ?,
        contacted_at = ?,
        updated_at = ?
       WHERE id = ?`
    ).run(
      nextOwnerName,
      nextStatus,
      nextNotes,
      nextMessage,
      nextStarred,
      nextFollowUp,
      nextContactedAt,
      now,
      leadId
    );

    if (payload.logEntry) {
      db.prepare(
        `INSERT INTO outreach_logs (lead_id, channel, recipient, message_preview, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        leadId,
        payload.logEntry.channel,
        payload.logEntry.recipient,
        payload.logEntry.messagePreview,
        payload.logEntry.status,
        now
      );
    }

    return getLeadById(leadId, db);
  });
}

export function setLeadBlacklistState(
  leadId: number,
  blacklisted: boolean,
  dbOverride?: DatabaseSync
): LeadRecord | null {
  const db = dbOverride ?? getDb();
  const existing = getLeadById(leadId, db);
  if (!existing) return null;

  const now = new Date().toISOString();
  const normalized = extractDedupeIdentities({
    name: existing.name,
    citySlug: existing.citySlug,
    phone: existing.phoneE164,
    whatsapp: existing.whatsappE164,
    websiteUrl: existing.websiteUrl,
    instagramUrl: existing.instagramUrl,
    facebookUrl: existing.facebookUrl
  });

  return withTransaction(db, () => {
    db.prepare(
      "UPDATE leads SET is_blacklisted = ?, outreach_status = ?, updated_at = ? WHERE id = ?"
    ).run(
      blacklisted ? 1 : 0,
      blacklisted ? "ignored" : existing.outreachStatus === "ignored" ? "ready" : existing.outreachStatus,
      now,
      leadId
    );

    if (blacklisted) {
      const stmt = db.prepare(
        "INSERT OR IGNORE INTO blacklist_identities (identity_type, identity_value, lead_name, created_at) VALUES (?, ?, ?, ?)"
      );
      for (const idItem of normalized.identities) {
        stmt.run(idItem.type, idItem.value, existing.name, now);
      }
    } else {
      const delStmt = db.prepare(
        "DELETE FROM blacklist_identities WHERE identity_type = ? AND identity_value = ?"
      );
      for (const idItem of normalized.identities) {
        delStmt.run(idItem.type, idItem.value);
      }
    }

    return getLeadById(leadId, db);
  });
}

export function listOutreachLogs(
  leadId: number,
  dbOverride?: DatabaseSync
): readonly OutreachLogRecord[] {
  const db = dbOverride ?? getDb();
  const rows = db
    .prepare("SELECT * FROM outreach_logs WHERE lead_id = ? ORDER BY id DESC LIMIT 50")
    .all(leadId);

  return rows.map((rowUnknown) => {
    const row = RawOutreachLogRowSchema.parse(rowUnknown);
    return {
      id: row.id,
      leadId: row.lead_id,
      channel: row.channel,
      recipient: row.recipient,
      messagePreview: row.message_preview,
      status: row.status,
      createdAt: row.created_at
    };
  });
}

export function createScrapeRun(
  input: {
    citySlug: string;
    neighborhood?: string | null;
    categorySlug: string;
    keywords?: string | null;
    sourcesUsed: readonly string[];
  },
  dbOverride?: DatabaseSync
): ScrapeRunRecord {
  const db = dbOverride ?? getDb();
  const now = new Date().toISOString();

  const result = db
    .prepare(
      `INSERT INTO scrape_runs (
        city_slug, neighborhood, category_slug, keywords, sources_used_json, status, started_at
      ) VALUES (?, ?, ?, ?, ?, 'running', ?)`
    )
    .run(
      input.citySlug,
      input.neighborhood ?? null,
      input.categorySlug,
      input.keywords ?? null,
      JSON.stringify(input.sourcesUsed),
      now
    );

  const row = db
    .prepare("SELECT * FROM scrape_runs WHERE id = ?")
    .get(Number(result.lastInsertRowid));
  return mapScrapeRunRow(row);
}

export function finishScrapeRun(
  runId: number,
  payload: {
    status: "completed" | "failed";
    discoveredCount: number;
    createdCount: number;
    deduplicatedCount: number;
    analyzedCount: number;
    errorCount: number;
    logMessages: readonly string[];
  },
  dbOverride?: DatabaseSync
): ScrapeRunRecord {
  const db = dbOverride ?? getDb();
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE scrape_runs SET
      status = ?,
      discovered_count = ?,
      created_count = ?,
      deduplicated_count = ?,
      analyzed_count = ?,
      error_count = ?,
      log_messages_json = ?,
      finished_at = ?
     WHERE id = ?`
  ).run(
    payload.status,
    payload.discoveredCount,
    payload.createdCount,
    payload.deduplicatedCount,
    payload.analyzedCount,
    payload.errorCount,
    JSON.stringify(payload.logMessages),
    now,
    runId
  );

  const row = db.prepare("SELECT * FROM scrape_runs WHERE id = ?").get(runId);
  return mapScrapeRunRow(row);
}

export function listScrapeRuns(limit = 20, dbOverride?: DatabaseSync): readonly ScrapeRunRecord[] {
  const db = dbOverride ?? getDb();
  const rows = db
    .prepare("SELECT * FROM scrape_runs ORDER BY id DESC LIMIT ?")
    .all(Math.min(Math.max(limit, 1), 100));
  return rows.map(mapScrapeRunRow);
}

function mapScrapeRunRow(rowUnknown: unknown): ScrapeRunRecord {
  const row = RawScrapeRunRowSchema.parse(rowUnknown);
  return {
    id: row.id,
    citySlug: row.city_slug,
    neighborhood: row.neighborhood,
    categorySlug: row.category_slug,
    keywords: row.keywords,
    sourcesUsed: safeParseJson<string[]>(row.sources_used_json, z.array(z.string()), []),
    status: row.status,
    discoveredCount: row.discovered_count,
    createdCount: row.created_count,
    deduplicatedCount: row.deduplicated_count,
    analyzedCount: row.analyzed_count,
    errorCount: row.error_count,
    logMessages: safeParseJson<string[]>(row.log_messages_json, z.array(z.string()), []),
    startedAt: row.started_at,
    finishedAt: row.finished_at
  };
}

export function listMessageTemplates(
  dbOverride?: DatabaseSync
): readonly MessageTemplateRecord[] {
  const db = dbOverride ?? getDb();
  const rows = db
    .prepare("SELECT * FROM message_templates ORDER BY id DESC")
    .all();

  return rows.map((rowUnknown) => {
    const row = RawMessageTemplateRowSchema.parse(rowUnknown);
    return {
      id: row.id,
      title: row.title,
      language: row.language,
      scenario: row.scenario,
      body: row.body,
      createdAt: row.created_at
    };
  });
}

export function createMessageTemplate(
  input: {
    title: string;
    language: "darija" | "french" | "arabic";
    scenario: "no_website" | "weak_website" | "expiring_domain" | "abandoned_site" | "general";
    body: string;
  },
  dbOverride?: DatabaseSync
): MessageTemplateRecord {
  const db = dbOverride ?? getDb();
  const now = new Date().toISOString();
  const res = db
    .prepare(
      "INSERT INTO message_templates (title, language, scenario, body, created_at) VALUES (?, ?, ?, ?, ?)"
    )
    .run(input.title.trim(), input.language, input.scenario, input.body.trim(), now);
  const row = db
    .prepare("SELECT * FROM message_templates WHERE id = ?")
    .get(Number(res.lastInsertRowid));
  const parsed = RawMessageTemplateRowSchema.parse(row);
  return {
    id: parsed.id,
    title: parsed.title,
    language: parsed.language,
    scenario: parsed.scenario,
    body: parsed.body,
    createdAt: parsed.created_at
  };
}

export function deleteMessageTemplate(id: number, dbOverride?: DatabaseSync): boolean {
  const db = dbOverride ?? getDb();
  const res = db.prepare("DELETE FROM message_templates WHERE id = ?").run(id);
  return res.changes > 0;
}

export function updateLeadScreenshotPath(
  leadId: number,
  screenshotPath: string | null,
  dbOverride?: DatabaseSync
): LeadRecord | null {
  const db = dbOverride ?? getDb();
  const now = new Date().toISOString();
  db.prepare("UPDATE leads SET screenshot_path = ?, updated_at = ? WHERE id = ?").run(
    screenshotPath,
    now,
    leadId
  );
  return getLeadById(leadId, db);
}

export function computeCompetitorBenchmark(
  lead: {
    readonly id: number;
    readonly citySlug: string;
    readonly cityName: string;
    readonly neighborhood: string | null;
    readonly categorySlug: string;
    readonly categoryName: string;
  },
  dbOverride?: DatabaseSync
): CompetitorBenchmark | null {
  const db = dbOverride ?? getDb();

  const neighborhoodTrimmed = lead.neighborhood?.trim() || null;
  let rows: Array<{
    name: string;
    website_status: string;
    ad_pixels_json: string;
  }> = [];
  let scopeLabel = `${lead.categoryName} في ${lead.cityName}`;

  if (neighborhoodTrimmed) {
    const nRows = db
      .prepare(
        `SELECT name, website_status, ad_pixels_json
         FROM leads
         WHERE is_blacklisted = 0
           AND id != ?
           AND city_slug = ?
           AND category_slug = ?
           AND (neighborhood LIKE ? OR address LIKE ?)
         ORDER BY financial_score DESC, id DESC
         LIMIT 100`
      )
      .all(
        lead.id,
        lead.citySlug,
        lead.categorySlug,
        `%${neighborhoodTrimmed}%`,
        `%${neighborhoodTrimmed}%`
      ) as Array<{ name: string; website_status: string; ad_pixels_json: string }>;
    if (nRows.length >= 2) {
      rows = nRows;
      scopeLabel = `${lead.categoryName} في حي ${neighborhoodTrimmed} (${lead.cityName})`;
    }
  }

  if (rows.length === 0) {
    rows = db
      .prepare(
        `SELECT name, website_status, ad_pixels_json
         FROM leads
         WHERE is_blacklisted = 0
           AND id != ?
           AND city_slug = ?
           AND category_slug = ?
         ORDER BY financial_score DESC, id DESC
         LIMIT 150`
      )
      .all(lead.id, lead.citySlug, lead.categorySlug) as Array<{
      name: string;
      website_status: string;
      ad_pixels_json: string;
    }>;
  }

  if (rows.length < 2) {
    return null;
  }

  const withWebsite = rows.filter(
    (r) => r.website_status === "good" || r.website_status === "weak"
  );
  const runningAds = rows.filter((r) => r.ad_pixels_json !== "[]");
  const withWebsitePct = Math.round((withWebsite.length / rows.length) * 100);
  const sampleCompetitors = withWebsite.slice(0, 2).map((r) => r.name);

  return {
    scopeLabel,
    totalPeers: rows.length,
    withWebsiteCount: withWebsite.length,
    withWebsitePct,
    runningAdsCount: runningAds.length,
    sampleCompetitors
  };
}

export function getOutreachPaceStats(dbOverride?: DatabaseSync): OutreachPaceStats {
  const db = dbOverride ?? getDb();
  const oneHourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
  const todayStart = `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`;

  const row = db
    .prepare(
      `SELECT
        SUM(CASE WHEN channel = 'whatsapp' AND created_at >= ? THEN 1 ELSE 0 END) as lastHour,
        SUM(CASE WHEN channel = 'whatsapp' AND created_at >= ? THEN 1 ELSE 0 END) as todayCount
       FROM outreach_logs`
    )
    .get(oneHourAgo, todayStart) as { lastHour?: number | null; todayCount?: number | null };

  const sentLastHour = Number(row.lastHour ?? 0);
  const sentToday = Number(row.todayCount ?? 0);
  const recommendedMaxPerHour = 15;
  const safetyLevel: OutreachPaceStats["safetyLevel"] =
    sentLastHour >= recommendedMaxPerHour
      ? "slow_down"
      : sentLastHour >= 10
        ? "caution"
        : "safe";

  return {
    sentLastHour,
    sentToday,
    recommendedMaxPerHour,
    safetyLevel
  };
}

export function listSavedFilterPresets(
  dbOverride?: DatabaseSync
): readonly SavedFilterPresetRecord[] {
  const db = dbOverride ?? getDb();
  const rows = db.prepare("SELECT * FROM saved_filter_presets ORDER BY id DESC").all();
  return rows.map((rowUnknown) => {
    const row = RawSavedPresetRowSchema.parse(rowUnknown);
    return {
      id: row.id,
      name: row.name,
      filtersJson: row.filters_json,
      createdAt: row.created_at
    };
  });
}

export function createSavedFilterPreset(
  input: { readonly name: string; readonly filtersJson: string },
  dbOverride?: DatabaseSync
): SavedFilterPresetRecord {
  const db = dbOverride ?? getDb();
  const now = new Date().toISOString();
  const res = db
    .prepare("INSERT INTO saved_filter_presets (name, filters_json, created_at) VALUES (?, ?, ?)")
    .run(input.name.trim(), input.filtersJson, now);
  const row = db
    .prepare("SELECT * FROM saved_filter_presets WHERE id = ?")
    .get(Number(res.lastInsertRowid));
  const parsed = RawSavedPresetRowSchema.parse(row);
  return {
    id: parsed.id,
    name: parsed.name,
    filtersJson: parsed.filters_json,
    createdAt: parsed.created_at
  };
}

export function deleteSavedFilterPreset(id: number, dbOverride?: DatabaseSync): boolean {
  const db = dbOverride ?? getDb();
  const res = db.prepare("DELETE FROM saved_filter_presets WHERE id = ?").run(id);
  return res.changes > 0;
}
