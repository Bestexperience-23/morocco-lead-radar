import "server-only";
import * as cheerio from "cheerio";
import { getAppEnv } from "@/lib/config/env";
import { extractCopyrightYearFromHtml } from "@/lib/analyzer/domain-intel";
import { inspectPublicPdfLinksFromSite } from "@/lib/analyzer/pdf-sniffer";
import {
  discoverHighSignalPagesFromSitemap,
  extractStructuredBusinessSchema
} from "@/lib/analyzer/sitemap-schema";
import { detectTechStack } from "@/lib/analyzer/tech-detector";
import { normalizeMoroccanPhone } from "@/lib/dedup/normalize";
import { extractContactsFromHtml, type ExtractedContacts } from "@/lib/extractors/contacts";
import { extractDecisionMakerName } from "@/lib/extractors/owner-extractor";
import { resilientFetch } from "@/lib/scraper/http-client";
import { sanitizePublicText } from "@/lib/scraper/privacy";
import type { TechMatch, WebsiteAuditReport, WebsiteStatus } from "@/lib/types/lead";

export interface SiteFeatureSignals {
  readonly hasDigitalMenu: boolean;
  readonly hasMenuPdfOnly: boolean;
  readonly hasChatbotOrBooking: boolean;
  readonly hasCheckoutOrOrders: boolean;
}

export interface SiteAuditOutput {
  readonly websiteStatus: WebsiteStatus;
  readonly techStack: readonly TechMatch[];
  readonly auditReport: WebsiteAuditReport;
  readonly contacts: ExtractedContacts | null;
  readonly ownerName: string | null;
  readonly openingHours: string | null;
  readonly priceRange: string | null;
  readonly featureSignals: SiteFeatureSignals;
  readonly sanitizedTextSnippet: string;
  readonly copyrightYear: number | null;
}

const DEFAULT_SIGNALS: SiteFeatureSignals = {
  hasDigitalMenu: false,
  hasMenuPdfOnly: false,
  hasChatbotOrBooking: false,
  hasCheckoutOrOrders: false
};

const CONTACT_LINK_REGEX =
  /(?:contact|contactez|nous-contacter|a-propos|about|rdv|rendez-vous|mentions-legales|qui-sommes-nous)/i;

function mergeContacts(
  primary: ExtractedContacts,
  secondary: ExtractedContacts
): ExtractedContacts {
  const emailSet = new Set<string>([...primary.emails, ...secondary.emails]);
  const phoneMap = new Map(primary.phones.map((p) => [p.e164, p]));
  for (const p of secondary.phones) {
    if (!phoneMap.has(p.e164)) phoneMap.set(p.e164, p);
  }
  const explicitWhatsapp = primary.explicitWhatsapp ?? secondary.explicitWhatsapp;
  const phones = Array.from(phoneMap.values());
  const bestWhatsapp =
    explicitWhatsapp ??
    primary.bestWhatsapp ??
    secondary.bestWhatsapp ??
    phones.find((p) => p.isWhatsappLikely) ??
    null;

  return {
    explicitWhatsapp,
    bestWhatsapp,
    phones,
    emails: Array.from(emailSet),
    instagramUrl: primary.instagramUrl ?? secondary.instagramUrl,
    facebookUrl: primary.facebookUrl ?? secondary.facebookUrl,
    hasWhatsappWidget: primary.hasWhatsappWidget || secondary.hasWhatsappWidget
  };
}

function findInternalContactUrls(html: string, baseUrl: string): string[] {
  const $ = cheerio.load(html);
  const parsedBase = new URL(baseUrl);
  const found = new Set<string>();

  $("a[href]").each((_, el) => {
    const href = $(el).attr("href")?.trim();
    if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) {
      return;
    }
    const text = $(el).text().trim();
    if (!CONTACT_LINK_REGEX.test(href) && !CONTACT_LINK_REGEX.test(text)) {
      return;
    }
    try {
      const resolved = new URL(href, parsedBase);
      if (
        (resolved.protocol === "http:" || resolved.protocol === "https:") &&
        resolved.hostname.replace(/^www\./, "") ===
          parsedBase.hostname.replace(/^www\./, "") &&
        resolved.href !== parsedBase.href
      ) {
        found.add(resolved.href);
      }
    } catch {
      // Ignore malformed href
    }
  });

  if (found.size === 0) {
    found.add(`${parsedBase.origin}/contact`);
    found.add(`${parsedBase.origin}/contactez-nous`);
  }

  return Array.from(found).slice(0, 2);
}

