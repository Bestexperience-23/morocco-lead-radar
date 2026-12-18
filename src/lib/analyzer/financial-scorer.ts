import {
  findBusinessCategory,
  findMoroccanCity,
  isHighPurchasingPowerAddress
} from "@/lib/morocco/catalog";
import type {
  DomainIntel,
  FinancialTier,
  TechMatch,
  WebsiteAuditReport,
  WebsiteStatus
} from "@/lib/types/lead";

export interface FinancialCapacityAssessment {
  readonly score: number;
  readonly tier: FinancialTier;
  readonly reasoning: string;
}

export function assessFinancialCapacity(input: {
  citySlug: string;
  neighborhood?: string | null;
  address?: string | null;
  ratingValue?: number | null;
  ratingCount?: number | null;
  categorySlug: string;
  websiteStatus: WebsiteStatus;
  domain: string | null;
  domainIntel?: DomainIntel | null;
  email: string | null;
  emailProvider?: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  whatsappE164: string | null;
  techStack: readonly TechMatch[];
  auditReport: WebsiteAuditReport | null;
}): FinancialCapacityAssessment {
  const city = findMoroccanCity(input.citySlug);
  const category = findBusinessCategory(input.categorySlug);

  let score = 25;
  const factors: string[] = [];

  // 1. Sector purchasing power baseline
  const sectorWeight = category?.purchasingPowerWeight ?? 2;
  if (sectorWeight === 3) {
    score += 24;
    factors.push("قطاع عالي القدرة المالية (فندقة/عيادات/عقار/كراء سيارات)");
  } else if (sectorWeight === 2) {
    score += 15;
    factors.push("قطاع تجاري متوسط إلى جيد العائد");
  } else {
    score += 8;
    factors.push("قطاع خدمات محلية سريعة");
  }

  // 2. City market purchasing power
  const marketTier = city?.marketTier ?? 2;
  if (marketTier === 1) {
    score += 15;
    factors.push(`مدينة كبرى ذات طلب مرتفع (${city?.nameAr ?? input.citySlug})`);
  } else if (marketTier === 2) {
    score += 9;
    factors.push(`مدينة متوسطة نشيطة (${city?.nameAr ?? input.citySlug})`);
  } else {
    score += 4;
    factors.push("سوق إقليمي نامي");
  }

  // 3. Active digital & marketing footprint signals
  if (input.instagramUrl && input.facebookUrl) {
    score += 10;
    factors.push("نشاط مزدوج على Instagram و Facebook");
  } else if (input.instagramUrl || input.facebookUrl) {
    score += 5;
    factors.push("حضور أولي على السوشيال ميديا");
  }

  const hasPaidAdsPixel = input.techStack.some(
    (tech) =>
      tech.name === "Meta Pixel" ||
      tech.name === "TikTok Pixel" ||
      tech.name === "Google Ads Tag" ||
      tech.name === "Snapchat Pixel"
  );
  const hasAnalytics = input.techStack.some(
    (tech) => tech.name === "Google Analytics / GTM"
  );

  if (hasPaidAdsPixel) {
    score += 14;
    factors.push("بيكسلات إعلانات ممولة نشطة (شركة تستثمر فعلياً في الإعلانات)");
  } else if (hasAnalytics) {
    score += 7;
    factors.push("وجود أدوات تحليل الزوار (Google Analytics/GTM)");
  }

  if (input.domain) {
    score += 6;
    factors.push(input.domain.endsWith(".ma") ? "استثمار في دومين .ma رسمي" : "يمتلك دومين خاص");
  }

  if (input.domainIntel?.ageBucket === "veteran" && input.domainIntel.ageYears !== null) {
    score += 8;
    factors.push(`دومين قديم ومستقر (${input.domainIntel.ageYears} سنة)`);
  } else if (input.domainIntel?.ageBucket === "established") {
    score += 4;
    factors.push("دومين نشط منذ أكثر من سنة");
  }

  if (
    isHighPurchasingPowerAddress(
      input.citySlug,
      input.neighborhood ?? input.address
    )
  ) {
    score += 8;
    factors.push("تواجد في حي تجاري/راقي ذي قدرة شرائية عالية");
  }

  if ((input.ratingCount ?? 0) >= 15 && (input.ratingValue ?? 0) >= 4.0) {
    score += 6;
    factors.push(`سمعة جيدة وتفاعل زبناء (${input.ratingValue}★ / ${input.ratingCount} تقييم)`);
  }

  if (input.email && !/@(gmail|yahoo|hotmail|outlook)\./i.test(input.email)) {
    score += 6;
    factors.push("بريد إلكتروني مهني باسم الشركة");
  }
  if (
    input.emailProvider === "Google Workspace" ||
    input.emailProvider === "Microsoft 365"
  ) {
    score += 5;
    factors.push(`بنية بريد احترافية (${input.emailProvider})`);
  }

  if (input.whatsappE164) {
    score += 4;
    factors.push("رقم واتساب مهني متاح للتواصل");
  }

  if (input.websiteStatus === "weak" && input.auditReport && input.auditReport.performanceScore < 65) {
    // High-ROI prospect: already understands value of website or brand, needs urgent upgrade
    score += 4;
  }

  const finalScore = Math.max(10, Math.min(100, score));
  const tier: FinancialTier = finalScore >= 68 ? "A" : finalScore >= 46 ? "B" : "C";

  return {
    score: finalScore,
    tier,
    reasoning: factors.join(" • ")
  };
}