async function runPlaywrightMobileCheck(
  url: string
): Promise<{ overflow: boolean; loadMs: number } | null> {
  if (!getAppEnv().ENABLE_PLAYWRIGHT_AUDIT) {
    return null;
  }

  try {
    const { chromium } = await import("playwright");
    const browser = await chromium.launch({ headless: true });
    try {
      const context = await browser.newContext({
        viewport: { width: 375, height: 812 },
        isMobile: true,
        userAgent: getAppEnv().SCRAPER_USER_AGENT
      });
      const page = await context.newPage();
      const started = Date.now();
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 12000 });
      const loadMs = Date.now() - started;
      const overflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > window.innerWidth + 2;
      });
      return { overflow, loadMs };
    } finally {
      await browser.close();
    }
  } catch {
    return null;
  }
}

export async function auditCompanyWebsite(websiteUrl: string | null): Promise<SiteAuditOutput> {
  const checkedAt = new Date().toISOString();

  if (!websiteUrl) {
    return {
      websiteStatus: "none",
      techStack: [],
      auditReport: {
        checkedAt,
        finalUrl: null,
        httpStatus: null,
        isHttps: false,
        ttfbMs: null,
        totalLoadMs: null,
        htmlBytes: null,
        hasViewportMeta: false,
        mobileOverflowDetected: null,
        title: null,
        metaDescription: null,
        hasH1: false,
        hasFavicon: false,
        hasWhatsappWidget: false,
        hasContactForm: false,
        detectedIssues: ["لا يوجد موقع إلكتروني خاص بالشركة (فرصة مثالية لبناء حضور رقمي)."],
        performanceScore: 0,
        auditMethod: "none"
      },
      contacts: null,
      ownerName: null,
      openingHours: null,
      priceRange: null,
      featureSignals: DEFAULT_SIGNALS,
      sanitizedTextSnippet: "",
      copyrightYear: null
    };
  }

  const res = await resilientFetch(websiteUrl, {
    timeoutMs: 12000,
    maxRetries: 1,
    enforceRobots: true
  });

  if (!res.ok) {
    return {
      websiteStatus: "unreachable",
      techStack: [],
      auditReport: {
        checkedAt,
        finalUrl: websiteUrl,
        httpStatus: res.status ?? null,
        isHttps: websiteUrl.startsWith("https://"),
        ttfbMs: null,
        totalLoadMs: res.elapsedMs,
        htmlBytes: null,
        hasViewportMeta: false,
        mobileOverflowDetected: null,
        title: null,
        metaDescription: null,
        hasH1: false,
        hasFavicon: false,
        hasWhatsappWidget: false,
        hasContactForm: false,
        detectedIssues: [
          `الموقع لا يستجيب أو به عطل تقني (${res.reason}: ${res.message}).`
        ],
        performanceScore: 10,
        auditMethod: "http"
      },
      contacts: null,
      ownerName: null,
      openingHours: null,
      priceRange: null,
      featureSignals: DEFAULT_SIGNALS,
      sanitizedTextSnippet: "",
      copyrightYear: null
    };
  }

  const $ = cheerio.load(res.body);
  let contacts = extractContactsFromHtml(res.body);
  const structuredSchema = extractStructuredBusinessSchema(res.body);
  let ownerName = extractDecisionMakerName(res.body) ?? structuredSchema.ownerName;

  if (structuredSchema.email || structuredSchema.phoneRaw || structuredSchema.instagramUrl || structuredSchema.facebookUrl) {
    const schemaPhone = normalizeMoroccanPhone(structuredSchema.phoneRaw);
    const schemaEmails = structuredSchema.email ? [structuredSchema.email] : [];
    const schemaPhones = schemaPhone ? [schemaPhone] : [];
    contacts = mergeContacts(contacts, {
      explicitWhatsapp: schemaPhone?.isWhatsappLikely ? schemaPhone : null,
      bestWhatsapp: schemaPhone?.isWhatsappLikely ? schemaPhone : null,
      phones: schemaPhones,
      emails: schemaEmails,
      instagramUrl: structuredSchema.instagramUrl,
      facebookUrl: structuredSchema.facebookUrl,
      hasWhatsappWidget: false
    });
  }

  // Deep contact & sitemap crawl: if email, WhatsApp, owner name, or social links are missing,
  // inspect internal links + sitemap.xml URLs (strictly robots-compliant).
  if (
    contacts.emails.length === 0 ||
    !contacts.bestWhatsapp ||
    !contacts.instagramUrl ||
    !contacts.facebookUrl ||
    !ownerName
  ) {
    const internalUrls = findInternalContactUrls(res.body, res.finalUrl);
    const sitemapUrls = await discoverHighSignalPagesFromSitemap(res.finalUrl);
    const mergedPages = Array.from(new Set([...internalUrls, ...sitemapUrls])).slice(0, 3);

    for (const contactUrl of mergedPages) {
      const contactRes = await resilientFetch(contactUrl, {
        timeoutMs: 8000,
        maxRetries: 0,
        enforceRobots: true,
        minDelayMs: 450
      });
      if (contactRes.ok) {
        const subContacts = extractContactsFromHtml(contactRes.body);
        contacts = mergeContacts(contacts, subContacts);
        ownerName = ownerName ?? extractDecisionMakerName(contactRes.body);
      }
    }
  }

  // Public PDF brochure/menu sniffer on company's own site if still missing phone or email
  const pdfUrls = $("a[href]")
    .map((_, el) => $(el).attr("href")?.trim() ?? "")
    .get()
    .filter((href) => /\.pdf(?:\?.*)?$/i.test(href))
    .map((href) => {
      try {
        return new URL(href, res.finalUrl).href;
      } catch {
        return "";
      }
    })
    .filter(Boolean)
    .slice(0, 2);

  if (pdfUrls.length > 0 && (contacts.emails.length === 0 || !contacts.bestWhatsapp)) {
    const pdfContacts = await inspectPublicPdfLinksFromSite(pdfUrls);
    if (pdfContacts.phones.length > 0 || pdfContacts.emails.length > 0) {
      contacts = mergeContacts(contacts, {
        explicitWhatsapp: null,
        bestWhatsapp: pdfContacts.phones.find((p) => p.isWhatsappLikely) ?? null,
        phones: pdfContacts.phones,
        emails: pdfContacts.emails,
        instagramUrl: null,
        facebookUrl: null,
        hasWhatsappWidget: false
      });
    }
  }

  const techStack = detectTechStack(res.body, res.headers);
  const isHttps = res.finalUrl.startsWith("https://");
  const viewportContent = $('meta[name="viewport"]').attr("content") ?? "";
  const hasViewportMeta = viewportContent.toLowerCase().includes("width=device-width");
  const title = $("title").text().trim() || null;
  const metaDescription = $('meta[name="description"]').attr("content")?.trim() || null;
  const hasH1 = $("h1").length > 0;
  const hasFavicon = $('link[rel*="icon"]').length > 0;
  const hasContactForm = $("form").length > 0;
  const htmlBytes = Buffer.byteLength(res.body, "utf8");

  const mobileCheck = await runPlaywrightMobileCheck(res.finalUrl);
  const effectiveLoadMs = mobileCheck?.loadMs ?? res.elapsedMs;

  const issues: string[] = [];
  let score = 100;

  if (!isHttps) {
    issues.push("الموقع لا يستعمل شهادة الأمان HTTPS (يظهر كـ Non sécurisé في المتصفح).");
    score -= 25;
  }
  if (!hasViewportMeta) {
    issues.push("غير متوافق مع شاشات الهاتف (ينقصه وسم viewport الخاص بالهواتف).");
    score -= 25;
  }
  if (mobileCheck?.overflow) {
    issues.push("محتوى الموقع يخرج عن عرض شاشة الهاتف (Horizontal Overflow).");
    score -= 15;
  }
  if (res.ttfbMs > 1800 || effectiveLoadMs > 3500) {
    issues.push(`بطء ملحوظ في استجابة السيرفر والتحميل (${effectiveLoadMs}ms).`);
    score -= 18;
  } else if (res.ttfbMs > 900) {
    issues.push(`سرعة الاستجابة متوسطة إلى بطيئة (${res.ttfbMs}ms).`);
    score -= 8;
  }
  if (!title || title.length < 10) {
    issues.push("عنوان الصفحة (Title) ضعيف أو غير مهيأ لمحركات البحث SEO.");
    score -= 8;
  }
  if (!metaDescription) {
    issues.push("غياب الوصف التعريفي (Meta Description) المهم للظهور في Google.");
    score -= 8;
  }
  if (!hasH1) {
    issues.push("غياب العنوان الرئيسي H1 في الصفحة الرئيسية.");
    score -= 5;
  }
  if (!contacts.hasWhatsappWidget) {
    issues.push("لا يوجد زر تواصل مباشر عبر الواتساب داخل الموقع.");
    score -= 8;
  }
  if (!hasContactForm) {
    issues.push("لا توجد استمارة تواصل أو حجز سريعة في الصفحة الرئيسية.");
    score -= 5;
  }
  if (htmlBytes > 900_000) {
    issues.push(`حجم صفحة HTML كبير جداً (${Math.round(htmlBytes / 1024)} KB) مما يبطئ التصفح على 4G.`);
    score -= 8;
  }

  const clampedScore = Math.max(5, Math.min(100, score));
  const isWeak =
    clampedScore < 70 ||
    !isHttps ||
    !hasViewportMeta ||
    Boolean(mobileCheck?.overflow) ||
    res.ttfbMs > 2000;

  const websiteStatus: WebsiteStatus = isWeak ? "weak" : "good";
  const bodyText = $("body").text();
  const htmlLower = res.body.toLowerCase();
  const linksLower = $("a[href]")
    .map((_, a) => ($(a).attr("href") ?? "").toLowerCase())
    .get()
    .join(" ");
  const hasMenuPdfOnly =
    /menu[^\s"']*\.pdf|carte[^\s"']*\.pdf/i.test(linksLower) &&
    !htmlLower.includes("qr-menu") &&
    !htmlLower.includes("menu-digital");
  const hasDigitalMenu =
    htmlLower.includes("qr-menu") ||
    htmlLower.includes("menu digital") ||
    htmlLower.includes("digital menu") ||
    htmlLower.includes("carte-menu") ||
    htmlLower.includes("commander en ligne");
  const hasChatbotOrBooking =
    contacts.hasWhatsappWidget ||
    htmlLower.includes("intercom") ||
    htmlLower.includes("crisp.chat") ||
    htmlLower.includes("tawk.to") ||
    htmlLower.includes("tidio") ||
    htmlLower.includes("calendly.com") ||
    htmlLower.includes("dabadoc") ||
    htmlLower.includes("prendre rendez-vous") ||
    htmlLower.includes("réserver en ligne");
  const hasCheckoutOrOrders =
    htmlLower.includes("add-to-cart") ||
    htmlLower.includes("woocommerce") ||
    htmlLower.includes("panier") ||
    htmlLower.includes("commander") ||
    htmlLower.includes("shopify");

  const copyrightYear = extractCopyrightYearFromHtml(bodyText);
  const cleanBodyText = sanitizePublicText(bodyText, 2200);

  return {
    websiteStatus,
    techStack,
    auditReport: {
      checkedAt,
      finalUrl: res.finalUrl,
      httpStatus: res.status,
      isHttps,
      ttfbMs: res.ttfbMs,
      totalLoadMs: effectiveLoadMs,
      htmlBytes,
      hasViewportMeta,
      mobileOverflowDetected: mobileCheck ? mobileCheck.overflow : null,
      title,
      metaDescription,
      hasH1,
      hasFavicon,
      hasWhatsappWidget: contacts.hasWhatsappWidget,
      hasContactForm,
      detectedIssues: issues,
      performanceScore: clampedScore,
      auditMethod: mobileCheck ? "playwright" : "http"
    },
    contacts,
    ownerName,
    openingHours: structuredSchema.openingHours,
    priceRange: structuredSchema.priceRange,
    featureSignals: {
      hasDigitalMenu,
      hasMenuPdfOnly,
      hasChatbotOrBooking,
      hasCheckoutOrOrders
    },
    sanitizedTextSnippet: cleanBodyText,
    copyrightYear
  };
}
